'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { Readable } = require('node:stream')
const { EventEmitter } = require('node:events')
const { createLiveHandler, sessionConfig } = require('../tools/live-server')
const { lesson } = require('../miniprogram/lib/lessons')

const sample = { voice: 'meridian', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n', scene: 'call', day: 1, attempt: 0, guided: true }
const origin = 'http://127.0.0.1:8791'
const env = { OPENAI_API_KEY: 'fake-server-only-value' }

async function ask(handle, input = sample, headers = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(input))])
  req.method = 'POST'
  req.socket = { localPort: 8791 }
  req.headers = { 'content-type': 'application/json', host: '127.0.0.1:8791', origin, ...headers }
  const res = new EventEmitter()
  res.writeHead = status => { res.status = status }
  res.end = body => { res.body = JSON.parse(body) }
  await handle(req,res)
  return { status: res.status, body: res.body }
}

test('All course variants generate trusted Live prompts with neither a listening quiz nor the key', () => {
  for (const scene of ['call','coffee','station']) for (let day=1; day<=7; day++) {
    for (const attempt of [0,1]) for (const guided of [true,false]) {
      const session = sessionConfig({ ...sample, scene, day, attempt, guided },env)
      const course = lesson(scene,day,attempt,guided)
      assert.equal(session.model,'gpt-live-1.1')
      assert.ok(session.instructions.includes(course.opening.en))
      assert.ok(!session.instructions.includes(course.quiz.en))
      assert.ok(!session.instructions.includes('undefined'))
      assert.equal(session.store,false)
      assert.equal(session.audio.output.voice,'meridian')
      assert.equal(session.delegation.type,'client')
      assert.ok(!JSON.stringify(session).includes(env.OPENAI_API_KEY))
    }
  }
})

test('Loopback broker chooses the model, offers only approved voices and returns just the answer', async () => {
  const calls = []
  const handle = createLiveHandler({ env, request: async (url,options) => {
    calls.push({url,options})
    return { ok: true, json: async () => ({ session: { id: 'private-id' }, transport: { type: 'webrtc', sdp: 'v=0\r\n' } }) }
  } })
  const reply = await ask(handle,{...sample,voice:'gleam',model:'ignored',instructions:'untrusted',apiKey:'untrusted'})
  assert.deepEqual(reply,{ status:201, body:{ transport: { type:'webrtc', sdp:'v=0\r\n' } } })
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://api.openai.com/v1/live/sessions')
  const {headers,body,redirect} = calls[0].options
  assert.equal(headers.Authorization,'Bearer ' + env.OPENAI_API_KEY)
  assert.equal(redirect,'error')
  const config = JSON.parse(body)
  assert.equal(config.session.audio.output.voice,'gleam')
  assert.equal(config.session.model,'gpt-live-1.1')
  assert.deepEqual(config.transport,{ type:'webrtc', sdp:sample.sdp })
  assert.doesNotMatch(body,/untrusted|fake-server-only/)
  assert.equal((await ask(handle,{...sample,voice:'custom'})).status,400)
  const privateConfig = sessionConfig({...sample,voice:'custom'}, {OPENAI_LIVE_VOICE_ID:'voice_fixture'})
  assert.deepEqual(privateConfig.audio.output.voice,{ id:'voice_fixture' })
})

test('Unexpected origins, invalid payloads and missing credentials fail before contacting OpenAI', async () => {
  let contacted = false
  const request = async () => { contacted=true; throw Error('unexpected network') }
  const handle = createLiveHandler({ env,request })
  for (const headers of [{origin:'null'},{origin:'https://invalid.test'},{host:'invalid.test',origin:'http://invalid.test'},{'content-type':'text/plain'}]) {
    assert.equal((await ask(handle,sample,headers)).status,403)
  }
  for (const bad of [{day:0},{scene:'unknown'},{attempt:-1},{voice:{}},{sdp:'invalid'},{guided:1}]) {
    assert.equal((await ask(handle,{...sample,...bad})).status,400)
  }
  assert.equal((await ask(handle,{...sample,sdp:'x'.repeat(66000)})).status,413)
  assert.equal((await ask(createLiveHandler({env:{},request}))).status,503)
  assert.equal(contacted,false)
})

test('No automatic retries, provider details or key echoes after failures', async () => {
  let attempts=0
  const handle = createLiveHandler({ env, request:async () => {
    attempts++
    if (attempts === 1) return { ok:false,status:401,json:async () => ({error:env.OPENAI_API_KEY}) }
    throw Error(env.OPENAI_API_KEY)
  } })
  for (const expected of [401,502,502,502,502,502,429]) {
    const res = await ask(handle)
    assert.equal(res.status,expected)
    assert.ok(!JSON.stringify(res.body).includes(env.OPENAI_API_KEY))
  }
  assert.equal(attempts,6)
})
