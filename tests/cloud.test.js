'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHandler, createStore } = require('../cloudfunctions/xiaoshe');
const { RETENTION, liveRecords, storeRecords } = require('../cloudfunctions/xiaoshe/progress');
const { createSpeech } = require('../cloudfunctions/xiaoshe/tencent');

const NOW = Date.UTC(2026, 11, 12, 10);
function record(id, changes) {
  return { id, at: NOW, scene: 'call', day: 1, attempt: 0, guided: true, speaking: 'solo',
    listening: true, quizHelp: false, clarified: false, help: [], seconds: 80, plan: true, ...changes };
}

function fixture() {
  const data = new Map();
  const db = { async runTransaction(fn) {
    let staged;
    const result = await fn({ collection: () => ({ doc: key => ({
      get: async () => ({ data: structuredClone(data.get(key)) }),
      set: async ({ data: row }) => { staged = [key, structuredClone(row)]; }
    }) }) });
    data.set(...staged);
    return result;
  } };
  const identity = { OPENID: 'first' };
  const calls = [];
  let clock = NOW;
  const handler = createHandler({
    getContext: () => identity, store: createStore(db),
    speech: { configured: true, recognize: async audio => { calls.push(audio); return 'Friday'; },
      synthesize: async options => { calls.push(options); return 'public'; } },
    family: { isFamilyConfigured: () => true,
      synthesizeFamily: async options => { calls.push(options); return 'private'; } },
    env: { XIAOSHE_FAMILY_OPENIDS: 'second, first' }, now: () => clock,
    lessonLines: { en: ['Friday at nine?'], zh: ['再听一次。'] }
  });
  return { handler, identity, data, calls, fastForward: amount => { clock += amount; } };
}

test('only the trusted WeChat identity can read its own history and authorize family audio', async () => {
  const f = fixture();
  assert.deepEqual(await f.handler({ action: 'status' }), { openid: 'first', family: true, tts: true, asr: true });
  await f.handler({ action: 'sync', records: [record('r')] });
  f.identity.OPENID = 'stranger';
  const stranger = await f.handler({ action: 'sync', records: [], openid: 'first' });
  assert.deepEqual(stranger.records, []);
  assert.equal((await f.handler({ action: 'status', openid: 'first' })).family, false);
  assert.ok((await f.handler({ action: 'tts', family: true, text: 'Friday at nine?', lang: 'en', openid: 'first' })).error);
  f.identity.OPENID = null;
  assert.ok((await f.handler({ action: 'status', openid: 'first' })).error);
  assert.equal(f.calls.length, 0);
});

test('sync deduplicates, whitelists stored summary fields, and preserves first version', async () => {
  const { handler, data } = fixture();
  const row = record('r', { transcript: 'my practice', audio: 'data', help: ['slow', 'slow'] });
  const first = await handler({ action: 'sync', records: [row, row], epoch: null });
  assert.equal(first.reset, false);
  assert.equal(first.records.length, 1);
  assert.deepEqual(first.records[0].help, ['slow']);
  const next = await handler({ action: 'sync', records: [record('r', { speaking: 'skip' }), record('new')] });
  assert.equal(next.records.length, 2);
  assert.equal(next.records.find(item => item.id === 'r').speaking, 'solo');
  assert.doesNotMatch(JSON.stringify([...data.values()]), /transcript|audio/);
  assert.ok((await handler({ action: 'sync', records: [record('bad', { speaking: 'rawtext' })] })).error);
  assert.equal((await handler({ action: 'sync', records: [] })).records.length, 2);
});

test('clear blocks stale devices including first-time null epochs; retry keeps newer work', async () => {
  const { handler } = fixture();
  const before = await handler({ action: 'sync', records: [record('old')] });
  const request = { action: 'clear', epoch: before.epoch, clearId: 'a-unique-request' };
  const after = await handler(request);
  assert.notEqual(after.epoch, before.epoch);
  assert.deepEqual(after.records, []);
  for (const stale of [null, before.epoch]) {
    const reply = await handler({ action: 'sync', epoch: stale, records: [record('old')] });
    assert.deepEqual(reply, { epoch: after.epoch, records: [], reset: true });
  }
  await handler({ action: 'sync', records: [record('fresh')], epoch: after.epoch });
  assert.deepEqual(await handler(request), { epoch: after.epoch, records: [record('fresh')] });
});

test('retention filters records at the exact boundary, updates the sweep deadline', async () => {
  const f = fixture();
  await f.handler({ action: 'sync', records: [record('expired', {at: NOW - RETENTION}), record('today')] });
  const state = [...f.data.values()][0];
  assert.deepEqual(state.records.map(row => row.id), ['today']);
  assert.equal(state.nextExpiry, NOW + RETENTION);
  f.fastForward(RETENTION);
  assert.deepEqual((await f.handler({ action: 'sync', records: [] })).records, []);
  assert.equal([...f.data.values()][0].nextExpiry, 0);
  const unordered = { records: [record('expired', { at: NOW - RETENTION }), record('live')] };
  storeRecords(unordered, liveRecords(unordered, NOW));
  assert.equal(unordered.nextExpiry, NOW + RETENTION);
});

