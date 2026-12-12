'use strict'

const MAX_RECORD_MS = 45 * 1000
let sharedManager
let currentRecording
let fileSequence = 0
let cleanedDirectory

function deferred() {
  let resolve
  let reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  // Native events (especially permission cancellation) can precede the consumer.
  promise.catch(() => {})
  return { promise, resolve, reject }
}

function cancelled() {
  const error = new Error('操作已取消。')
  error.code = 'CANCELLED'
  return error
}

function removeFile(path) {
  if (!path) return
  try { wx.getFileSystemManager().unlinkSync(path) } catch (_) { /* WeChat may own or have removed a temporary file. */ }
}

function clearInterruptedPlaybackFiles() {
  const directory = wx.env.USER_DATA_PATH
  if (cleanedDirectory === directory) return
  cleanedDirectory = directory
  // A process kill can skip dispose(). Only remove this module's previous MP3s.
  try {
    for (const filename of wx.getFileSystemManager().readdirSync(directory)) {
      if (/^xs-english-\d+-\d+\.mp3$/.test(filename)) removeFile(directory + '/' + filename)
    }
  } catch (_) { /* No readable application directory yet. */ }
}

// RecorderManager is global, and does not expose offStop/offStart. Bind once;
// a previous page's delayed stop event must never become the next page's clip.
function recorder() {
  const manager = wx.getRecorderManager()
  if (manager === sharedManager) return manager
  sharedManager = manager
  manager.onStart(() => {
    const session = currentRecording
    if (!session) return
    session.started = true
    if (session.abandoned) requestStop(session)
    else session.ready.resolve()
  })
  manager.onStop(result => {
    const session = currentRecording
    currentRecording = null
    const path = result && result.tempFilePath
    if (!session || session.abandoned) removeFile(path)
    if (!session) return
    session.drained.resolve()
    if (session.abandoned) return
    if (!path || !session.started) {
      removeFile(path)
      session.fail(new Error('没有收到录音，请再试一次。'))
      return
    }
    session.finish(path, result.duration)
  })
  manager.onError(() => {
    const session = currentRecording
    currentRecording = null
    if (!session) return
    session.drained.resolve()
    if (!session.abandoned) session.fail(new Error('录音失败，请检查麦克风权限后重试。'))
  })
  manager.onInterruptionBegin(() => {
    if (currentRecording && !currentRecording.abandoned) currentRecording.interrupt()
  })
  return manager
}

function requestStop(session) {
  if (!session.started || session.stopSent || currentRecording !== session) return
  session.stopSent = true
  try { sharedManager.stop() } catch (_) {
    currentRecording = null
    session.drained.resolve()
    if (!session.abandoned) session.fail(new Error('录音未能结束，请重试。'))
  }
}

function authorize(api, options, errorMessage) {
  return new Promise((resolve, reject) => {
    api(Object.assign({}, options, {
      success: resolve,
      fail: () => reject(new Error(errorMessage))
    }))
  })
}

