'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { createLiveRoom } = require('../web/live-room')
const { createStudy } = require('../miniprogram/lib/study')
const { evaluateLive } = require('../miniprogram/lib/live-result')
const { standalone } = require('../tools/preview')

function setup(custom = false) {
  const calls = []
  const local = new Map()
  let handlers
  let time = Date.now()
  const now = () => time
  const room = createLiveRoom({
    configured: true, custom, now, evaluate: evaluateLive,
    change() {}, captions() {}, tick() {},
    createAudio(options) {
      handlers = options
      return {
        async connect(input) { calls.push(['connect',input]) },
        say(text) { calls.push(['say',text]) },
        instruct(text) { calls.push(['instruct',text]) },
        mute(on) { calls.push(['mute',on]) },
        close() { calls.push(['close']) }
      }
    }
  })
  const study = createStudy({
    live: room, now, read: key => local.get(key), write: (key,value) => local.set(key,value),
    render() {}, capabilities:{tts:true,asr:true},
    createAudio: () => ({stop() {},dispose() {},play() { calls.push(['device']) }})
  })
  return { room, study, act: study.act, local, calls,
    delta: (...args) => handlers.onDelta(...args),
    advance(ms) { time += ms } }
}

test('Live starts only after explicit connect, then mutes for the quiz and closes on submission', async t => {
  const { study, act, room, calls, local, delta } = setup()
  t.after(() => study.dispose())
  await act('start')
  assert.equal(study.state.liveLesson,true)
  assert.equal(calls.length,0)
  await room.connect()
  assert.equal(calls[0][1].voice,'meridian')
  assert.ok(calls[1][1].includes(study.state.course.opening.en))
  delta('user','How about Friday at 4:30?',0,1200)
  delta('assistant','Yes, shall we put it in the calendar?',1600,2400)
  delta('user','Yes',2500,2900)
  await act('quiz')
  assert.equal(calls.find(c=>c[0]==='mute')[1],true)
  assert.equal(calls.at(-1)[0],'say')
  assert.ok(calls.at(-1)[1].includes(study.state.course.quiz.en))
  delta('assistant',study.state.course.quiz.en,4000,6200)
  await act('answer',2)
  assert.equal(calls.at(-1)[0],'close')
  assert.ok(!calls.some(c => c[0]==='device'))
  assert.equal(study.state.result.speakingLabel,'独立完成')
  assert.equal(study.state.result.quizHelp,false)
  assert.equal(room.history('user'),'')
  assert.doesNotMatch(JSON.stringify([...local]),/Friday|Yes|calendar/)
  await act('history')
  assert.equal(study.state.rows.length,1)
})

test('Live help, incomplete speech, hangup and deliberate device fallback', async t => {
  const { study, act, room, calls, delta } = setup(true)
  t.after(() => study.dispose())
  assert.equal(room.state.voice,'custom')
  room.choose('gleam')
  await act('start')
  await room.connect()
  assert.equal(calls[0][1].voice,'gleam')
  room.toggleMute()
  assert.equal(room.state.muted,true)
  room.toggleMute()
  await act('translate')
  assert.match(calls.at(-1)[1],/普通话/)
  delta('user','Friday',0,800)
  room.end()
  await act('quiz')
  assert.equal(study.state.subtitle,true)
  await act('answer',2)
  assert.equal(study.state.result.quizHelp,true)
  assert.match(study.state.result.speakingLabel,/待确认/)
  await act('home')
  await act('start')
  room.choose('device')
  await act('switchDevice')
  assert.equal(study.state.liveLesson,false)
  assert.equal(calls.at(-1)[0],'device')
})

test('The configured web UI exposes voice choice, call consent and a return to the device edition', async () => {
  const events = {}
  const app = { addEventListener(k,fn) { events[k]=fn } }
  const context = vm.createContext({
    window: { addEventListener() {}, scrollTo() {} },
    document: { documentElement: {}, body:{dataset:{live:'enabled'}}, addEventListener() {}, querySelector(){return app} },
    localStorage: { getItem(){return null} }, clearInterval
  })
  for (const [,code] of standalone().matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(code,context)
  const click = (action,value) => events.click({target:{closest:()=>({dataset:{action,value}})}})
  assert.match(app.innerHTML,/Meridian/)
  const select = value => events.change({target:{matches:selector=>selector === 'select[data-language]', value}})
  assert.equal(context.document.title, 'She-English')
  select('zh-TW')
  assert.equal(context.document.documentElement.lang,'zh-TW')
  assert.match(app.innerHTML,/聽清楚日期和時間/)
  select('en')
  assert.equal(context.document.documentElement.lang,'en')
  assert.match(app.innerHTML,/Listen for the day and time/)
  click('voiceChoice','gleam')
  click('start')
  assert.match(app.innerHTML,/Gleam/)
  assert.doesNotMatch(app.innerHTML.replaceAll('简体中文','').replaceAll('繁體中文',''),/[\u3400-\u9fff]/)
  click('home')
  click('settings')
  select('zh-CN')
  click('home')
  click('voiceChoice','gleam')
  click('start')
  assert.match(app.innerHTML,/接通小舍/)
  assert.match(app.innerHTML,/GPT-Live 1.1 · Gleam/)
  assert.match(app.innerHTML,/按时长计费/)
  click('deviceLesson')
  assert.doesNotMatch(app.innerHTML,/接通小舍/)
  assert.match(app.innerHTML,/输入英文/)
})
