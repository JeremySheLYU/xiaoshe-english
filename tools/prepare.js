'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { scenes, voiceLines } = require('../miniprogram/lib/lessons')
const { greeting, closing } = require('../miniprogram/lib/greetings')

const lines = voiceLines()
lines.zh.push(closing)
lines.clips = { [closing]: 'XIAOSHE_OUTRO' }
for (const scene of scenes) {
  const text = greeting(scene.id, true)
  lines.zh.push(text)
  lines.clips[text] = 'XIAOSHE_INTRO_' + scene.id.toUpperCase()
}
for (const lang of ['en', 'zh']) {
  lines[lang] = [...new Set(lines[lang].map(text => text.trim()))].sort()
}
const out = path.join(__dirname, '../cloudfunctions/xiaoshe/lesson-lines.json')
fs.writeFileSync(out, JSON.stringify(lines, null, 2) + '\n')
console.log('Prepared approved phrases:', lines.en.length, 'English,', lines.zh.length, 'Chinese')
