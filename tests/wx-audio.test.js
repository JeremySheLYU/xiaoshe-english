'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createAudio } = require('../miniprogram/lib/wx-audio')

const tick = () => new Promise(resolve => setImmediate(resolve))
function setup(overrides = {}) {
  const files = new Map()
  const recorder = {
    stops: 0,
    onStart(fn) { this.started = fn }, onStop(fn) { this.stopped = fn },
    onInterruptionBegin(fn) { this.interrupted = fn }, onError(fn) { this.error = fn },
    start(options) { this.options = options }, stop() { this.stops++ }
  }
  const players = []
  global.wx = {
    env: { USER_DATA_PATH: '/user' }, requirePrivacyAuthorize(o) { o.success() },
    authorize(o) { assert.equal(o.scope, 'scope.record'); o.success() },
    getRecorderManager: () => recorder,
    getFileSystemManager: () => ({
      unlinkSync: k => files.delete(k), writeFileSync: (k, data) => files.set(k, data),
      readFileSync: k => files.get(k)
    }),
    createInnerAudioContext() {
      const player = { onEnded(fn) { this.end = fn }, onError(fn) { this.error = fn },
        play() {}, destroy() { this.destroyed = true } }
      players.push(player)
      return player
    }, ...overrides
  }
  const statuses = [], calls = [], events = []
  let cloud = async event => event.action === 'asr' ? { text: '  Thank you. ' } : { audio: 'YWJj', family: event.family }
  const adapter = createAudio({
    state: s => statuses.push(s), cloud: e => { calls.push(e); return cloud(e) },
    onLimit: () => events.push('limit'), onInterrupt: () => events.push('interrupted')
  })
  function clip(path = '/tmp/clip', duration = 45000) {
    files.set(path, 'YWJj')
    recorder.stopped({ tempFilePath: path, duration })
  }
  async function record() {
    const begin = adapter.start()
    await tick()
    recorder.started()
    await begin
  }
  return { adapter, recorder, files, statuses, calls, events, players, clip, record, setCloud(fn) { cloud = fn } }
}

test('45s limit retains recording until manual submit', async () => {
  const env = setup()
  await env.record()
  assert.equal(env.recorder.options.duration, 45000)
  assert.equal(env.recorder.options.format, 'mp3')
  env.clip()
  assert.equal(env.statuses.at(-1), 'limit')
  assert.deepEqual(env.events, ['limit'])
  assert.deepEqual(env.calls, [])
  assert.equal(await env.adapter.submit(), 'Thank you.')
  assert.deepEqual(env.calls, [{ action: 'asr', audio: 'YWJj' }])
  assert.equal(env.files.size, 0)
})

test('cancel when waiting for ASR discards the result; submit cannot duplicate upload', async () => {
  const env = setup()
  let respond
  env.setCloud(() => new Promise(resolve => { respond = resolve }))
  await env.record()
  const first = env.adapter.submit()
  const rejected = assert.rejects(first, { code: 'CANCELLED' })
  await assert.rejects(env.adapter.submit(), /正在识别/)
  assert.equal(env.recorder.stops, 1)
  env.clip('/tmp/a', 3000)
  await tick()
  env.adapter.stop()
  await rejected
  respond({ text: 'stale result' })
  await tick()
  assert.equal(env.calls.length, 1)
  assert.equal(env.statuses.at(-1), 'idle')
  assert.equal(env.files.size, 0)
})

test('cancel before native start, then record on another page without inheriting stale onStop', async () => {
  const env = setup()
  const one = env.adapter.start()
  const cancelled = assert.rejects(one, { code: 'CANCELLED' })
  await tick()
  env.adapter.dispose()
  await cancelled
  const next = createAudio({ cloud: async () => ({ text: 'ok' }) })
  const two = next.start()
  await tick()
  env.recorder.started()
  assert.equal(env.recorder.stops, 1)
  env.clip('/tmp/one', 100)
  await tick()
  assert.equal(env.files.size, 0)
  env.recorder.started()
  await two
  const submitted = next.submit()
  env.clip('/tmp/two', 500)
  assert.equal(await submitted, 'ok')
  assert.equal(env.files.size, 0)
  next.dispose()
})

test('interruption drops the unfinished clip without uploading', async () => {
  const env = setup()
  await env.record()
  env.recorder.interrupted()
  env.clip('/tmp/interrupted', 1000)
  assert.deepEqual(env.events, ['interrupted'])
  assert.equal(env.files.size, 0)
  assert.deepEqual(env.calls, [])
  assert.equal(env.statuses.at(-1), 'idle')
})

test('privacy rejection never attempts microphone access', async () => {
  const env = setup({ requirePrivacyAuthorize(o) { o.fail() }, authorize() { assert.fail('premature mic access') } })
  await assert.rejects(env.adapter.start(), /隐私保护/)
  assert.equal(env.recorder.options, undefined)
  assert.equal(env.statuses.at(-1), 'idle')
})

test('play two lines sequentially and clean up on cancel', async () => {
  const env = setup()
  const play = env.adapter.play([{ text: '妈', lang: 'zh', family: true }, { text: 'Hello', lang: 'en', slow: true }])
  const cancelled = assert.rejects(play, { code: 'CANCELLED' })
  await tick()
  assert.equal(env.calls.length, 1)
  assert.equal(env.players.length, 1)
  env.players[0].end()
  await tick()
  assert.equal(env.players[0].destroyed, true)
  assert.deepEqual(env.calls[1], { action: 'tts', text: 'Hello', lang: 'en', slow: true, family: false })
  env.adapter.stop()
  await cancelled
  assert.equal(env.players[1].destroyed, true)
  assert.equal(env.files.size, 0)
  assert.equal(env.statuses.at(-1), 'idle')
})

test('late cloud replies cannot play after cancellation', async () => {
  const env = setup()
  let reply
  env.setCloud(() => new Promise(resolve => { reply = resolve }))
  const play = env.adapter.play([{ text: 'Hi', lang: 'en' }])
  const cancelled = assert.rejects(play, { code: 'CANCELLED' })
  env.adapter.dispose()
  await cancelled
  reply({ audio: 'abcd', family: false })
  await tick()
  assert.equal(env.players.length, 0)
  assert.equal(env.files.size, 0)
})
