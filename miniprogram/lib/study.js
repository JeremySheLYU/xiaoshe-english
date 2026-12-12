'use strict'

const { scenes, lesson, respond } = require('./lessons')
const { createProgress } = require('./progress')
const { greeting, closing } = require('./greetings')

const { locales, translate, localizeFields } = require('./i18n')

const labels = { partial: '已开口 · 待确认', solo: '独立完成', help: '提示后完成', text: '文字对话', skip: '只练听力' }
const aids = { zh: '中文讲解', hint: '开头提示', repeat: '重听', slow: '慢速', subtitle: '字幕' }
const sounds = {
  idle: '轮到你了', loading: '正在准备声音…', playing: '小舍正在说话',
  recording: '正在听你说…', limit: '录音已结束，请发送或重录', recognizing: '正在听写…'
}
const sceneTitle = id => scenes.find(scene => scene.id === id).title
const dayList = Array.from({ length: 7 }, (_, i) => i + 1)
const pad = n => String(n).padStart(2, '0')
function stamp(ms, locale) {
  const date = new Date(ms)
  if (locale === 'en') {
    const month = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][date.getMonth()]
    return month + ' ' + date.getDate() + ', ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }
  return (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

function createStudy(io) {
  const now = io.now || Date.now
  const progress = createProgress({ read: io.read, write: io.write, now, cloud: io.cloud })
  const settings = io.read('preferences') || {}
  const capabilities = io.capabilities
  const live = io.live
  const view = {
    locale: locales.includes(settings.locale) ? settings.locale : 'zh-CN',
    page: 'home', scenes, planScene: 'call', filter: 'all', period: 'all', error: '', draft: '',
    guided: settings.guided !== false, large: Boolean(settings.large),
    consented: Boolean(settings.consented), canFamily: Boolean(capabilities.family),
    family: Boolean(capabilities.family && settings.family !== false),
    cloudReady: Boolean(io.cloud), cloudMessage: io.cloudMessage || '',
    canSpeak: Boolean(capabilities.asr), syncing: false, audioState: 'idle',
    recording: false, playing: false, busy: false, audioLabel: sounds.idle
  }
  const display = {}
  const t = text => translate(text, view.locale)
  const confirm = (title, content) => io.confirm(t(title), t(content))
  let session
  let alive = true
  let token = 0
  let syncJob
  const audio = io.createAudio({
    cloud: io.cloud,
    state(audioState, source) {
      update({ audioState, audioLabel: source || sounds[audioState],
        playing: audioState === 'playing' || audioState === 'loading',
        recording: audioState === 'recording' || audioState === 'limit',
        busy: audioState === 'loading' || audioState === 'recognizing' })
    },
    onLimit() {},
    onInterrupt(message) { update({ error: message || '录音已中断，可以重新说一次。' }) }
  })

  function update(changes, full = false) {
    if (!alive) return
    Object.assign(view, changes)
    const patch = localizeFields(full || !display.locale ? view : changes, view.locale)
    Object.assign(display, patch)
    io.render(display, patch)
  }

  function preferences() {
    const { guided, large, consented, family, locale } = view
    io.write('preferences', { guided, large, consented, family, locale })
  }

  function refresh(full = false) {
    const records = progress.records()
    const today = progress.today()
    const complete = (id, day) => records.some(r => r.scene === id && r.day === day)
    const status = progress.status()
    const planScene = view.planScene
    const startOfPeriod = new Date(now())
    startOfPeriod.setHours(0, 0, 0, 0)
    if (view.period === 'week') startOfPeriod.setDate(startOfPeriod.getDate() - (startOfPeriod.getDay() + 6) % 7)
    const rows = records.filter(r => view.filter === 'all' || r.scene === view.filter)
      .filter(r => view.period === 'all' || r.at >= startOfPeriod.getTime())
      .map(r => ({
        id: r.id, date: stamp(r.at, view.locale), sceneTitle: sceneTitle(r.scene),
        title: lesson(r.scene, r.day, r.attempt, r.guided).title,
        speakingLabel: labels[r.speaking],
        listeningLabel: t(r.listening ? '听力答对' : '听力待复习') + (r.quizHelp ? t('（有辅助）') : ''),
        duration: view.locale === 'en'
          ? Math.floor(r.seconds / 60) + 'm ' + pad(r.seconds % 60) + 's'
          : Math.floor(r.seconds / 60) + '分' + pad(r.seconds % 60) + '秒'
      }))
    update({
      canPlay: Boolean(capabilities.tts || view.family),
      voiceLabel: view.family ? '家人授权合成音色' : capabilities.tts ? '通用合成语音' : '字幕模式',
      weekCount: progress.weekCount(), summary: progress.summary(view.locale), rows,
      today: { ...today, sceneTitle: sceneTitle(today.scene),
        title: lesson(today.scene, today.day, today.attempt, view.guided).title,
        reviewTitle: today.reviewDay ? lesson(today.scene, today.reviewDay, 0, true).title : '' },
      days: dayList.map(day => ({ day, done: complete(today.scene, day), current: day === today.day })),
      planLessons: dayList.map(day => ({ day, title: lesson(planScene, day, 0, true).title, done: complete(planScene, day) })),
      status: { ...status, last: status.lastSync ? stamp(status.lastSync, view.locale) : '尚未同步' }
    }, full)
  }

  function notice(error) {
    if (error && (error.code === 'CANCELLED' || error.name === 'AbortError')) return
    update({ error: error && error.message || '这一步没有完成，请重试。' })
  }

  function stop() {
    token++
    audio.stop()
  }

  function navigate(page, extra = {}) {
    stop()
    if (live) live.reset()
    session = null
    update({ page, liveLesson: false, error: '', draft: '', course: null, step: null, reply: '', result: null, retryText: '', ...extra })
    refresh()
  }

  async function synchronize(operation = () => progress.sync()) {
    if (syncJob) return syncJob
    update({ syncing: true })
    syncJob = Promise.resolve().then(operation).catch(notice).finally(() => {
      syncJob = null
      update({ syncing: false })
      refresh()
    })
    return syncJob
  }

  function line(text, lang = 'en', slow = false) {
    return { text, lang, slow, family: view.family }
  }

  async function play(lines) {
    if (!view.canPlay || view.recording || view.audioState === 'recognizing') return
    stop()
    const current = token
    try {
      await audio.play(lines)
    } catch (err) {
      if (current === token) notice(err)
    }
  }

  function start(scene, day, plan, attempt) {
    stop()
    if (live) live.reset()
    const count = progress.records().filter(r => r.scene === scene && r.day === day).length
    const course = lesson(scene, day, attempt == null ? count : attempt, view.guided)
    const liveLesson = Boolean(live && live.state.enabled)
    if (liveLesson) live.open(course)
    session = { course, plan, started: now(), help: new Set(), clarified: false, quizHelp: false, typed: false }
    update({ page: 'practice', liveLesson, course, step: course.opening, turn: 1, error: '', reply: '', draft: '',
      subtitle: !view.canPlay && !liveLesson, translated: false, hint: false, typing: !view.canSpeak, retryText: '', result: null })
    if (liveLesson) return
    if (!view.canPlay) session.help.add('subtitle')
    return play([line(greeting(scene, view.family), 'zh'), line(course.opening.en, 'en', view.guided)])
  }

  function help(kind) {
    if (view.page === 'quiz') session.quizHelp = true
    else if (!view.step.done) session.help.add(kind)
  }

  function listen(kind) {
    const isQuiz = view.page === 'quiz' || view.page === 'review'
    const prompt = isQuiz ? view.course.quiz : view.step
    if (view.page !== 'review') help(kind)
    if (view.liveLesson) return live.help(kind)
    const english = line(prompt.en, 'en', kind === 'slow' || (!isQuiz && view.guided))
    if (kind === 'slow') english.extraSlow = true
    if (kind === 'zh') {
      update({ translated: true })
      return play([line(prompt.zh, 'zh'), english])
    }
    return play([english])
  }

  function handleReply(text, typed) {
    const answer = text.trim()
    if (!answer) return update({ error: '请先说一句或输入英文。' })
    stop()
    if (view.page === 'review') {
      const retry = respond(view.course, view.course.opening, answer)
      const matched = retry.state.phase === 'confirm' || retry.done
      update({ retryText: answer + '  ·  ' + t(matched ? '已说出关键信息' : '可以再听听示范') })
      return
    }
    if (view.page !== 'practice' || view.step.done) return
    const step = respond(view.course, view.step, answer)
    session.typed = session.typed || typed
    session.clarified = session.clarified || Boolean(step.clarified)
    update({ step, reply: answer, turn: view.turn + 1, error: step.unclear ? '小舍没有听清，换个说法试试。' : '',
      draft: '', hint: false, translated: step.done, subtitle: step.done || !view.canPlay })
    return play([line(step.en, 'en', view.guided)])
  }

  async function record() {
    if (!view.canSpeak || view.busy) return
    if (view.recording) {
      const current = token
      const transcript = await audio.submit()
      if (alive && token === current) return handleReply(transcript, false)
      return
    }
    stop()
    const current = token
    if (!view.consented) {
      const yes = await confirm('使用麦克风', io.consent)
      if (!yes || current !== token || !alive) return
      update({ consented: true })
      preferences()
    }
    return audio.start()
  }

  function quiz() {
    stop()
    if (view.liveLesson) {
      session.estimate = live.score()
      session.clarified = session.estimate.clarified
      session.quizHelp = live.state.phase !== 'connected'
      update({ page: 'quiz', subtitle: session.quizHelp, draft: '', error: '', reply: '' })
      return live.beginQuiz()
    }
    session.quizHelp = !view.canPlay
    update({ page: 'quiz', subtitle: !view.canPlay, draft: '', error: '', reply: '' })
    return play([line(view.course.quiz.en)])
  }

  function finish(index) {
    const { course, step } = view
    const q = course.quiz
    if (!Number.isInteger(index) || !q.choices[index]) return
    stop()
    const at = now()
    const assisted = ['hint', 'zh', 'subtitle'].some(key => session.help.has(key))
    let speaking = assisted ? 'help' : 'solo'
    if (session.typed) speaking = 'text'
    const completed = session.estimate ? session.estimate.done : step.done
    if (!completed) speaking = session.estimate && session.estimate.spoke ? 'partial' : 'skip'
    if (view.liveLesson && (live.state.phase !== 'connected' || !live.state.quizText.trim())) session.quizHelp = true
    const row = {
      id: at.toString(36) + '-' + Math.random().toString(36).slice(2),
      at, scene: course.scene, day: course.day, attempt: course.attempt, plan: session.plan,
      guided: course.guided, help: Array.from(session.help), clarified: session.clarified,
      seconds: Math.max(0, Math.min(86400, Math.round((at - session.started) / 1000))),
      speaking, listening: index === q.answer, quizHelp: session.quizHelp
    }
    progress.add(row)
    if (view.liveLesson) live.reset()
    const feedback = session.clarified && completed ? '你主动追问，确认了关键信息。' : course.tip
    update({ page: 'review', result: {
      assistance: row.help.map(key => aids[key]).join('、') || '未使用',
      correct: row.listening, speakingLabel: labels[speaking], feedback, quizHelp: row.quizHelp,
      choice: q.choices[index], answer: q.choices[q.answer]
    } })
    refresh()
    if (progress.status().enabled) {
      // A lesson may finish while an earlier pull is still in flight.
      Promise.resolve(syncJob).then(() => { if (alive && progress.status().enabled) synchronize() })
    }
    if (!view.liveLesson) return play([line(closing, 'zh')])
  }

  const actions = {
    home: () => navigate('home'),
    history: () => navigate('history', { filter: 'all', period: 'all' }),
    settings: () => navigate('settings'),
    plan: () => navigate('plan', { planScene: view.today.scene }),
    scene(value) {
      if (scenes.some(s => s.id === value)) navigate('plan', { planScene: value })
    },
    period(value) { update({ period: value }); refresh() },
    filter(value) { update({ filter: value }); refresh() },
    start() {
      const p = progress.today()
      return start(p.scene, p.day, !p.complete, p.complete ? undefined : p.attempt)
    },
    lesson(value) {
      const p = progress.today()
      return start(view.planScene, Number(value), !p.complete && p.scene === view.planScene && p.day === Number(value))
    },
    switchDevice() {
      if (!session || !view.liveLesson || view.page !== 'practice') return
      return start(view.course.scene, view.course.day, session.plan, view.course.attempt)
    },
    reviewDue: () => start(view.today.scene, view.today.reviewDay, false),
    retry(id) {
      const r = progress.records().find(item => item.id === id)
      if (r) return start(r.scene, r.day, false, r.attempt + 1)
    },
    restart: () => start(view.course.scene, view.course.day, false, view.course.attempt + 1),
    language(value) {
      if (!locales.includes(value) || value === view.locale) return
      view.locale = value
      refresh(true)
      preferences()
    },
    guided() { update({ guided: !view.guided }); preferences() },
    large() { update({ large: !view.large }); preferences() },
    family() {
      if (!view.canFamily) return
      update({ family: !view.family }); preferences(); refresh()
    },
    stop,
    record,
    replay: () => listen('repeat'),
    slow: () => listen('slow'),
    translate: () => listen('zh'),
    subtitle() {
      if (!view.subtitle) help('subtitle')
      update({ subtitle: !view.subtitle })
    },
    hint() { help('hint'); if (view.liveLesson) return live.help('hint'); update({ hint: !view.hint }) },
    typing() { stop(); update({ typing: !view.typing }) },
    sendText: value => handleReply(String(value || view.draft), true),
    quiz,
    answer: index => finish(Number(index)),
    model: () => play([line(view.course.model, 'en', true)]),
    copyId: () => io.copy(capabilities.openid),
    share: () => io.copy(progress.summary(view.locale)),
    privacy() {
      const details = io.cloud ? '只有开启同步才上传学习进度。关闭同步后已保存的云端记录仍按原期限清理。'
        : live ? '本网页的进度仅保存在当前浏览器。' : '进度只保存在这台设备上。'
      return io.alert(t('语音与记录'), [io.consent, '练习结果保留 30 天，可随时清除。', details].map(t).join(' '))
    },
    feedback: () => io.feedback(),
    revoke() { stop(); update({ consented: false, error: '下次使用麦克风前会再次询问。' }); preferences() },
    async clear() {
      if (view.syncing) return
      const yes = await confirm('清除练习记录？', io.cloud ? '清除本机及已关联的云端进度。练习计划会重新开始。'
        : live ? '清除这个浏览器的学习进度，练习计划会重新开始。' : '清除这台设备的学习进度，练习计划会重新开始。')
      if (yes) await synchronize(() => progress.clear())
    },
    async syncToggle() {
      if (!io.cloud || view.syncing) return
      const enabled = view.status.enabled
      if (!enabled && !await confirm('同步练习进度？', '用当前微信账号同步近 30 天的练习日期、场景、耗时、听说结果和提示使用情况。换设备可恢复记录。')) return
      await synchronize(() => progress.setSync(!enabled))
    },
    syncNow: () => synchronize()
  }

  async function act(action, value) {
    if (!alive || !Object.prototype.hasOwnProperty.call(actions, action)) return
    if (['replay','slow','translate','subtitle','hint','model','restart','sendText','typing'].includes(action) && !session) return
    if (action === 'answer' && view.page !== 'quiz') return
    if (action === 'quiz' && view.page !== 'practice') return
    if (action === 'record' && !['practice', 'review'].includes(view.page)) return
    if (view.error) update({ error: '' })
    try { await actions[action](value) } catch (error) { notice(error) }
  }
  function resume() {
    refresh()
    if (io.cloud && (view.status.enabled || view.status.pending)) synchronize()
  }
  resume()
  return {
    act, resume, stop, get state() { return view },
    localized() { return display },
    input(value) { view.draft = value; display.draft = value },
    dispose() { alive = false; token++; if (live) live.reset(); audio.dispose() }
  }
}

module.exports = { createStudy }
