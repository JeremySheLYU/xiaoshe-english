'use strict'

const { createStudy } = require('../../lib/study')
const { createAudio } = require('../../lib/wx-audio')
const { languages, labelsFor } = require('../../lib/wx-labels')

async function callCloud(event) {
  let response
  try {
    response = await wx.cloud.callFunction({ name: 'xiaoshe', data: event })
  } catch (_) {
    throw new Error('云端暂时不可用，请稍后重试。')
  }
  if (!response.result || response.result.error) {
    throw new Error(response.result && response.result.error || '云端没有返回结果，请重试。')
  }
  return response.result
}

function modal(title, content, labels, showCancel = true) {
  return new Promise(resolve => wx.showModal({
    title, content, showCancel, confirmColor: '#16483c',
    confirmText: labels.ok, cancelText: labels.cancel,
    success: result => resolve(result.confirm), fail: () => resolve(false)
  }))
}

Page({
  data: { page: 'loading', locale: 'zh-CN', t: labelsFor('zh-CN'), languages },
  async onLoad() {
    const available = getApp().hasCloud
    let capabilities = {}
    if (available) {
      try { capabilities = await callCloud({ action: 'status' }) }
      catch (_) { /* An offline session can still complete text lessons. */ }
    }
    if (this.closed) return
    const linked = Boolean(capabilities.openid)
    const scope = 'xs:' + (capabilities.openid || 'local') + ':'
    let initial = true
    this.study = createStudy({
      capabilities, createAudio, cloud: linked ? callCloud : null,
      cloudMessage: linked ? '微信云开发已连接' : available ? '连接失败，本次为本机体验。重新打开可重连。' : '当前为本机体验。配置微信云开发后可同步进度和使用语音。',
      read: key => wx.getStorageSync(scope + key),
      write: (key, value) => wx.setStorageSync(scope + key, value),
      confirm: (title, content) => modal(title, content, this.data.t),
      alert: (title, content) => modal(title, content, this.data.t, false),
      copy: data => wx.setClipboardData({ data }),
      feedback: () => wx.setClipboardData({ data: 'https://github.com/JeremySheLYU/xiaoshe-english/issues' }),
      consent: '发送后，本轮英语录音会交给腾讯云做语音识别。小舍不保存原音，识别文本只在本次练习中使用。也可用文字回答或只练听力。',
      render: (state, changes) => {
        const languageChanged = this.data.locale !== state.locale
        const next = initial || changes.page || languageChanged ? state : changes
        const switched = this.data.page !== state.page
        this.setData(languageChanged ? { ...next, t: labelsFor(state.locale) } : next)
        if (switched) wx.pageScrollTo({ scrollTop: 0, duration: 0 })
        initial = false
      }
    })
  },
  act(event) {
    const { action, value } = event.currentTarget.dataset
    if (this.study) this.study.act(action, value)
  },
  draft(event) { if (this.study) this.study.input(event.detail.value) },
  sendText(event) { if (this.study) this.study.act('sendText', event.detail.value) },
  onShow() { if (this.study) this.study.resume() },
  onHide() { if (this.study) this.study.stop() },
  onUnload() {
    this.closed = true
    if (this.study) this.study.dispose()
  }
})
