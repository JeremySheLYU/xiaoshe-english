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
const nav = [['home', '今日练习'], ['plan', '学习计划'], ['history', '我的记录'], ['settings', '设置']]
const landscape = `<div class="landscape" aria-hidden="true">
  <i class="sun"></i><i class="cloud c1"></i><i class="cloud c2"></i>
  <i class="bird"></i><i class="bird b2"></i><i class="bird b3"></i>
  <i class="ridge"></i><i class="hill"></i><i class="lake"></i><i class="shore"></i>
  <i class="field"></i><i class="tree t1"></i><i class="tree t2"></i>
  <div class="house"><i></i><b></b></div><i class="tree t3"></i>
  <i class="grass"></i><i class="grass g2"></i>
</div>`

function header(v) {
  const inLesson = ['practice','quiz','review'].includes(v.page)
  return `<header><div class="wrap mast">
    ${button('home', '<span class="logo">' + icon('home') + '</span>小舍陪你练英语', 'brand')}
    ${inLesson ? button('home', '退出练习', 'soft') : `<nav>${nav.map(([id,label]) =>
      button(id, icon(id) + label, 'nav ' + (id === v.page ? 'selected' : ''))).join('')}</nav>`}
  </div></header>`
}
function modes(v) {
  return `<div class="modes" aria-label="练习难度">${[true,false].map((easy,i) =>
    button('guided', ['有引导','少提示'][i], easy === v.guided ? 'on' : '', '', easy === v.guided)).join('')}</div>`
}
const voiceNames = { meridian: 'Meridian · 男声', gleam: 'Gleam · 女声', custom: '本人授权音色', device: '设备朗读' }
function voicePicker(includeDevice = true) {
  const s = room.state
  const choices = includeDevice ? [...s.voices, 'device'] : s.voices
  const picked = s.enabled ? s.voice : 'device'
  return `<div class="filters live-pick">${choices.map(id =>
    button('voiceChoice',voiceNames[id],id === picked ? 'selected' : '',id)).join('')}</div>`
}

function voiceBar() {
  const s = room.state
  if (!s.configured) return `<div class="live-bar"><b>${icon('sound')} 设备朗读</b>${button('settings','如何启用 GPT-Live 1.1' + icon('next'),'link')}</div>`
  return `<div class="live-bar"><b>${icon('sound')} ${s.enabled ? 'GPT-Live 1.1' : '语音选择'}</b>${voicePicker()}</div>`
}

