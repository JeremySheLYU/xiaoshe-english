'use strict'

const app = document.querySelector('#app')
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c])
const paths = {
  home: 'M3 10 12 3l9 7v10H3z M9 20v-6h6v6',
  plan: 'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2m4 0h2m-8 3h2',
  history: 'M4 19v-6m7 6V5m7 14V9',
  settings: 'M3 6h5m4 0h9M3 17h11m4 0h3 M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  play: 'M7 4l12 8-12 8z', next: 'M9 5l7 7-7 7', back: 'M20 12H4m7-7-7 7 7 7',
  check: 'M4 12l5 5L20 6', stop: 'M6 6h12v12H6z',
  mic: 'M9 6a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0z M5 11a7 7 0 0 0 14 0M12 18v3 M9 21h6',
  call: 'M4 6h11v12H4z M15 10l6-3v10l-6-3',
  coffee: 'M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z M17 9h2a3 3 0 0 1 0 6h-2 M8 3v2m5-2v2',
  station: 'M5 5q0-3 7-3t7 3v11H5z M5 10h14 M9 16l-4 5m10-5 4 5 M8 19h8 M8 13h1m6 0h1',
  replay: 'M4 11a8 8 0 1 1 2 7 M4 5v6h6',
  slow: 'M3 16a9 9 0 1 1 18 0 M12 14l-4-4 M12 14v.1',
  subtitle: 'M2 5h20v14H2z M5 11h4m3 0h6M5 15h7m3 0h3',
  translate: 'M3 6h11M8 3v3M5 9q2 5 7 7M12 6q-1 6-9 11M12 20l5-12 5 12m-8-4h6',
  sound: 'M3 10h4l5-5v14l-5-5H3z M16 9q3 3 0 6m3-9q6 6 0 12',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2'
}
function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
function button(action, label, style = 'soft', value = '', disabled = false) {
  return `<button class="${style}" data-action="${action}" data-value="${escapeHtml(value)}" ${disabled ? 'disabled' : ''}>${label}</button>`
}
const landscape = `<div class="landscape" aria-hidden="true">
  <i class="sun"></i><i class="cloud c1"></i><i class="cloud c2"></i>
  <i class="bird"></i><i class="bird b2"></i><i class="bird b3"></i>
  <i class="ridge"></i><i class="hill"></i><i class="lake"></i><i class="shore"></i>
  <i class="field"></i><i class="tree t1"></i><i class="tree t2"></i>
  <div class="house"><i></i><b></b></div><i class="tree t3"></i>
  <i class="grass"></i><i class="grass g2"></i>
</div>`