function createAudio({ cloud, state = () => {}, onLimit = () => {}, onInterrupt = () => {} }) {
  clearInterruptedPlaybackFiles()
  let active
  let disposed = false

  function check(op) {
    if (active !== op || disposed) throw cancelled()
  }

  function wait(op, promise) {
    return Promise.race([promise, op.abort.promise])
  }

  function releasePlayer(op) {
    if (op.player) {
      const player = op.player
      op.player = null
      try { player.destroy() } catch (_) { /* Device already released the player. */ }
    }
    removeFile(op.playPath)
    op.playPath = ''
  }

  function end(op) {
    if (active !== op) return
    active = null
    releasePlayer(op)
    removeFile(op.clip)
    op.clip = ''
    if (!disposed) state('idle')
  }

  function stop() {
    const op = active
    if (!op) return
    const reason = cancelled()
    op.abort.reject(reason)
    if (op.session && currentRecording === op.session) {
      op.session.abandoned = true
      requestStop(op.session)
    }
    end(op)
  }

  function interrupt() {
    if (!active) return
    stop()
    onInterrupt()
  }

  function begin(kind) {
    if (disposed) throw cancelled()
    stop()
    const op = { kind, abort: deferred(), player: null, playPath: '', clip: '' }
    active = op
    state('loading')
    return op
  }

  async function play(lines) {
    const op = begin('play')
    try {
      for (const line of lines) {
        check(op)
        state('loading')
        const family = Boolean(line.family)
        const result = await wait(op, cloud({
          action: 'tts', text: line.text, lang: line.lang, slow: Boolean(line.slow), family,
          ...(line.extraSlow ? { extraSlow: true } : {})
        }))
        check(op)
        if (!result || !result.audio) throw new Error('暂时没有收到语音，请再试一次。')
        if (family && !result.family) throw new Error('家庭音色暂时不可用，请切换到通用音色。')
        op.playPath = wx.env.USER_DATA_PATH + '/xs-english-' + Date.now() + '-' + (++fileSequence) + '.mp3'
        try {
          wx.getFileSystemManager().writeFileSync(op.playPath, result.audio, 'base64')
        } catch (_) {
          throw new Error('语音暂时无法保存，请检查手机可用空间后重试。')
        }
        const player = wx.createInnerAudioContext()
        op.player = player
        const ended = deferred()
        player.onEnded(ended.resolve)
        player.onError(() => ended.reject(new Error('语音未能播放，请重试。')))
        player.obeyMuteSwitch = false
        player.src = op.playPath
        player.play()
        state('playing', result.recorded ? '本人录音' : 'AI 合成')
        await wait(op, ended.promise)
        check(op)
        releasePlayer(op)
      }
    } finally {
      end(op)
    }
  }

  async function start() {
    const op = begin('record')
    try {
      if (typeof wx.requirePrivacyAuthorize === 'function') {
        await wait(op, authorize(options => wx.requirePrivacyAuthorize(options), {},
          '需要先同意隐私保护指引才能录音，您也可以继续听力练习。'))
        check(op)
      }
      await wait(op, authorize(options => wx.authorize(options), { scope: 'scope.record' },
        '麦克风未授权。您可以在小程序设置中允许录音，也可以继续听力练习。'))
      check(op)
      const manager = recorder()
      if (currentRecording && currentRecording.abandoned) {
        await wait(op, currentRecording.drained.promise)
        check(op)
      }
      if (currentRecording) throw new Error('麦克风正被占用，请稍后重试。')
      const ready = deferred()
      const done = deferred()
      const session = {
        ready, done, drained: deferred(), started: false, stopSent: false, abandoned: false,
        interrupt,
        finish(path, duration) {
          if (active !== op) { removeFile(path); return }
          op.clip = path
          if (op.submitting) { done.resolve(); return }
          // A short unsolicited stop is a device interruption, not a completed answer.
          if (typeof duration === 'number' && duration < MAX_RECORD_MS - 1000) { interrupt(); return }
          op.atLimit = true
          done.resolve()
          state('limit')
          onLimit()
        },
        fail(error) {
          ready.reject(error)
          done.reject(error)
          if (session.started && !op.submitting && active === op) interrupt()
        }
      }
      op.session = session
      currentRecording = session
      try {
        manager.start({ duration: MAX_RECORD_MS, format: 'mp3', sampleRate: 16000, numberOfChannels: 1, encodeBitRate: 48000 })
      } catch (_) {
        currentRecording = null
        session.drained.resolve()
        throw new Error('无法启动录音，请检查麦克风权限后重试。')
      }
      await wait(op, ready.promise)
      check(op)
      if (!op.atLimit && !op.submitting) state('recording')
    } catch (error) {
      end(op)
      throw error
    }
  }

  async function submit() {
    const op = active
    if (!op || op.kind !== 'record' || !op.session || !op.session.started) {
      throw new Error('请先录一段英语，再点发送。')
    }
    if (op.submitting) throw new Error('这段录音正在识别中。')
    op.submitting = true
    state('recognizing')
    try {
      requestStop(op.session)
      await wait(op, op.session.done.promise)
      check(op)
      let audio
      try { audio = wx.getFileSystemManager().readFileSync(op.clip, 'base64') } catch (_) {
        throw new Error('读取录音失败，请重新录音。')
      }
      removeFile(op.clip)
      op.clip = ''
      if (!audio) throw new Error('这段录音是空的，请重新录音。')
      const result = await wait(op, cloud({ action: 'asr', audio }))
      check(op)
      const text = result && typeof result.text === 'string' && result.text.trim()
      if (!text) throw new Error('没有听清，请再说一次。')
      return text
    } finally {
      end(op)
    }
  }

  if (typeof wx.onAudioInterruptionBegin === 'function' && typeof wx.offAudioInterruptionBegin === 'function') {
    wx.onAudioInterruptionBegin(interrupt)
  }
  function dispose() {
    disposed = true
    stop()
    if (typeof wx.offAudioInterruptionBegin === 'function') wx.offAudioInterruptionBegin(interrupt)
  }

  return { play, start, submit, stop, dispose }
}

module.exports = { createAudio }
