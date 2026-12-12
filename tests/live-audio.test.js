'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = fs.readFileSync(require.resolve('../web/live.js'), 'utf8')
const tick = () => new Promise(resolve => setImmediate(resolve))
const options = { scene: 'coffee', day: 1, attempt: 2, guided: true, voice: 'meridian' }

function fixture(settings = {}) {
  const window = new EventTarget()
  const document = new EventTarget()
  const peers = [], requests = [], states = [], errors = [], deltas = [], players = []
  const timers = new Set()
  const mic = new EventTarget()
  mic.enabled = true
  mic.stop = () => { mic.stopped = true }
  const stream = { getTracks: () => [mic], getAudioTracks: () => [mic] }
  const navigator = { mediaDevices: { getUserMedia: settings.media || (async () => stream) } }
  document.createElement = () => {
    const player = { play: async () => { player.played = true }, pause: () => { player.paused = true } }
    players.push(player)
    return player
  }
  window.RTCPeerConnection = class extends EventTarget {
    constructor() { super(); this.iceGatheringState = settings.ice || 'complete'; peers.push(this) }
    addTrack(track) { this.track = track }
    createDataChannel(name) {
      const channel = {
        name, readyState: 'connecting', sent: [],
        send(text) { this.sent.push(JSON.parse(text)) },
        close() { this.readyState = 'closed'; this.onclose?.() },
        receive(data) { this.onmessage({ data: JSON.stringify(data) }) }
      }
      this.channel = channel
      return channel
    }
    async createOffer() { return { type: 'offer', sdp: 'initial-offer' } }
    async setLocalDescription(offer) { this.localDescription = offer }
    async setRemoteDescription(answer) { this.remoteDescription = answer; this.channel.readyState = 'open' }
    close() { this.connectionState = 'closed'; this.onconnectionstatechange?.() }
  }
  const fetch = async (url, init) => {
    requests.push({ url, init })
    return settings.response || { ok: true, json: async () => ({ transport: { type: 'webrtc', sdp: 'server-answer' } }) }
  }
  const setTimeout = (fn, ms) => { const timer = { fn, ms }; timers.add(timer); return timer }
  const clearTimeout = timer => timers.delete(timer)
  vm.runInNewContext(source, { window, document, navigator, DOMException, AbortController, fetch, setTimeout, clearTimeout })
  const adapter = window.createLiveAudio({
    onState: s => states.push(s), onDelta: (...args) => deltas.push(args), onError: e => errors.push(e)
  })
  const start = async () => {
    const connection = adapter.connect(options)
    await tick()
    peers.at(-1).channel.receive({ type: 'session.started' })
    await connection
    return peers.at(-1)
  }
  return { window, document, adapter, mic, stream, peers, requests, states, errors, deltas, timers, players, start }
}

test('negotiates gathered SDP without credentials from options and waits for Live readiness', async () => {
  const f = fixture({ ice: 'gathering' })
  const ready = f.adapter.connect({ ...options, apiKey: 'unused-test-value' })
  await tick()
  const p = f.peers[0]
  assert.equal(p.channel.name, 'oai-events')
  assert.equal(p.track, f.mic)
  assert.equal(f.requests.length, 0)
  p.localDescription.sdp = 'complete-offer'
  p.iceGatheringState = 'complete'
  p.dispatchEvent(new Event('icegatheringstatechange'))
  await tick()
  const { url, init } = f.requests[0]
  assert.equal(url, '/api/live/session')
  assert.equal(init.headers.Authorization, undefined)
  assert.deepEqual(JSON.parse(init.body), { ...options, sdp: 'complete-offer' })
  assert.equal(p.remoteDescription.type, 'answer')
  assert.equal(p.remoteDescription.sdp, 'server-answer')
  assert.deepEqual(f.states, ['connecting'])
  assert.throws(() => f.adapter.say('wait'), /接通/)
  p.channel.receive({ type: 'session.started' })
  await ready
  assert.deepEqual(f.states, ['connecting', 'connected'])
  assert.deepEqual(p.channel.sent, [])
  const closed = f.adapter.close()
  p.channel.receive({ type: 'session.closed', reason: 'close_requested' })
  assert.equal(await closed, true)
  assert.equal(f.timers.size, 0)
})