const links = ['home','plan','history','settings']
let locale = 'zh-CN'
function msg(key, fields) {
  const template = window.sheLabels[locale][key]
  if (!fields) return template
  return template.replace(/\{(\w+)\}/g, (_, name) => String(fields[name]))
}
function languagePicker() {
  return `<label class="language-picker">${icon('translate')}<select data-language aria-label="${msg('language')}">
    ${[['zh-CN','简体中文'],['zh-TW','繁體中文'],['en','English']].map(([id, text]) =>
      `<option value="${id}" lang="${id}" ${id === locale ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`
}
function header(v) {
  const inLesson = ['practice','quiz','review'].includes(v.page)
  return `<header><div class="wrap mast">
    ${button('home', '<span class="logo">' + icon('home') + '</span>She-English', 'brand')}
    ${inLesson ? button('home', msg('exit'), 'soft') : `<nav aria-label="${msg('navigation')}">${links.map(id =>
      button(id, icon(id) + msg(id), 'nav ' + (id === v.page ? 'selected' : ''))).join('')}</nav>`}
    ${v.page === 'home' ? languagePicker() : ''}
    </div></header>`
}
function modes(v) {
  return `<div class="modes" role="group" aria-label="${msg('difficulty')}">${[true,false].map(easy =>
    button('guided', msg(easy ? 'guided' : 'independent'), easy === v.guided ? 'on' : '', '', easy === v.guided)).join('')}</div>`
}
function voicePicker(includeDevice = true) {
  const s = room.state
  const choices = includeDevice ? [...s.voices, 'device'] : s.voices
  const picked = s.enabled ? s.voice : 'device'
  return `<div class="filters live-pick" role="group" aria-label="${msg('chooseVoice')}">${choices.map(id =>
    button('voiceChoice', msg(id), id === picked ? 'selected' : '', id)).join('')}</div>`
}
function voiceBar() {
  const s = room.state
  if (!s.configured) return `<div class="live-bar"><b>${icon('sound')} ${msg('device')}</b>${button('settings',msg('enableLive') + icon('next'),'link')}</div>`
  return `<div class="live-bar"><b>${icon('sound')} ${s.enabled ? 'GPT-Live 1.1' : msg('chooseVoice')}</b>${voicePicker()}</div>`
}
function liveSettings() {
  return `<section class="panel live-settings"><h2>${msg('liveSettings')}</h2>
    ${room.state.configured ? voicePicker() : `<p>${msg('liveSetup')}</p>`}
    <p class="muted">${msg('livePrivacy')}</p><p class="muted">${msg('liveRecords')}</p></section>`
}
function countdown(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0')
}
function liveClock() {
  return `<span class="remaining">${icon('clock')} <span id="live-clock">${countdown(room.state.seconds)}</span></span>`
}
function transcript(role) {
  return escapeHtml(room.history(role) || msg(role === 'user' ? 'waitingUser' : 'waitingXiaoshe'))
}
function livePractice(v) {
  const s = room.state
  const talking = s.phase === 'connected'
  const connecting = s.phase === 'connecting'
  const repeat = s.phase === 'closed'
  const canQuiz = talking || (repeat && room.history('user').length > 0)
  const banner = talking ? (s.muted ? 'muted' : 'connected') : connecting ? 'connecting' : repeat ? 'ended' : 'talk'
  return `<div class="exercise"><p class="kicker">${msg('persona')} / GPT-Live 1.1 · ${msg(s.voice)}</p>
    <h1>${escapeHtml(v.course.title)}</h1><p>${escapeHtml(v.course.goal)}</p>
    <section class="panel practice live-card">
    <div class="live-banner"><div class="wave ${talking && !s.muted ? 'animate' : ''}">${'<i></i>'.repeat(7)}</div>
      <div><b>${msg(banner)}</b><small>${msg(talking ? 'interruptHint' : connecting ? 'allowMic' : 'liveTask')}</small></div>
      ${talking ? liveClock() : ''}</div>
    ${s.error ? '<p role="alert">'+escapeHtml(window.sheTranslate(s.error, v.locale))+'</p>' : ''}
    ${talking ? `<div class="tools">
      ${button('replay',icon('replay')+msg('listenAgain')) + button('slow',icon('slow')+msg('slower')) +
        button('translate',icon('translate')+msg('explainChinese')) + button('subtitle',icon('subtitle')+msg(v.subtitle ? 'hideCaptions' : 'showCaptions'))}
      </div>
      ${v.subtitle ? `<div class="captions"><b>${msg('persona')}</b><p id="live-assistant">${transcript('assistant')}</p><b>${msg('youSaid')}</b><p id="live-user">${transcript('user')}</p></div>` : ''}
      <div class="prompt">${button('hint',msg('model'),'link') + button('mute',icon('mic')+msg(s.muted ? 'unmute' : 'mute'),'soft') + button('hangup',msg('hangup'),'danger soft')}</div>` :
      connecting ? button('hangup',msg('cancelConnection'),'soft') : `${voicePicker(false)}
      <p class="muted">${msg('liveConsent')}</p>
      ${button('connect',icon('mic')+msg(repeat ? 'reconnect' : 'connect'),'primary')}`}
    </section>
    ${canQuiz ? button('quiz', msg(talking ? 'enterQuiz' : 'readQuiz') + icon('next'),'primary') : ''}
    ${!talking && !connecting ? button('deviceLesson',msg('switchDevice'),'link skip') : ''}
    </div>`
}
function liveQuiz(v) {
  const s = room.state
  const active = s.phase === 'connected'
  const q = v.course.quiz
  return `<div class="exercise"><p class="kicker">${msg('quiz')} / GPT-Live 1.1</p>
    <h1>${escapeHtml(q.zh)}</h1><div class="panel practice">
    ${active ? `<div class="pair"><b>${msg('muted')}</b>${liveClock()}</div>
    <p class="muted">${msg('quizHangup')}</p>
    <div class="tools">${button('replay',icon('replay')+msg('replay')) + button('slow',icon('slow')+msg('slower')) +
    button('subtitle',icon('subtitle')+msg(v.subtitle ? 'hideText' : 'showText'))}</div>` :
    `<p class="muted">${msg('quizEnded')}</p>`}
    ${v.subtitle || !active ? '<p class="english" lang="en">' + escapeHtml(q.en) + '</p>' : ''}
    <div class="choices">${q.choices.map((c,i)=>button('answer',escapeHtml(c),'answer',i)).join('')}</div></div>
    ${active ? button('hangup',msg('hangupRead'),'link skip') : ''}</div>`
}

function home(v) {
  const t = v.today
  return `<section class="intro"><div><p class="kicker">${msg('weekCount',{count:v.weekCount})}</p>
    <h1>${msg(t.complete ? 'todayDone' : 'homeTitle')}</h1></div>${modes(v)}</section>
    ${voiceBar()}
    <section class="hero">${landscape}
      <div class="copy"><div class="eyebrow">${icon(t.scene)} ${escapeHtml(t.sceneTitle)} / ${msg('lessonNumber',{day:t.day})}</div>
      <h2>${escapeHtml(t.title)}</h2><p>${icon('clock')} ${msg('timeHint')}</p>
      ${button('start',icon('play') + msg(t.complete ? 'practiceAgain' : 'startToday'),'primary')}</div>
    </section>
    <div class="strip"><b>${msg('progress')}</b><div class="days">${v.days.map(d =>
      `<span role="img" class="day ${d.done ? 'finished' : d.current ? 'current' : ''}" aria-label="${msg('lessonNumber',{day:d.day})}${d.done ? ' · ' + msg('completed') : ''}">${d.done ? icon('check') : d.day}</span>`).join('')}</div>
      ${button('plan', msg('seePlan') + icon('next'), 'link')}</div>
    ${t.reviewDay ? button('reviewDue',icon('replay')+msg('suggestedReview')+' · '+escapeHtml(t.reviewTitle),'soft') : ''}
    <section class="scene-section"><h2>${msg('moreScenes')}</h2>
      <div class="scenes">${v.scenes.map(s => button('scene', `<span class="symbol ${s.id}">${icon(s.id)}</span>${escapeHtml(s.title)}${icon('next')}`, 'scene', s.id)).join('')}</div></section>`
}
function filters(v, history) {
  const options = history ? [{id:'all',title:msg('all')}, ...v.scenes] : v.scenes
  return `<div class="filters">${options.map(s =>
    button(history ? 'filter' : 'scene',escapeHtml(s.title),(history ? v.filter : v.planScene) === s.id ? 'selected' : '',s.id)).join('')}</div>`
}
function plan(v) {
  return `<div class="intro"><h1>${msg('plan')}</h1>${modes(v)}</div>${filters(v,false)}
    <p class="muted">${msg('planNote')}</p>
    <div class="panel rows">${v.planLessons.map(d => button('lesson',
      `<span class="day ${d.done ? 'finished' : ''}">${d.done ? icon('check') : d.day}</span>${escapeHtml(d.title)}
      <small>${msg(d.done ? 'retry' : v.today.scene === v.planScene && v.today.day === d.day ? 'todayPick' : 'practice')}</small>${icon('next')}`,'row',d.day)).join('')}</div>`
}
function historyView(v) {
  return `<div class="intro"><h1>${msg('history')}</h1>${button('share', msg('copyReport'),'soft')}</div>
    <p class="summary">${escapeHtml(v.summary)}</p>${filters(v,true)}
    <div class="filters">${[['all','month'],['week','week'],['today','today']].map(([id,key]) =>
      button('period',msg(key),v.period === id ? 'selected' : '',id)).join('')}</div>
    ${v.rows.length ? `<div class="panel rows">${v.rows.map(row => button('retry',
      `<span class="detail"><b>${escapeHtml(row.title)}</b><small>${escapeHtml(row.date)} · ${escapeHtml(row.sceneTitle)} · ${escapeHtml(row.duration)}</small></span>
      <span class="detail scores">${escapeHtml(row.speakingLabel)}<small>${escapeHtml(row.listeningLabel)}</small></span>${icon('replay')}`,'row',row.id)).join('')}</div>` :
    `<section class="panel empty">${msg('noHistory')} ${button('home',msg('goPractice'),'link')}</section>`}
    <p class="muted">${msg('localHistory')}</p>`
}
function settings(v) {
  return `<h1>${msg('settings')}</h1><div class="panel settings">
    <div>${msg('language')} ${languagePicker()}</div>
    <div>${msg('difficulty')} ${modes(v)}</div>
    <div>${msg('largeText')} ${button('large',msg(v.large ? 'enabled' : 'enable'),'soft')}</div>
    <div>${msg('voice')} <span>${room.state.enabled ? msg(room.state.voice) : escapeHtml(v.voiceLabel)}</span></div>
    <div>${msg('storage')} <span>${msg('storageValue')}</span></div>
    ${button('privacy',msg('privacy') + icon('next'),'row')}
    ${v.consented ? button('revoke',msg('revoke'),'row') : ''}
    ${button('feedback',msg('feedback')+icon('next'),'row')}
    ${button('clear',msg('clear'),'row danger')}</div>
    ${liveSettings()}<p class="muted">${msg('syncInfo')}</p>`
}
function player(v, quiz) {
  const line = quiz ? v.course.quiz : v.step
  const locked = v.recording || v.audioState === 'recognizing'
  return `<div class="player">
      <div class="voice"><div class="wave ${v.playing ? 'animate' : ''}">${'<i></i>'.repeat(7)}</div>
      <div><b>${msg('persona')}</b><small aria-live="polite">${v.audioState === 'idle' && (quiz || v.step.done) ? msg('playbackDone') : escapeHtml(v.audioLabel)}</small></div></div>
      ${(v.subtitle || !v.canPlay) ? `<p class="english" lang="en">${escapeHtml(line.en)}</p>` : ''}
      ${v.translated && !quiz ? `<p>${escapeHtml(line.zh)}</p>` : ''}
      <div class="tools">
      ${v.canPlay ? button(v.playing ? 'stop':'replay',v.playing ? icon('stop')+msg('stopPlayback') : icon('replay')+msg('listenAgain'),'soft','',locked) +
        button('slow', icon('slow')+msg('slower'),'soft','',locked) : ''}
      ${quiz ? '' : button('translate', icon('translate')+msg('explainChinese'),'soft','',locked)}
      ${v.canPlay ? button('subtitle',icon('subtitle')+msg(v.subtitle ? 'hideCaptions' : 'showCaptions'),'soft') : ''}</div>
    </div>`
}
function recorder(v, review = false) {
  const working = v.audioState === 'recognizing'
  const submit = v.recording || working
  const input = v.typing && !review && !submit
  return `<div class="response">
    ${input ? `<form><input name="reply" lang="en" autocomplete="off" aria-label="${msg('typeEnglish')}" value="${escapeHtml(v.draft)}" maxlength="250" placeholder="${msg('replyPlaceholder')}"><button class="primary" type="submit">${msg('send')}</button></form>` :
      v.canSpeak ? button('record', icon('mic')+msg(working ? 'recognizing' : v.recording ? 'sendRecording' : review ? 'sayAgain' : 'tapToSpeak'), 'primary ' + (v.recording ? 'hot' : ''),'',working) : ''}
    ${submit ? button('stop',msg('cancel'),'link') : !review && v.canSpeak ? button('typing',msg(v.typing ? 'useVoice' : 'typeEnglish'),'link') : ''}
  </div>`
}
function practice(v) {
  if (v.liveLesson) return livePractice(v)
  return `<div class="exercise">
    <p class="kicker">${escapeHtml(v.today.scene === v.course.scene ? v.today.sceneTitle : v.scenes.find(s=>s.id===v.course.scene).title)} / ${msg('conversation')}</p>
    <h1>${escapeHtml(v.course.title)}</h1><p>${escapeHtml(v.course.goal)}</p>
    <div class="panel practice">
      ${v.reply ? `<p class="said">${msg('youSaid')} · <span lang="en">${escapeHtml(v.reply)}</span></p>` : ''}
      ${player(v,false)}
      ${v.step.done ? button('quiz',msg('enterQuiz') + icon('next'),'primary') :
        `<div class="prompt">${v.hint ? `<b lang="en">${escapeHtml(v.step.hint)}</b>` : ''}
        ${button('hint', msg(v.hint ? 'hideHint' : 'giveHint'), 'link')}</div>${recorder(v)}`}
    </div>${!v.step.done ? button('quiz',msg('skipSpeaking'),'link skip','',v.recording || v.audioState === 'recognizing') : ''}</div>`
}
function quiz(v) {
  if (v.liveLesson) return liveQuiz(v)
  return `<div class="exercise"><p class="kicker">${msg('quiz')} / ${msg('listenMessage')}</p>
    <h1>${escapeHtml(v.course.quiz.zh)}</h1><div class="panel practice">${player(v,true)}
    <div class="choices">${v.course.quiz.choices.map((choice,i)=>button('answer',escapeHtml(choice),'answer',i)).join('')}</div></div></div>`
}
function review(v) {
  const r = v.result
  return `<div class="exercise"><p class="kicker">${msg('review')}</p><h1>${msg(r.correct ? 'correct' : 'tryAgain')}</h1>
    <div class="panel practice">
    <div class="pair"><strong>${msg('quiz')}${r.quizHelp ? ' · '+msg('assisted') : ''}</strong>${!v.liveLesson && v.canPlay ? button('replay',icon('sound')+msg('replayMessage'),'link') : ''}</div>
    <p class="english" lang="en">${escapeHtml(v.course.quiz.en)}</p>
    <p>${escapeHtml(msg(r.correct ? 'correctAnswer' : 'incorrectAnswer',{choice:r.choice, answer:r.answer}))} ${escapeHtml(v.course.quiz.explanation)}</p>
    <hr><div class="pair"><strong>${msg('speaking')} · ${escapeHtml(r.speakingLabel)}</strong>${!v.liveLesson && v.canPlay ? button('model', icon('sound')+msg('model'),'link') : ''}</div>
    <p class="muted">${msg('assistance')} · ${escapeHtml(r.assistance)}</p><p class="english" lang="en">${escapeHtml(v.course.model)}</p><p>${escapeHtml(r.feedback)}</p>
    ${v.retryText ? '<p class="said">'+escapeHtml(v.retryText)+'</p>' : ''}${v.liveLesson ? `<p class="muted">${msg('liveEstimate')}</p>` : recorder(v,true)}</div>
    <div class="pair">${button('restart',msg('newTask'),'link')}${button('home',msg('finish'),'primary')}</div></div>`
}

const views = { home, plan, history: historyView, settings, practice, quiz, review }
let lastPage
function render(v) {
  locale = Object.hasOwn(window.sheLabels, v.locale) ? v.locale : 'zh-CN'
  document.documentElement.lang = locale
  document.title = 'She-English'
  const languageFocused = document.activeElement?.hasAttribute('data-language')
  const reply = document.activeElement?.name === 'reply'
  const selection = reply && document.activeElement.selectionStart
  app.className = v.large ? 'large' : ''
  app.innerHTML = header(v) + `<main class="wrap">${v.error ? '<p role="alert">'+escapeHtml(v.error)+'</p>' : ''}${views[v.page](v)}</main>` +
    `<footer>${msg('footer')} · ${msg(room.state.enabled ? 'liveSpeech' : 'deviceSpeech')}</footer>`
  if (v.page !== lastPage) window.scrollTo(0,0)
  lastPage = v.page
  if (languageFocused) app.querySelector('[data-language]')?.focus()
  if (reply) {
    const input = app.querySelector('input')
    if (input) { input.focus(); input.setSelectionRange(selection,selection) }
  }
}

const liveMode = document.body?.dataset?.live
const room = window.createLiveRoom({
  configured: Boolean(liveMode), custom: liveMode === 'custom',
  createAudio: window.createLiveAudio, evaluate: window.evaluateLive,
  change() { render(study.localized()) },
  tick(seconds) {
    const el = document.querySelector('#live-clock')
    if (el) el.textContent = countdown(seconds)
  },
  captions() {
    for (const role of ['user','assistant']) {
      const el = document.querySelector('#live-' + role)
      if (el) {
        el.textContent = room.history(role)
        el.scrollTop = el.scrollHeight
      }
    }
  }
})

const study = window.createStudy({
  live: room,
  read(key) { try { return JSON.parse(localStorage.getItem('xs:' + key)) } catch { return null } },
  write(key, data) { localStorage.setItem('xs:' + key, JSON.stringify(data)) },
  capabilities: { asr: Boolean(window.SpeechRecognition || window.webkitSpeechRecognition), tts: Boolean(window.speechSynthesis) },
  createAudio: window.createAudio, cloud: null, render,
  consent: '浏览器的语音识别服务可能联网处理本次英文语音。小舍不保存录音或对话文字。也可选择输入英文。',
  confirm: (title,text) => window.confirm(title + '\n\n' + text),
  alert: (title,text) => window.alert(title + '\n\n' + text),
  async copy(text) {
    try { await navigator.clipboard.writeText(text); window.alert(msg('copied')) }
    catch { window.prompt(msg('copyPrompt'), text) }
  },
  feedback: () => window.open('https://github.com/JeremySheLYU/xiaoshe-english/issues','_blank','noopener,noreferrer')
})

app.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]')
  if (!button) return
  const { action, value } = button.dataset
  if (action === 'voiceChoice') return room.choose(value)
  if (action === 'connect') return room.connect()
  if (action === 'mute') return room.toggleMute()
  if (action === 'hangup') return room.end('已挂断，麦克风已关闭。')
  if (action === 'deviceLesson') {
    room.choose('device')
    return study.act('switchDevice')
  }
  study.act(action,value)
})
app.addEventListener('change', event => {
  if (event.target.matches('select[data-language]')) study.act('language', event.target.value)
})
app.addEventListener('input', event => {
  if (event.target.name === 'reply') study.input(event.target.value)
})
app.addEventListener('submit', event => {
  event.preventDefault()
  study.act('sendText', event.target.elements.reply.value)
})
window.addEventListener('pageshow', () => study.resume())
window.addEventListener('storage', () => study.resume())