function liveSettings() {
  return `<section class="panel live-settings"><h2>GPT-Live 1.1 · 实时语音</h2>
    ${room.state.configured ? voicePicker() : '<p>在项目根目录双击 <b>Start_Xiaoshe_Live.command</b>，在终端输入 OpenAI 项目密钥。使用新打开的本机网页。</p>'}
    <p class="muted">仅在 OpenAI 支持的地区使用。点击接通后，麦克风声音通过 WebRTC 传给 OpenAI。通话按时长计费，静音时仍会计费。切到其他标签页会挂断。</p>
    <p class="muted">小舍不保存通话录音和字幕，只在答完小测后记录学习结果。</p></section>`
}
function countdown(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0')
}
function liveClock() {
  return `<span class="remaining">${icon('clock')} <span id="live-clock">${countdown(room.state.seconds)}</span></span>`
}
function transcript(role) {
  return escapeHtml(room.history(role) || (role === 'user' ? '等你开口…' : '等小舍说话…'))
}
function livePractice(v) {
  const s = room.state
  const talking = s.phase === 'connected'
  const connecting = s.phase === 'connecting'
  const repeat = s.phase === 'closed'
  const canQuiz = talking || (repeat && room.history('user').length > 0)
  return `<div class="exercise"><p class="kicker">小舍　/　GPT-Live 1.1 · ${voiceNames[s.voice]}</p>
    <h1>${v.course.title}</h1><p>${v.course.goal}</p>
    <section class="panel practice live-card">
    <div class="live-banner"><div class="wave ${talking && !s.muted ? 'animate' : ''}">${'<i></i>'.repeat(7)}</div>
      <div><b>${talking ? s.muted ? '麦克风已静音' : '已接通，直接说就好' : connecting ? '正在接通小舍…' : repeat ? '通话已结束' : '和小舍聊一聊'}</b>
      <small>${talking ? '可以随时插话，也可以说「慢一点」。' : connecting ? '请允许浏览器使用麦克风。' : '像打电话一样，用英语完成今天的任务。'}</small></div>
      ${talking ? liveClock() : ''}</div>
    ${s.error ? '<p role="alert">'+escapeHtml(s.error)+'</p>' : ''}
    ${talking ? `<div class="tools">
      ${button('replay',icon('replay')+'再听一次') + button('slow',icon('slow')+'慢一点') +
        button('translate',icon('translate')+'用中文讲讲') + button('subtitle',icon('subtitle')+(v.subtitle ? '收起字幕' : '看字幕'))}
      </div>
      ${v.subtitle ? `<div class="captions"><b>小舍</b><p id="live-assistant">${transcript('assistant')}</p><b>你说</b><p id="live-user">${transcript('user')}</p></div>` : ''}
      <div class="prompt">${button('hint','听示范','link') + button('mute',icon('mic') + (s.muted ? '继续说话' : '静音'),'soft') + button('hangup','挂断','danger soft')}</div>` :
      connecting ? button('hangup','取消连接','soft') : `${voicePicker(false)}
      <p class="muted">接通后，麦克风声音将发送给 OpenAI。API 按时长计费，每次最多 5 分钟。小舍不保存录音和对话原文。</p>
      ${button('connect',icon('mic') + (repeat ? '重新接通' : '接通小舍'),'primary')}`}
    </section>
    ${canQuiz ? button('quiz', (talking ? '进入听力小测' : '使用字幕完成小测') + icon('next'),'primary') : ''}
    ${!talking && !connecting ? button('deviceLesson','改用设备朗读或文字练习','link skip') : ''}
    </div>`
}
function liveQuiz(v) {
  const s = room.state
  const active = s.phase === 'connected'
  const q = v.course.quiz
  return `<div class="exercise"><p class="kicker">听力小测　/　GPT-Live 1.1</p>
    <h1>${q.zh}</h1><div class="panel practice">
    ${active ? `<div class="pair"><b>麦克风已静音</b>${liveClock()}</div>
    <p class="muted">听一段新留言，选好答案后自动挂断。</p>
    <div class="tools">${button('replay',icon('replay')+'重听') + button('slow',icon('slow')+'慢一点') +
    button('subtitle',icon('subtitle')+(v.subtitle ? '收起原句' : '看原句'))}</div>` :
    '<p class="muted">通话已结束，请阅读原句后作答。本题会标记为使用辅助。</p>'}
    ${v.subtitle || !active ? '<p class="english" lang="en">' + escapeHtml(q.en) + '</p>' : ''}
    <div class="choices">${q.choices.map((c,i)=>button('answer',escapeHtml(c),'answer',i)).join('')}</div></div>
    ${active ? button('hangup','挂断并改看原句','link skip') : ''}</div>`
}