test('sends Live context commands and preserves per-speaker transcript fragments including timing', async () => {
  const f = fixture()
  const p = await f.start()
  f.adapter.say('Hello')
  f.adapter.instruct('Speak slowly.')
  assert.deepEqual(p.channel.sent, [
    { type: 'session.commentary.append', delegation_id: null, content: 'Hello' },
    { type: 'session.instructions.append', delegation_id: null, content: 'Speak slowly.' }
  ])
  p.channel.receive({ type: 'session.input_transcript.delta', delta: ' two', start_ms: 10, end_ms: 20 })
  p.channel.receive({ type: 'session.output_transcript.delta', delta: ' two', start_ms: 100, end_ms: 120 })
  p.channel.receive({ type: 'response.audio_transcript.delta', delta: 'irrelevant' })
  assert.deepEqual(f.deltas, [['user', ' two', 10, 20], ['assistant', ' two', 100, 120]])
  p.ontrack({ track: { kind: 'audio' }, streams: ['remote-media'] })
  assert.equal(f.players[0].srcObject, 'remote-media')
  assert.equal(f.players[0].played, true)
  f.adapter.mute(true)
  assert.equal(f.mic.enabled, false)
  f.adapter.mute(false)
  assert.equal(f.mic.enabled, true)
  const closed = f.adapter.close()
  assert.equal(f.adapter.close(), closed)
  assert.equal(f.mic.stopped, true)
  assert.equal(f.players[0].paused, true)
  assert.equal(p.channel.readyState, 'open')
  assert.deepEqual(p.channel.sent.at(-1), { type: 'session.close' })
  p.channel.receive({ type: 'session.output_transcript.delta', delta: 'stale' })
  assert.equal(f.deltas.length, 2)
  p.channel.receive({ type: 'session.closed' })
  assert.equal(await closed, true)
  assert.equal(p.connectionState, 'closed')
  assert.deepEqual(f.errors, [])
})

test('late microphone permission is released after cancellation and cannot start a session', async () => {
  let grant
  const f = fixture({ media: () => new Promise(resolve => { grant = resolve }) })
  const cancelled = assert.rejects(f.adapter.connect(options), { name: 'AbortError' })
  f.window.dispatchEvent(new Event('pagehide'))
  await cancelled
  grant(f.stream)
  await tick()
  assert.equal(f.mic.stopped, true)
  assert.deepEqual(f.states, ['connecting', 'closed'])
  assert.deepEqual(f.errors, [])
  assert.equal(f.peers.length, 0)
  assert.equal(f.requests.length, 0)
})

test('refused permission and server errors do not leak errors or strand active audio', async () => {
  const denied = fixture({ media: async () => { throw new DOMException('sensitive device name', 'NotAllowedError') } })
  await assert.rejects(denied.adapter.connect(options), { message: '麦克风权限未开启，请允许录音后再试。' })
  assert.equal(denied.requests.length, 0)
  assert.deepEqual(denied.errors, [])
  const f = fixture({ response: { ok: false, status: 503, json() { throw new Error('private server details') } } })
  await assert.rejects(f.adapter.connect(options), { message: '实时语音服务尚未就绪，请检查本机服务配置。' })
  assert.equal(f.mic.stopped, true)
  assert.equal(f.peers[0].connectionState, 'closed')
  assert.deepEqual(f.states, ['connecting', 'closed'])
  assert.deepEqual(f.errors, [])
})

test('transport loss cleans up once; returning to the tab never reopens the microphone', async () => {
  const f = fixture()
  const p = await f.start()
  p.connectionState = 'disconnected'
  p.onconnectionstatechange()
  p.channel.onmessage({ data: '{"type":"error"}' })
  assert.equal(f.mic.stopped, true)
  assert.equal(f.timers.size, 0)
  assert.deepEqual(f.states, ['connecting', 'connected', 'closed'])
  assert.equal(f.errors.length, 1)
  const g = fixture()
  const next = await g.start()
  g.document.hidden = true
  g.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(g.mic.stopped, true)
  assert.deepEqual(next.channel.sent, [{ type: 'session.close' }])
  const timeout = [...g.timers][0]
  timeout.fn()
  g.document.hidden = false
  g.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(next.connectionState, 'closed')
  assert.deepEqual(g.errors, [])
  assert.deepEqual(g.states, ['connecting', 'connected', 'closed'])
})
