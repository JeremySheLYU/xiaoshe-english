'use strict'

// A room belongs to exactly one lesson. Keep speech and transcripts in memory only.
function createLiveRoom({ createAudio, evaluate, change, captions, tick, configured, custom, now = Date.now }) {
  const voices = ['meridian','gleam']
  if (custom) voices.push('custom')
  const state = { voice: custom ? 'custom' : 'meridian', configured, enabled: configured, voices,
    phase: 'ready', muted: false, error: '', seconds: 300, quiz: false, quizText: '' }
  let current
  let course
  let fragments = []
  let timer

  function acknowledge(message) {
    state.error = message
    change()
  }

  function close(reason = '') {
    const previous = current
    current = null
    clearInterval(timer)
    timer = null
    state.phase = 'closed'
    state.muted = true
    state.error = reason
    if (previous) {
      try { Promise.resolve(previous.close()).catch(() => {}) } catch { /* already closed */ }
    }
  }
  function reset() {
    close()
    course = null
    fragments = []
    state.quizText = ''
  }
  function open(item) {
    reset()
    course = item
    Object.assign(state, { phase: 'ready', muted: false, quiz: false, seconds: 300 })
  }
  function fail(reason) {
    close(reason || '通话中断了。可以重新接通，或退出练习。')
    change()
  }

  function send(method, content) {
    if (!current || state.phase !== 'connected') return
    try { current[method](content) } catch { fail('语音连接已中断，请重新接通。') }
  }
  async function connect() {
    if (!course || !state.configured || state.quiz || current) return
    const { scene, day, attempt, guided } = course
    const audio = createAudio({
      onState(phase) {
        if (audio === current && phase === 'closed' && state.phase === 'connected') {
          queueMicrotask(() => { if (audio === current) fail() })
        }
      },
      onError(message) { if (audio === current) fail(message) },
      onDelta(role, text, start, end) {
        if (audio !== current || !text) return
        if (state.quiz) {
          if (role === 'assistant') state.quizText += text
          return
        }
        fragments.push({ role, text, start, end })
        captions()
      }
    })
    current = audio
    fragments = []
    Object.assign(state, { phase: 'connecting', error: '', muted: false, seconds: 300 })
    change()
    try {
      await audio.connect({ scene, day, attempt, guided, voice: state.voice })
      if (current !== audio) return
      state.phase = 'connected'
      const deadline = now() + 300000
      timer = setInterval(() => {
        if (current !== audio) return
        state.seconds = Math.max(0, Math.ceil((deadline - now()) / 1000))
        if (!state.seconds) fail('本次五分钟通话已结束。')
        else tick(state.seconds)
      }, 1000)
      change()
      send('say', '我是小舍，咱们来试试吧。 ' + course.opening.en)
    } catch (err) {
      if (current === audio) fail(err?.message || '暂时无法接通，请重试。')
    }
  }

  function toggleMute() {
    if (!current || state.quiz || state.phase !== 'connected') return
    state.muted = !state.muted
    current.mute(state.muted)
    change()
  }
  function history(role) {
    return fragments.filter(f => f.role === role).map(f => f.text).join('').slice(-500)
  }
  function score() {
    return evaluate(course, fragments.slice().sort((a,b) => (a.start ?? 0) - (b.start ?? 0)))
  }
  function playQuiz(slow = false) {
    state.quizText = ''
    if (slow) send('instruct', 'Read the next sentence more slowly. Preserve the meaning, time and numbers.')
    send('say', course.quiz.en)
  }
  function beginQuiz() {
    state.quiz = true
    state.muted = true
    if (!current || state.phase !== 'connected') return
    current.mute(true)
    send('instruct','Role play has ended. Only read the supplied listening test verbatim. Do not tell the learner any answer or speak again until asked.')
    playQuiz()
  }
  function help(kind) {
    if (state.quiz) { playQuiz(kind === 'slow'); return }
    const prompts = {
      zh: '用一句简短的普通话解释你刚才问的意思，再用英语自然地重复问题，等我回答。',
      slow: 'Repeat your last question slowly in clear, connected English. Then wait.',
      repeat: 'Please repeat your last English sentence once, then wait for me.',
      hint: '用轻松的中文给一个很短的提示，并示范这句英语，等我跟读。 “' + course.model + '”'
    }
    if (prompts[kind]) send('say',prompts[kind])
  }

  return { state, open, connect, toggleMute, reset, history, score, beginQuiz, help,
    end(message) { close(message); change() },
    choose(voice) {
      if (current) return
      if (voice === 'device') state.enabled = false
      else if (configured && voices.includes(voice)) { state.enabled = true; state.voice = voice }
      else return acknowledge('请先用本机启动器启用 GPT-Live。')
      change()
    }
  }
}

if (typeof window !== 'undefined') window.createLiveRoom = createLiveRoom
if (typeof module !== 'undefined') module.exports = { createLiveRoom }