function home(v) {
  const t = v.today
  return `<section class="intro"><div><p class="kicker">本周已练习 ${v.weekCount} 次</p>
    <h1>${t.complete ? '今天练得不错！' : '今天，开口说几句吧'}</h1></div>${modes(v)}</section>
    ${voiceBar()}
    <section class="hero">${landscape}
      <div class="copy"><div class="eyebrow">${icon(t.scene)} ${t.sceneTitle}　/　第 ${t.day} 节</div>
      <h2>${t.title}</h2><p>${icon('clock')} 约 5 分钟　听一段，聊几句</p>
      ${button('start',icon('play') + (t.complete ? '再练一次' : '开始今天的练习'),'primary')}</div>
    </section>
    <div class="strip"><b>七节进度</b><div class="days">${v.days.map(d =>
      `<span class="day ${d.done ? 'finished' : d.current ? 'current' : ''}" aria-label="第${d.day}节${d.done ? '已完成' : ''}">${d.done ? icon('check') : d.day}</span>`).join('')}</div>
      ${button('plan', '查看计划' + icon('next'), 'link')}</div>
    ${t.reviewDay ? button('reviewDue',icon('replay')+' 推荐复习　'+t.reviewTitle,'soft') : ''}
    <section class="scene-section"><h2>换个场景练习</h2>
      <div class="scenes">${v.scenes.map(s => button('scene', `<span class="symbol ${s.id}">${icon(s.id)}</span>${s.title}${icon('next')}`, 'scene', s.id)).join('')}</div></section>`
}
function filters(v, history) {
  const options = history ? [{id:'all',title:'全部'}, ...v.scenes] : v.scenes
  return `<div class="filters">${options.map(s =>
    button(history ? 'filter' : 'scene',s.title,(history ? v.filter : v.planScene) === s.id ? 'selected' : '',s.id)).join('')}</div>`
}
function plan(v) {
  return `<div class="intro"><h1>学习计划</h1>${modes(v)}</div>${filters(v,false)}
    <p class="muted">每天一节，休息后从上次继续。也可以任选一节加练。</p>
    <div class="panel rows">${v.planLessons.map(d => button('lesson',
      `<span class="day ${d.done ? 'finished' : ''}">${d.done ? icon('check') : d.day}</span>${d.title}
      <small>${d.done ? '再练' : v.today.scene === v.planScene && v.today.day === d.day ? '今日推荐' : '练习'}</small>${icon('next')}`,'row',d.day)).join('')}</div>`
}
function historyView(v) {
  return `<div class="intro"><h1>我的记录</h1>${button('share', '复制周报','soft')}</div>
    <p class="summary">${escapeHtml(v.summary)}</p>${filters(v,true)}
    <div class="filters">${[['all','近 30 天'],['week','本周'],['today','今天']].map(([id,label]) =>
      button('period',label,v.period === id ? 'selected' : '',id)).join('')}</div>
    ${v.rows.length ? `<div class="panel rows">${v.rows.map(row => button('retry',
      `<span class="detail"><b>${row.title}</b><small>${row.date} · ${row.sceneTitle} · ${row.duration}</small></span>
      <span class="detail scores">${row.speakingLabel}<small>${row.listeningLabel}</small></span>${icon('replay')}`,'row',row.id)).join('')}</div>` :
    `<section class="panel empty">没有符合条件的记录。可以切换筛选条件，或完成一次练习。${button('home','去练习','link')}</section>`}
    <p class="muted">当前浏览器保存最近 30 天的练习结果。</p>`
}
function settings(v) {
  return `<h1>设置</h1>${liveSettings()}<div class="panel settings">
    <div>练习难度 ${modes(v)}</div>
    <div>放大文字 ${button('large',v.large ? '已开启' : '开启','soft')}</div>
    <div>小舍的声音 <span>${room.state.enabled ? voiceNames[room.state.voice] : v.voiceLabel}</span></div>
    <div>进度存储 <span>浏览器本机 · 30 天</span></div>
    ${button('privacy','语音和隐私说明' + icon('next'),'row')}
    ${v.consented ? button('revoke','下次使用麦克风前重新询问','row') : ''}
    ${button('feedback','反馈问题'+icon('next'),'row')}
    ${button('clear','清除练习记录','row danger')}</div>
    <p class="muted">微信小程序连接云服务后，可开启跨设备同步和家庭音色。</p>`
}
function player(v, quiz) {
  const line = quiz ? v.course.quiz : v.step
  const locked = v.recording || v.audioState === 'recognizing'
  return `<div class="player">
      <div class="voice"><div class="wave ${v.playing ? 'animate' : ''}">${'<i></i>'.repeat(7)}</div>
      <div><b>小舍</b><small aria-live="polite">${v.audioState === 'idle' && (quiz || v.step.done) ? '播放结束' : v.audioLabel}</small></div></div>
      ${(v.subtitle || !v.canPlay) ? `<p class="english" lang="en">${escapeHtml(line.en)}</p>` : ''}
      ${v.translated && !quiz ? `<p>${escapeHtml(line.zh)}</p>` : ''}
      <div class="tools">
      ${v.canPlay ? button(v.playing ? 'stop':'replay',v.playing ? icon('stop')+'停止播放' : icon('replay')+'再听一次','soft','',locked) +
        button('slow', icon('slow')+'慢一点','soft','',locked) : ''}
      ${quiz ? '' : button('translate', icon('translate')+'用中文讲讲','soft','',locked)}
      ${v.canPlay ? button('subtitle',icon('subtitle')+(v.subtitle ? '收起字幕' : '看字幕'),'soft') : ''}</div>
    </div>`
}
function recorder(v, review = false) {
  const working = v.audioState === 'recognizing'
  const submit = v.recording || working
  const input = v.typing && !review && !submit
  return `<div class="response">
    ${input ? `<form><input name="reply" autocomplete="off" aria-label="输入英文" value="${escapeHtml(v.draft)}" maxlength="250" placeholder="输入你的英文回答"><button class="primary" type="submit">发送</button></form>` :
      v.canSpeak ? button('record', icon('mic')+(working ? '识别中…' : v.recording ? '发送录音' : review ? '再说一次' : '点一下说话'), 'primary ' + (v.recording ? 'hot' : ''),'',working) : ''}
    ${submit ? button('stop','取消','link') : !review && v.canSpeak ? button('typing',v.typing ? '改用语音' : '输入英文','link') : ''}
  </div>`
}
function practice(v) {
  if (v.liveLesson) return livePractice(v)
  return `<div class="exercise">
    <p class="kicker">${v.today.scene === v.course.scene ? v.today.sceneTitle : v.scenes.find(s=>s.id===v.course.scene).title}　/　对话练习</p>
    <h1>${v.course.title}</h1><p>${v.course.goal}</p>
    <div class="panel practice">
      ${v.reply ? `<p class="said">你说　<span lang="en">${escapeHtml(v.reply)}</span></p>` : ''}
      ${player(v,false)}
      ${v.step.done ? button('quiz','进入听力小测' + icon('next'),'primary') :
        `<div class="prompt">${v.hint ? `<b lang="en">${escapeHtml(v.step.hint)}</b>` : ''}
        ${button('hint', v.hint ? '收起提示' : '给我一个开头', 'link')}</div>${recorder(v)}`}
    </div>${!v.step.done ? button('quiz','跳过对话，只练听力','link skip','',v.recording || v.audioState === 'recognizing') : ''}</div>`
}
function quiz(v) {
  if (v.liveLesson) return liveQuiz(v)
  return `<div class="exercise"><p class="kicker">听力小测　/　听一段新留言</p>
    <h1>${v.course.quiz.zh}</h1><div class="panel practice">${player(v,true)}
    <div class="choices">${v.course.quiz.choices.map((choice,i)=>button('answer',escapeHtml(choice),'answer',i)).join('')}</div></div></div>`
}
function review(v) {
  const r = v.result
  return `<div class="exercise"><p class="kicker">练习回顾</p><h1>${r.correct ? '听对了！' : '再听一次，抓住关键词'}</h1>
    <div class="panel practice">
    <div class="pair"><strong>听力小测${r.quizHelp ? ' · 有辅助' : ''}</strong>${!v.liveLesson && v.canPlay ? button('replay',icon('sound')+'重听留言','link') : ''}</div>
    <p class="english" lang="en">${escapeHtml(v.course.quiz.en)}</p>
    <p>${r.correct ? '选对了 '+escapeHtml(r.answer) : '你选了 '+escapeHtml(r.choice)+'，答案是 '+escapeHtml(r.answer)}。${v.course.quiz.explanation}</p>
    <hr><div class="pair"><strong>口语 · ${r.speakingLabel}</strong>${!v.liveLesson && v.canPlay ? button('model', icon('sound')+'听示范','link') : ''}</div>
    <p class="muted">对话辅助 · ${r.assistance}</p><p class="english" lang="en">${escapeHtml(v.course.model)}</p><p>${r.feedback}</p>
    ${v.retryText ? '<p class="said">'+escapeHtml(v.retryText)+'</p>' : ''}${v.liveLesson ? '<p class="muted">实时通话已挂断。口语结果由本机根据语音转写估计。</p>' : recorder(v,true)}</div>
    <div class="pair">${button('restart','换一道再练','link')}${button('home','完成练习','primary')}</div></div>`
}

