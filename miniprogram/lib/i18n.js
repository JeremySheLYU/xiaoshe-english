'use strict'

// Course content and provider messages stay in their original language at rest.
// Only UI fields go through these tables. Never translate a user's transcript,
// a typed reply, the text used for voice authorization, or a scoring key.
const lessons = require('./lesson-locales')
const messages = require('./message-locales')

const locales = ['zh-CN', 'zh-TW', 'en']
const labels = {
  '已开口 · 待确认': ['已開口 · 待確認', 'Spoke · not confirmed'],
  '独立完成': ['獨立完成', 'Completed independently'],
  '提示后完成': ['提示後完成', 'Completed with help'],
  '文字对话': ['文字對話', 'Typed response'],
  '只练听力': ['只練聽力', 'Listening only'],
  '中文讲解': ['中文講解', 'Chinese explanation'],
  '开头提示': ['開頭提示', 'Sentence starter'],
  '重听': ['重聽', 'Replay'],
  '慢速': ['慢速', 'Slow playback'],
  '字幕': ['字幕', 'Captions'],
  '未使用': ['未使用', 'None'],
  '轮到你了': ['輪到你了', 'Your turn'],
  '正在准备声音…': ['正在準備聲音…', 'Preparing audio…'],
  '小舍正在说话': ['小舍正在說話', 'Xiaoshe is speaking'],
  '正在听你说…': ['正在聽你說…', 'Listening…'],
  '录音已结束，请发送或重录': ['錄音已結束，請傳送或重錄', 'Recording stopped. Send it or try again.'],
  '正在听写…': ['正在轉寫…', 'Transcribing…'],
  '本人录音': ['本人錄音', 'Original recording'],
  'AI 合成': ['AI 合成', 'AI-generated voice'],
  '录音已中断，可以重新说一次。': ['錄音中斷了，可以再說一次。', 'Recording was interrupted. Please try again.'],
  '听力答对': ['聽力答對', 'Listening correct'],
  '听力待复习': ['聽力待複習', 'Review listening'],
  '（有辅助）': ['（有輔助）', ' (with help)'],
  '家人授权合成音色': ['家人授權合成音色', 'Authorized family voice'],
  '通用合成语音': ['通用合成語音', 'Standard voice'],
  '字幕模式': ['字幕模式', 'Captions only'],
  '尚未同步': ['尚未同步', 'Not synced yet'],
  '这一步没有完成，请重试。': ['這一步沒有完成，請重試。', 'That step did not finish. Please try again.'],
  '请先说一句或输入英文。': ['請先說一句或輸入英文。', 'Say something or type a reply in English.'],
  '已说出关键信息': ['已說出關鍵資訊', 'You included the key details.'],
  '可以再听听示范': ['可以再聽聽示範', 'Try listening to the example again.'],
  '小舍没有听清，换个说法试试。': ['小舍沒有聽清楚，換個說法試試。', 'Xiaoshe did not catch that. Try saying it another way.'],
  '使用麦克风': ['使用麥克風', 'Use your microphone?'],
  '你主动追问，确认了关键信息。': ['你主動追問，確認了關鍵資訊。', 'You asked a follow-up question to confirm the key details.'],
  '语音与记录': ['語音與紀錄', 'Voice and history'],
  '练习结果保留 30 天，可随时清除。': ['練習結果保留 30 天，可隨時清除。', 'Results are kept for 30 days. You can delete them at any time.'],
  '只有开启同步才上传学习进度。关闭同步后已保存的云端记录仍按原期限清理。': ['啟用同步才會上傳進度。關閉後，已上傳的紀錄仍會在原期限屆滿時清除。', 'Progress is uploaded only when sync is on. Turning it off keeps existing cloud records until they expire.'],
  '本网页的进度仅保存在当前浏览器。': ['網頁版的進度只儲存在目前的瀏覽器。', 'Web progress is saved in this browser only.'],
  '进度只保存在这台设备上。': ['進度只留在這部裝置上。', 'Progress is stored on this device only.'],
  '下次使用麦克风前会再次询问。': ['下次使用麥克風前會再次詢問。', 'We’ll ask again before using your microphone.'],
  '清除练习记录？': ['清除練習紀錄？', 'Clear practice history?'],
  '清除本机及已关联的云端进度。练习计划会重新开始。': ['清除本機與已連結的雲端進度。練習計劃會重新開始。', 'This will delete local and linked cloud progress and restart your plan.'],
  '清除这个浏览器的学习进度，练习计划会重新开始。': ['清除這個瀏覽器的學習進度，練習計劃會重新開始。', 'This will delete progress from this browser and restart your plan.'],
  '清除这台设备的学习进度，练习计划会重新开始。': ['清除這部裝置的學習進度，練習計劃會重新開始。', 'This will delete progress from this device and restart your plan.'],
  '同步练习进度？': ['同步練習進度？', 'Sync practice history?'],
  '用当前微信账号同步近 30 天的练习日期、场景、耗时、听说结果和提示使用情况。换设备可恢复记录。': ['以目前的微信帳號同步近 30 天的練習日期、情境、時長、聽說結果及提示使用情況。換裝置後可恢復紀錄。', 'Use this WeChat account to sync the past 30 days of dates, topics, time spent, listening and speaking results, and hints used. You can restore them on another device.'],
  '已挂断，麦克风已关闭。': ['已掛斷，麥克風已關閉。', 'Call ended. Your microphone is off.']
}
const translations = Object.assign(Object.create(null), lessons, messages, labels)

