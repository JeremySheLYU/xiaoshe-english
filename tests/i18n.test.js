'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createStudy } = require('../miniprogram/lib/study')
const { labelsFor, languages } = require('../miniprogram/lib/wx-labels')
const { translate, locales } = require('../miniprogram/lib/i18n')

function setup(saved = new Map()) {
  const heard = []
  const prompts = []
  const copies = []
  const state = {}
  const study = createStudy({
    read: k => saved.get(k),
    write: (k, v) => saved.set(k, v),
    now: () => new Date(2026,11,12,11,9).getTime(),
    capabilities: { tts: true, asr: true, family: true },
    render(view, changes) {
      Object.assign(state,changes)
      assert.deepEqual(state,view)
    },
    createAudio: () => ({
      play(lines) { heard.push(lines) }, stop() {}, dispose() {}
    }),
    copy: value => copies.push(value),
    confirm: (title, text) => { prompts.push([title, text]); return false },
    alert: (title, text) => { prompts.push([title, text]) },
    consent: '浏览器的语音识别服务可能联网处理本次英文语音。小舍不保存录音或对话文字。也可选择输入英文。'
  })
  return { study, state, heard, saved, prompts, copies, act:study.act }
}

test('Language is a device preference. Switching it preserves settings, history and the running lesson', async () => {
  const saved = new Map([['preferences',{guided:false,large:true,consented:false,family:false}]])
  const { act, state, study, heard, copies } = setup(saved)
  assert.equal(state.locale,'zh-CN')
  await act('language','zh-TW')
  assert.equal(state.today.title,'聽清楚日期和時間')
  await act('start')
  const opening = state.step.en
  const lesson = study.state.course
  await act('language','en')
  assert.equal(heard.length,1)
  assert.equal(state.step.en,opening)
  assert.equal(state.course.title,'Listen for the day and time')
  assert.equal(study.state.course,lesson)
  assert.doesNotMatch(state.course.goal,/[\u3400-\u9fff]/)
  await act('translate')
  assert.equal(heard.at(-1)[0].text,lesson.opening.zh)
  assert.equal(heard.at(-1)[1].text,opening)
  assert.doesNotMatch(state.step.zh,/[\u3400-\u9fff]/)
  await act('sendText','Friday at 4:30')
  assert.equal(state.reply,'Friday at 4:30')
  await act('sendText','Yes')
  await act('quiz')
  const answer = state.course.quiz.answer
  await act('language','zh-TW')
  assert.equal(state.course.quiz.answer,answer)
  await act('answer',answer)
  assert.equal(state.result.correct,true)
  assert.equal(state.result.speakingLabel,'文字對話')
  await act('language','en')
  assert.equal(state.result.speakingLabel,'Typed response')
  assert.doesNotMatch(JSON.stringify([state.rows,state.result,state.summary]),/[\u3400-\u9fff]/)
  assert.match(state.rows[0].date,/Dec 12/)
  assert.match(state.rows[0].duration,/0m 00s/)
  await act('share')
  assert.equal(copies[0],state.summary)
  const reloaded = setup(saved)
  assert.equal(reloaded.state.locale,'en')
  assert.equal(reloaded.state.large,true)
  assert.equal(reloaded.state.guided,false)
  assert.equal(reloaded.state.family,false)
  assert.equal(reloaded.state.today.complete,true)
  assert.equal(reloaded.state.rows.length,1)
  await reloaded.act('language','bad')
  assert.equal(reloaded.state.locale,'en')
  await reloaded.act('language','zh-CN')
  assert.equal(reloaded.state.rows[0].title,'听清日期和时间')
  assert.equal(reloaded.state.rows[0].id,state.rows[0].id)
  assert.match(reloaded.state.summary,/1天，完成1次/)
})

test('English consent, localized errors and weekly reports never translate student text', async () => {
  const { act, prompts, state, copies } = setup()
  await act('language','en')
  await act('start')
  await act('record')
  await act('privacy')
  assert.match(prompts[0][0],/microphone/i)
  assert.doesNotMatch(JSON.stringify(prompts),/[\u3400-\u9fff]/)
  await act('sendText','字幕')
  assert.equal(state.reply,'字幕')
  assert.match(state.error,/Xiaoshe/)
  await act('language','zh-TW')
  assert.equal(state.reply,'字幕')
  await act('quiz')
  await act('answer',0)
  await act('share')
  assert.match(copies[0],/這週/)
  assert.equal(state.rows[0].listeningLabel,'聽力待複習')
  assert.doesNotMatch(translate('本机记录已清除，云端删除待重试。请检查网络。','en'),/[\u3400-\u9fff]/)
})

test('Native labels and the language picker cover the same three locales',()=>{
  assert.deepEqual(languages.map(x=>x.id),locales)
  const keys = Object.keys(labelsFor('zh-CN')).sort()
  for (const locale of locales) {
    const labels = labelsFor(locale)
    assert.deepEqual(Object.keys(labels).sort(),keys)
    assert.ok(labels.settings && labels.language && labels.startLesson)
  }
})
