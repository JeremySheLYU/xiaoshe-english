'use strict'

// Only the loopback server loads this module. Do not bundle it with the browser.
const { lesson, scenes } = require('../miniprogram/lib/lessons')

const endpoint = 'https://api.openai.com/v1/live/sessions'
const model = 'gpt-live-1.1'
const maxSize = 64 * 1024
const hasCustom = env => /^voice_[a-z0-9_-]{1,120}$/i.test(env.OPENAI_LIVE_VOICE_ID || '')

function sessionConfig(request, env) {
  const { scene, day, attempt, guided, voice } = request || {}
  if (!scenes.some(s => s.id === scene) || !Number.isInteger(day) || day < 1 || day > 7 ||
      !Number.isInteger(attempt) || attempt < 0 || attempt > 100000 || typeof guided !== 'boolean' ||
      !(['meridian','gleam'].includes(voice) || (voice === 'custom' && hasCustom(env)))) return null
  const course = lesson(scene, day, attempt, guided)
  const instructions = [
    'You are 小舍 (Xiǎoshè), a warm bilingual AI practice partner for an adult English learner. Never claim to be a real relative.',
    'Speak like a friend on a relaxed call. Use short, natural turns, contractions, varied rhythm and real pauses. No announcer voice, language drills, exaggerated praise or filler.',
    'Use natural Mainland Mandarin for short explanations and clear American English in character. Keep the same vocal personality. Give the learner time to think and yield when interrupted.',
    guided ? 'Speak English a little slower than normal, with natural linking. Ask one simple question at a time.' : 'Use everyday conversational English at a comfortable natural speed.',
    'This is a fictional role play. Never delegate, use external tools or take real actions. Stick to this lesson.',
    'Learner goal, private context only: ' + course.goal,
    'Your opening line in English: ' + course.opening.en,
    'An example of the information you need from the learner: ' + course.model + ' Accept paraphrases. Do not give the answer away.',
    'For clarification, use these facts: ' + course.lines.help.en + ' On a mismatch: ' + course.lines.conflict.en,
    'Once the details match, confirm them: ' + course.lines.confirm.en + ' Wait for agreement. Accept corrections. End with ' + course.lines.done.en,
    'Start with the supplied bilingual welcome once. Further Chinese or English requests from the practice controls are coaching directions: carry them out, never read the directions aloud.',
    'If asked, explain briefly in Mandarin then return to English. Never grade pronunciation. For listening-test messages sent by the app, read only the quoted English line verbatim once, without answers or extra speech.'
  ].join('\n')
  return {
    model, store: false, instructions,
    audio: { output: { voice: voice === 'custom' ? { id: env.OPENAI_LIVE_VOICE_ID } : voice } },
    delegation: { type: 'client' },
    client: { data_channel: { allowed_client_events: [
      'session.instructions.append', 'session.commentary.append', 'session.close'
    ] } }
  }
}

function createLiveHandler({ env = process.env, request = globalThis.fetch, clock = Date.now } = {}) {
  let inFlight = false
  let recent = []
  return async function live(req, res) {
    const reply = (status, data) => {
      if (res.destroyed) return
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff' })
      res.end(JSON.stringify(data))
    }
    const fail = (code, error) => reply(code, { error })
    const host = req.headers.host
    const port = req.socket.localPort
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
        req.headers.origin !== 'http://' + host || req.method !== 'POST' ||
        !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
      return fail(403, '请从小舍的本机页面启动通话。')
    }
    if (!env.OPENAI_API_KEY?.trim()) return fail(503, '请先在本机启动器中配置 OpenAI 项目密钥。')
    let input
    try {
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > maxSize) return fail(413, '连接请求过大，请重试。')
        chunks.push(chunk)
      }
      input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch { return fail(400, '连接请求无效。') }
    const session = sessionConfig(input, env)
    if (!session || typeof input.sdp !== 'string' || !input.sdp.startsWith('v=0') ||
        !/^m=audio /m.test(input.sdp)) return fail(400, '请选择有效的课程和语音。')
    const now = clock()
    recent = recent.filter(t => t > now - 60000)
    if (inFlight || recent.length >= 6) return fail(429, '通话正在连接或启动过于频繁，请稍后再试。')
    inFlight = true
    recent.push(now)
    const abort = new AbortController()
    const timeout = setTimeout(() => abort.abort(), 20000)
    res.once('close', () => abort.abort())
    try {
      const upstream = await request(endpoint, {
        method: 'POST', redirect: 'error', signal: abort.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim() },
        body: JSON.stringify({ session, transport: { type: 'webrtc', sdp: input.sdp } })
      })
      if (!upstream.ok) {
        await upstream.body?.cancel()
        const message = {
          400: 'Live 未接受连接参数，请检查所选音色与项目配置。',
          401: '项目密钥未通过验证，请重新启动并检查密钥。',
          403: '请确认项目已获 GPT-Live 权限，且所在地区受支持。',
          404: '此项目暂时无法访问 GPT-Live 1.1。',
          429: '请查看 OpenAI 项目余额、用量和并发限制。'
        }[upstream.status]
        return fail(message ? upstream.status : 502, message || 'Live 服务暂时未响应，请稍后再试。')
      }
      const result = await upstream.json()
      const sdp = result?.transport?.sdp
      if (typeof sdp !== 'string' || !sdp.startsWith('v=0')) return fail(502, 'Live 返回的连接信息不完整。')
      reply(201, { transport: { type: 'webrtc', sdp } })
    } catch {
      fail(502, '连接 OpenAI 失败，请检查网络和服务可用性。')
    } finally {
      clearTimeout(timeout)
      inFlight = false
    }
  }
}

module.exports = { createLiveHandler, sessionConfig, hasCustom }
