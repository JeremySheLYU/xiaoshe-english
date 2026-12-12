'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createProgress } = require('../miniprogram/lib/progress');
const DAY = 86400000;

function setup(cloud, initial = new Date(2026, 11, 7, 12).getTime()) {
  let memory;
  let time = initial;
  const deps = {
    read: () => memory,
    write: (_key, value) => { memory = JSON.parse(JSON.stringify(value)); },
    now: () => time, cloud
  };
  return {
    api: createProgress(deps), reopen: () => createProgress(deps),
    time: () => time, advance: (days = 1) => { time += DAY * days; }
  };
}

function sample(id, at, extra = {}) {
  return Object.assign({
    id, at, scene: 'call', day: 1, attempt: 0, guided: true, speaking: 'solo',
    listening: true, quizHelp: false, clarified: false, help: [], seconds: 50, plan: true
  }, extra);
}

function practice(ctx, id, extra) {
  const topic = ctx.api.today();
  ctx.api.add(sample(id, ctx.time(), Object.assign({
    scene: topic.scene, day: topic.day, attempt: topic.attempt
  }, extra)));
}

function remote() {
  const events = [];
  let rows = [];
  let epoch = 'initial';
  const ids = new Set();
  let connected = true;
  let loseClearAck = false;
  async function call(event) {
    events.push(event);
    if (!connected) throw new Error('网络未连接');
    if (event.action === 'clear') {
      if (!ids.has(event.clearId) && (event.epoch == null || event.epoch === epoch)) {
        ids.add(event.clearId);
        epoch = 'epoch-' + ids.size;
        rows = [];
      }
      if (loseClearAck) { loseClearAck = false; throw new Error('云端回执未送达'); }
      return { records: rows.slice(), epoch };
    }
    const reset = event.epoch !== epoch && !(event.epoch == null && epoch === 'initial');
    if (!reset) {
      const known = new Set(rows.map(row => row.id));
      rows.push(...event.records.filter(row => !known.has(row.id)));
    }
    return { records: rows.slice(), epoch, reset };
  }
  return {
    call, events, rows: () => rows.slice(),
    connect: yes => { connected = yes; }, loseNextClearAck: () => { loseClearAck = true; }
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

test('seven distinct practice dates per scene; days missed, extra lessons and duplicate rows do not advance it', () => {
  const ctx = setup(null);
  assert.deepEqual(ctx.api.today(), { scene: 'call', day: 1, attempt: 0, review: false, reviewDay: null, complete: false });
  practice(ctx, 'free', { plan: false });
  assert.equal(ctx.api.today().attempt, 1);
  assert.equal(ctx.api.today().complete, false);
  const scenes = ['call', 'coffee', 'station'];
  for (const scene of scenes) {
    for (let day = 1; day <= 7; day++) {
      assert.deepEqual([ctx.api.today().scene, ctx.api.today().day], [scene, day]);
      practice(ctx, scene + day);
      practice(ctx, scene + day);
      assert.equal(ctx.api.today().complete, true);
      ctx.advance(day === 4 ? 3 : 1);
    }
  }
  assert.deepEqual([ctx.api.today().scene, ctx.api.today().day], ['call', 1]);
  assert.equal(ctx.api.records().length, 22);
});

test('review of a missed detail is cleared by independent success; clarification counts as success', () => {
  const ctx = setup(null);
  practice(ctx, 'mistake', { listening: false });
  ctx.advance();
  assert.equal(ctx.api.today().reviewDay, 1);
  ctx.api.add(sample('review', ctx.time(), { day: 1, attempt: 1, plan: false, clarified: true }));
  assert.equal(ctx.api.today().review, false);
  practice(ctx, 'clarify', { clarified: true });
  ctx.advance();
  assert.equal(ctx.api.today().review, false);
  practice(ctx, 'third');
  ctx.advance();
  assert.equal(ctx.api.today().review, true);
  assert.equal(ctx.api.today().reviewDay, 1);
});

test('records keep summary fields only, are immutable to callers and expire after 30 days', async () => {
  let calls = 0;
  const ctx = setup(async () => { calls++; });
  practice(ctx, 'a', { utterance: 'private', rawAudio: '/path', voice_id: 'private-id' });
  ctx.api.records()[0].help.push('slow');
  assert.deepEqual(ctx.api.records()[0].help, []);
  assert.equal('utterance' in ctx.api.records()[0], false);
  ctx.advance();
  practice(ctx, 'b');
  assert.deepEqual(ctx.api.records().map(x => x.id), ['b', 'a']);
  assert.equal(ctx.api.weekCount(), 2);
  assert.match(ctx.api.summary(), /2天，完成2次/);
  ctx.advance(29);
  assert.deepEqual(ctx.api.records().map(x => x.id), ['b']);
  assert.equal(ctx.api.weekCount(), 0);
  assert.deepEqual(ctx.reopen().records().map(x => x.id), ['b']);
  assert.deepEqual(await ctx.api.sync(), { enabled: false, pending: false, lastSync: 0 });
  await ctx.api.clear();
  assert.equal(calls, 0);
  assert.throws(() => ctx.api.add(sample('future', ctx.time() + DAY)), /记录无效/);
});

test('browser and unconfigured demo stay local', async () => {
  for (const cloud of [null, async () => null]) {
    const ctx = setup(cloud);
    practice(ctx, 'demo');
    await assert.rejects(ctx.api.setSync(true), /云服务/);
    assert.equal(ctx.api.status().enabled, false);
    assert.equal(ctx.api.records().length, 1);
    await ctx.api.clear();
    assert.deepEqual(ctx.api.records(), []);
  }
});

test('two participating devices merge by ID; a stale device cannot resurrect a deleted history', async () => {
  const server = remote(), a = setup(server.call), b = setup(server.call);
  practice(a, 'a1');
  await a.api.setSync(true);
  practice(b, 'b1');
  await b.api.setSync(true);
  await a.api.sync();
  assert.deepEqual(a.api.records().map(row => row.id).sort(), ['a1', 'b1']);
  await a.api.sync();
  assert.equal(server.rows().length, 2);
  await a.api.clear();
  practice(a, 'after');
  await a.api.sync();
  await b.api.sync();
  assert.deepEqual(server.rows().map(row => row.id), ['after']);
  assert.deepEqual(b.api.records().map(row => row.id), ['after']);
  const offlineBeforeClear = setup(server.call);
  practice(offlineBeforeClear, 'ancient');
  await offlineBeforeClear.api.setSync(true);
  assert.deepEqual(server.rows().map(row => row.id), ['after']);
});

test('an explicitly queued clear survives a lost ACK and reload, preserves post-clear lessons and reuses its ID', async () => {
  const server = remote(), ctx = setup(server.call);
  practice(ctx, 'old');
  await ctx.api.setSync(true);
  server.loseNextClearAck();
  const deleting = ctx.api.clear();
  assert.deepEqual(ctx.api.records(), []);
  await assert.rejects(deleting, /本机记录已清除/);
  assert.equal(ctx.api.status().pending, true);
  practice(ctx, 'new');
  const fresh = ctx.reopen();
  await fresh.sync();
  const clears = server.events.filter(event => event.action === 'clear');
  assert.equal(clears.length, 2);
  assert.equal(clears[0].clearId, clears[1].clearId);
  assert.deepEqual(server.rows().map(row => row.id), ['new']);
  assert.equal(fresh.status().pending, false);
});

test('turning sync off stops uploads; explicit deletion can finish while disabled', async () => {
  const server = remote(), ctx = setup(server.call);
  practice(ctx, 'old');
  await ctx.api.setSync(true);
  await ctx.api.setSync(false);
  practice(ctx, 'private');
  await ctx.api.sync();
  assert.deepEqual(server.rows().map(row => row.id), ['old']);
  server.connect(false);
  await assert.rejects(ctx.api.clear(), /云端删除待重试/);
  practice(ctx, 'local-after');
  server.connect(true);
  await ctx.reopen().sync();
  assert.deepEqual(server.rows(), []);
  assert.deepEqual(ctx.api.records().map(row => row.id), ['local-after']);
  assert.deepEqual(ctx.api.status(), { enabled: false, pending: false, lastSync: ctx.time() });
});

test('an old in-flight sync response cannot undo an immediate device clear', async () => {
  const server = remote(), arrived = deferred(), allowReply = deferred();
  let delay = true;
  const ctx = setup(async event => {
    const result = await server.call(event);
    if (delay) { delay = false; arrived.resolve(); await allowReply.promise; }
    return result;
  });
  practice(ctx, 'old');
  const enabling = ctx.api.setSync(true);
  await arrived.promise;
  const resetting = ctx.api.clear();
  practice(ctx, 'post-clear');
  allowReply.resolve();
  await Promise.all([enabling, resetting]);
  assert.deepEqual(ctx.api.records().map(row => row.id), ['post-clear']);
  assert.deepEqual(server.rows().map(row => row.id), ['post-clear']);
});

test('a lesson added while an upload is in flight remains pending until its own acknowledgement', async () => {
  const server = remote(), arrived = deferred(), allowReply = deferred();
  const ctx = setup(async event => {
    const result = await server.call(event);
    arrived.resolve();
    await allowReply.promise;
    return result;
  });
  practice(ctx, 'first');
  const run = ctx.api.setSync(true);
  await arrived.promise;
  practice(ctx, 'next', { plan: false });
  allowReply.resolve();
  await run;
  assert.equal(ctx.api.status().pending, true);
  assert.equal(ctx.api.records().length, 2);
  await ctx.api.sync();
  assert.equal(ctx.api.status().pending, false);
  assert.equal(server.rows().length, 2);
});
