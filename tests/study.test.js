'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { createStudy } = require('../miniprogram/lib/study')
const { standalone } = require('../tools/preview')

function setup({ capabilities = { tts: true, asr: true }, confirm = true, cloud } = {}) {
  const local = new Map()
  const spoken = []
  const answers = []
  const prompts = []
  let time = new Date(2026, 10, 16, 9).getTime()
  const study = createStudy({
    now: () => time, capabilities, cloud,
    read: k => local.get(k), write: (k,v) => local.set(k,v),
    confirm: async title => { prompts.push(title); return confirm },
    render() {},
    createAudio({ state }) {
      return {
        async play(lines) { state('playing'); spoken.push(lines); state('idle') },
        async start() { state('recording') },
        async submit() { state('recognizing'); const reply = await answers.shift(); state('idle'); return reply },
        stop() { state('idle') }, dispose() {}
      }
    }
  })
  return { study, v: study.state, local, spoken, prompts, answers, advance(ms) { time += ms } }
}

test('A full lesson: ask for clarification, confirm, listen, review, repeat and find the saved result', async () => {
  const { study, v, spoken, local, prompts, answers, advance } = setup()
  const act = study.act
  await act('start')
  assert.deepEqual(spoken[0].map(item => item.lang), ['zh','en'])
  assert.equal(v.subtitle, false)
  for (const answer of ['Did you say before four?', 'Friday at 4:30', 'Yes']) {
    answers.push(answer)
    await act('record')
    assert.equal(v.recording,true)
    await act('record')
  }
  assert.equal(prompts.length, 1)
  assert.equal(v.step.done, true)
  advance(91000)
  await act('quiz')
  assert.equal(v.page, 'quiz')
  await act('answer',2)
  await act('answer',0)
  assert.equal(v.result.correct, true)
  assert.equal(v.result.speakingLabel,'独立完成')
  assert.match(v.result.feedback,/追问/)
  assert.equal(v.today.complete,true)
  assert.equal(v.rows.length,1)
  assert.equal(v.rows[0].duration,'1分31秒')
  await act('replay')
  assert.equal(spoken.at(-1)[0].text,v.course.quiz.en)
  await act('model')
  assert.equal(spoken.at(-1)[0].text,v.course.model)
  assert.doesNotMatch(JSON.stringify([...local]),/Friday|before four|Yes/)
  await act('history')
  await act('filter','station')
  assert.equal(v.rows.length,0)
  await act('filter','call')
  assert.equal(v.rows.length,1)
  await act('retry', v.rows[0].id)
  assert.equal(v.course.attempt,1)
  await act('home')
  advance(86400000)
  study.resume()
  assert.equal(v.today.day,2)
  await act('history')
  await act('period','today')
  assert.equal(v.rows.length,0)
  await act('period','week')
  assert.equal(v.rows.length,1)
  await act('clear')
  assert.equal(v.today.day,1)
  assert.equal(v.rows.length,0)
})

test('A declined microphone request allows a typed reply and assisted listening', async () => {
  const { study, v, spoken } = setup({confirm:false})
  const act = study.act
  await act('start')
  await act('record')
  assert.equal(v.recording,false)
  await act('translate')
  assert.deepEqual(spoken.at(-1).map(line => line.lang), ['zh','en'])
  await act('typing')
  study.input('How about four thirty on Friday?')
  await act('sendText')
  assert.equal(v.step.state.phase,'confirm')
  await act('sendText','Yes')
  await act('quiz')
  await act('replay')
  await act('answer','2')
  assert.equal(v.result.quizHelp,true)
  assert.equal(v.result.speakingLabel,'文字对话')
  assert.equal(v.result.assistance,'中文讲解')
  assert.match(v.summary,/0次独立答对/)
})

test('A late recognition result cannot advance a new lesson', async () => {
  const { study, v, answers } = setup()
  let done
  answers.push(new Promise(resolve => { done = resolve }))
  await study.act('start')
  await study.act('record')
  const pending = study.act('record')
  await study.act('home')
  await study.act('scene','station')
  await study.act('lesson','2')
  done('Friday at 4:30')
  await pending
  assert.equal(v.course.scene,'station')
  assert.equal(v.reply,'')
  assert.equal(v.turn,1)
  assert.equal(v.rows.length,0)
})

test('Caption-only lessons and skipped dialogue never claim unaided speech or listening', async () => {
  const { study, v, advance } = setup({capabilities:{}})
  await study.act('start')
  assert.equal(v.subtitle,true)
  await study.act('quiz')
  await study.act('answer',v.course.quiz.answer)
  assert.equal(v.result.quizHelp,true)
  assert.equal(v.result.speakingLabel,'只练听力')
  await study.act('home')
  await study.act('start')
  assert.equal(v.course.attempt,1)
  advance(86400000)
  study.resume()
  assert.equal(v.today.reviewDay,1)
})

test('The standalone page includes runnable scripts and renders without external resources', () => {
  const page = standalone()
  const entry = require('node:path').join(__dirname, '../dist/xiaoshe.html')
  assert.equal(page === require('node:fs').readFileSync(entry,'utf8'), true, 'Run npm run build after updating the browser experience.')
  assert.doesNotMatch(page,/<script[^>]+src=|rel="stylesheet"/)
  const app = { addEventListener() {} }
  const context = vm.createContext({
    document: { documentElement: {}, querySelector() { return app }, addEventListener() {} },
    window: { addEventListener() {}, scrollTo() {} },
    localStorage: { getItem() { return null } }
  })
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length,1)
  scripts.forEach(([,code]) => vm.runInContext(code,context))
  assert.match(app.innerHTML,/开始今天的练习/)
  assert.match(app.innerHTML,/听清日期和时间/)
})