const views = { home, plan, history: historyView, settings, practice, quiz, review }
let lastPage
function render(v) {
  const reply = document.activeElement?.name === 'reply'
  const selection = reply && document.activeElement.selectionStart
  app.className = v.large ? 'large' : ''
  app.innerHTML = header(v) + `<main class="wrap">${v.error ? '<p role="alert">'+escapeHtml(v.error)+'</p>' : ''}${views[v.page](v)}</main>` +
    `<footer>小舍为 AI 练习伙伴 · ${room.state.enabled ? 'GPT-Live 1.1 合成语音' : '设备合成语音'}</footer>`
  if (v.page !== lastPage) window.scrollTo(0,0)
  lastPage = v.page
  if (reply) {
    const input = app.querySelector('input')
    if (input) { input.focus(); input.setSelectionRange(selection,selection) }
  }
}

const liveMode = document.body?.dataset?.live
const room = window.createLiveRoom({
  configured: Boolean(liveMode), custom: liveMode === 'custom',
  createAudio: window.createLiveAudio, evaluate: window.evaluateLive,
  change() { render(study.state) },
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
    try { await navigator.clipboard.writeText(text); window.alert('周报已复制，你可以自己选择分享给谁。') }
    catch { window.prompt('复制本周摘要', text) }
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
app.addEventListener('input', event => study.input(event.target.value))
app.addEventListener('submit', event => {
  event.preventDefault()
  study.act('sendText', event.target.elements.reply.value)
})
window.addEventListener('pageshow', () => study.resume())
window.addEventListener('storage', () => study.resume())