test('private synthesis accepts only shipped lesson text; ordinary public voice remains separate', async () => {
  const f = fixture();
  assert.ok((await f.handler({ action: 'tts', family: true, text: 'Unlisted text', lang: 'en' })).error);
  assert.equal(f.calls.length, 0);
  const result = await f.handler({ action: 'tts', family: true, text: 'Friday at nine?', lang: 'en', slow: true });
  assert.deepEqual(result, { audio: 'private', family: true });
  assert.deepEqual(f.calls[0], {text: 'Friday at nine?', lang: 'en', slow: true});
  const standard = await f.handler({action: 'tts', family: false, text: 'Hello!', lang: 'en'});
  assert.deepEqual(standard, {audio: 'public', family: false});
  assert.ok((await f.handler({action: 'tts', text: '<speak>x</speak>', lang: 'en'})).error);
});

test('ASR validates audio before counting a request and stores neither audio nor transcript', async () => {
  const f = fixture();
  assert.ok((await f.handler({action: 'asr', audio: 'not base64'})).error);
  assert.equal(f.data.size, 0);
  assert.deepEqual(await f.handler({action: 'asr', audio: 'SUQz'}), {text: 'Friday'});
  assert.doesNotMatch(JSON.stringify([...f.data.values()]), /SUQz|Friday/);
});

test('Tencent adapters send signed POST, correct codec, language and speed; accept both provider outputs', async () => {
  const requests = [];
  const fakeFetch = async (url, options) => {
    requests.push([url, options]);
    return { ok: true, json: async () => ({ Response: { Result: ' tomorrow ', Audio: 'SUQz' } }) };
  };
  const speech = createSpeech({TENCENT_SECRET_ID: 'unit-test', TENCENT_SECRET_KEY: 'example', TENCENT_SESSION_TOKEN: 'temp'}, fakeFetch);
  assert.equal(await speech.recognize('SUQz'), 'tomorrow');
  assert.equal(await speech.synthesize({ text: 'Hello', lang: 'en', slow: true }), 'SUQz');
  const [[asrUrl, asr], [ttsUrl, tts]] = requests;
  assert.equal(asrUrl, 'https://asr.tencentcloudapi.com/');
  assert.equal(ttsUrl, 'https://tts.tencentcloudapi.com/');
  assert.deepEqual(JSON.parse(asr.body), {
    EngSerViceType: '16k_en', SourceType: 1, VoiceFormat: 'mp3', Data: 'SUQz', DataLen: 3
  });
  assert.equal(asr.headers['X-TC-Token'], 'temp');
  assert.match(asr.headers.Authorization, /SignedHeaders=content-type;host, Signature=[a-f0-9]{64}$/);
  assert.equal(JSON.parse(tts.body).PrimaryLanguage, 2);
  assert.equal(JSON.parse(tts.body).Speed, -1);
  assert.equal(JSON.parse(tts.body).Codec, 'mp3');
});

test('the hourly sweep requires the CloudBase timer source, no WeChat caller and the configured trigger', async () => {
  const env = {};
  const identity = {};
  let calls = 0;
  const handle = createHandler({ getContext: () => identity, env, now: () => NOW,
    store: { sweep: async time => { assert.equal(time, NOW); return { cleaned: ++calls }; } },
    family: { isFamilyConfigured: () => false } });
  const timer = { Type: 'Timer', TriggerName: 'expireProgress' };
  assert.ok((await handle(timer)).error);
  env.TRIGGER_SRC = 'timer';
  assert.ok((await handle({ ...timer, TriggerName: 'different' })).error);
  identity.OPENID = 'first';
  assert.ok((await handle(timer)).error);
  delete identity.OPENID;
  assert.deepEqual(await handle(timer), { cleaned: 1 });
  assert.equal(calls, 1);
});

test('Private greetings resolve only through the approved phrase and server file map', async () => {
  const identity = { OPENID: 'guest' };
  const text = '妈，咱们今天用英语点杯咖啡吧。';
  const requested = [];
  const env = { XIAOSHE_FAMILY_OPENIDS: 'home', XIAOSHE_FAMILY_NAME: '妈妈', XIAOSHE_INTRO_COFFEE: 'cloud://private/intro.mp3' };
  const handle = createHandler({
    getContext: () => identity, env, store: { change: async (_, fn) => fn({}) },
    speech: { configured: false },
    family: { isFamilyConfigured: () => true, synthesizeFamily: async line => line.text },
    lessonLines: { zh: [text], clips: { [text]: 'XIAOSHE_INTRO_COFFEE' } },
    readClip: async id => { requested.push(id); return Buffer.from('MP3'); }
  });
  const event = { action: 'tts', family: true, text, lang: 'zh', fileID: 'cloud://other/file' };
  assert.ok((await handle(event)).error);
  identity.OPENID = 'home';
  assert.ok((await handle({ ...event, text: 'Something else' })).error);
  assert.equal(requested.length, 0);
  assert.deepEqual(await handle(event), { family: true, recorded: true, audio: 'TVAz' });
  assert.deepEqual(requested, [env.XIAOSHE_INTRO_COFFEE]);
  delete env.XIAOSHE_INTRO_COFFEE;
  assert.equal((await handle(event)).audio, '妈妈，咱们今天用英语点杯咖啡吧。');
});