function translate(text, locale) {
  if (!text || locale === 'zh-CN' || !locales.includes(locale)) return text
  const index = locale === 'zh-TW' ? 0 : 1
  const pair = translations[text]
  if (pair) return pair[index]
  const prefix = '本机记录已清除，云端删除待重试。'
  if (text.startsWith(prefix) && text.length > prefix.length) {
    return translate(prefix, locale) + (index ? ' ' : '') + translate(text.slice(prefix.length), locale)
  }
  return text
}

function weeklyText({dates, count, topics, listening, speaking}, locale) {
  if (locale === 'en') {
    if (!count) return 'Ready to practice English with Xiaoshe this week.'
    const days = dates + (dates === 1 ? ' day' : ' days')
    const sessions = count + (count === 1 ? ' session' : ' sessions')
    const list = topics.map(t => translate(t, locale)).join(' · ')
    return 'This week I practiced on ' + days + ' and completed ' + sessions +
      '. Topics I practiced — ' + list + '. I answered ' + listening +
      (listening === 1 ? ' listening question' : ' listening questions') +
      ' and completed ' + speaking + (speaking === 1 ? ' speaking task' : ' speaking tasks') + ' without help.'
  }
  if (locale === 'zh-TW') {
    if (!count) return '這週我準備和小舍一起練英語。'
    return '這週我和小舍練了 ' + dates + ' 天，完成 ' + count + ' 次練習。練過' +
      topics.map(t => translate(t, locale)).join('、') + '。聽力小測有 ' + listening +
      ' 次獨立答對，口語任務有 ' + speaking + ' 次獨立完成。'
  }
  if (!count) return '这周我准备和小舍一起练英语。'
  return '这周我和小舍练了' + dates + '天，完成' + count + '次练习。练过' + topics.join('、') +
    '。听力小测有' + listening + '次独立答对，口语任务有' + speaking + '次独立完成。'
}

// Translate changed fields only. Rebuilding a full history on every audio
// callback would also make WeChat redraw hundreds of unchanged rows.
function localizeFields(data, locale) {
  if (locale === 'zh-CN') return data
  const t = value => translate(value, locale)
  const fields = (obj, keys) => {
    const result = { ...obj }
    for (const key of keys) if (typeof obj[key] === 'string') result[key] = t(obj[key])
    return result
  }
  const localized = fields(data, ['error','cloudMessage','audioLabel','voiceLabel'])
  if (data.scenes) localized.scenes = data.scenes.map(s => fields(s,['title','description']))
  if (data.today) localized.today = fields(data.today,['title','sceneTitle','reviewTitle'])
  if (data.planLessons) localized.planLessons = data.planLessons.map(d => fields(d,['title']))
  if (data.status) localized.status = fields(data.status,['last'])
  if (data.rows) localized.rows = data.rows.map(row => fields(row,['title','sceneTitle','speakingLabel']))
  if (data.course) {
    const c = data.course
    localized.course = {
      ...fields(c,['title','goal','tip']),
      opening: fields(c.opening,['zh']),
      quiz: { ...fields(c.quiz,['zh','explanation']), choices: c.quiz.choices.map(t) }
    }
  }
  if (data.step) localized.step = fields(data.step,['zh'])
  if (data.result) {
    localized.result = fields(data.result,['choice','answer','speakingLabel','feedback'])
    localized.result.assistance = data.result.assistance.split('、').map(t).join(locale === 'en' ? ', ' : '、')
  }
  return localized
}

module.exports = { locales, translate, localizeFields, weeklyText }
