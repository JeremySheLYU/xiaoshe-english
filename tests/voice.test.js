'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {MODEL, isFamilyConfigured, synthesizeFamily} = require('../cloudfunctions/xiaoshe/family');
const {main} = require('../tools/voice');

function sandbox(t) {
  const values = {
    DASHSCOPE_API_KEY: 'local-test-only',
    DASHSCOPE_WORKSPACE_ID: 'sandbox',
    XIAOSHE_VOICE_ID: 'example',
    XIAOSHE_VOICE_ID_ZH: '',
    XIAOSHE_VOICE_ID_EN: ''
  };
  for (const [key, value] of Object.entries(values)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
}

function sse(...frames) {
  return new Response(frames.map(output => 'event:result\r\ndata: ' + JSON.stringify({output}) + '\r\n\r\n').join(''));
}

test('posts authenticated Beijing request, picks English voice and combines inline MP3 frames', async t => {
  sandbox(t);
  process.env.XIAOSHE_VOICE_ID_EN = 'candidate-en';
  let calls = 0;
  global.fetch = async (url, request) => {
    calls++;
    assert.equal(url, 'https://sandbox.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer');
    assert.equal(request.headers['X-DashScope-SSE'], 'enable');
    assert.equal(request.headers.Authorization, 'Bearer local-test-only');
    const body = JSON.parse(request.body);
    assert.equal(body.model, MODEL);
    assert.equal(body.input.voice, 'candidate-en');
    assert.deepEqual(body.input.language_hints, ['en']);
    assert.equal(body.input.rate, 0.8);
    return sse({type:'sentence-begin'}, {type:'sentence-synthesis', audio:{data:'AQI='}},
      {type:'sentence-synthesis', audio:{data:'Aw=='}}, {finish_reason:'stop', audio:{url:'https://example.invalid/unused'}});
  };
  assert.ok(isFamilyConfigured());
  assert.equal(await synthesizeFamily({text:'Tea or coffee?', lang:'en-US', slow:true}), 'AQID');
  assert.equal(calls, 1);
});

test('rejects incomplete streams and missing family configuration', async t => {
  sandbox(t);
  global.fetch = async () => sse({type:'sentence-synthesis', audio:{data:'AQ=='}});
  await assert.rejects(synthesizeFamily({text:'你好', lang:'zh-CN'}), /incomplete/);
  delete process.env.XIAOSHE_VOICE_ID;
  assert.equal(isFamilyConfigured(), false);
  await assert.rejects(synthesizeFamily({text:'你好', lang:'zh'}), /not configured/);
  process.env.XIAOSHE_VOICE_ID = 'example';
  process.env.DASHSCOPE_WORKSPACE_ID = 'other.invalid/path';
  assert.equal(isFamilyConfigured(), false);
  await assert.rejects(synthesizeFamily({text:'你好', lang:'zh'}), /Configure/);
});

test('enrollment sends a local data URI, status and delete use private environment, no provider calls', async t => {
  sandbox(t);
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'xiaoshe-voice-test-'));
  t.after(() => fs.rm(temp, {recursive:true, force:true}));
  const file = path.join(temp, 'sample.wav');
  await fs.writeFile(file, 'placeholder for mocked transport');
  const calls = [];
  global.fetch = async (url, request) => {
    assert.match(url, /\/customization$/);
    const body = JSON.parse(request.body);
    assert.equal(body.model, 'voice-enrollment');
    calls.push(body.input);
    return Response.json({output:{
      create_voice:{voice_id:'test-placeholder'}, query_voice:{status:'OK'}, delete_voice:{}
    }[body.input.action]});
  };
  await assert.rejects(main(['enroll','en',__filename]), /outside the source/);
  await assert.rejects(main(['delete']), /--confirm/);
  await main(['enroll','en',file]);
  await main(['status']);
  await main(['delete','--confirm']);
  assert.deepEqual(calls.map(input => input.action), ['create_voice','query_voice','delete_voice']);
  assert.equal(calls[0].target_model, MODEL);
  assert.match(calls[0].audio, /^data:audio\/wav;base64,/);
  assert.deepEqual(calls[0].language_hints, ['en']);
  assert.equal(calls[2].voice_id, 'example');
});
