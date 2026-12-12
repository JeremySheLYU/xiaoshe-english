'use strict';

const { createHash } = require('node:crypto');
const { InputError, sync, clear, reserveSpeech, liveRecords, storeRecords } = require('./progress');
const { createSpeech, validateAudio } = require('./tencent');
const COLLECTION = 'xiaoshe_progress';

function ownerKey(openid) {
  return createHash('sha256').update(openid).digest('hex').slice(0, 32);
}

function createStore(db) {
  async function change(key, transform) {
    return db.runTransaction(async transaction => {
      const ref = transaction.collection(COLLECTION).doc(key);
      const { data } = await ref.get();
      const state = { ...(data || {}) };
      delete state._id;
      const result = transform(state);
      await ref.set({ data: state });
      return result;
    });
  }
  return {
    change,
    async sweep(now) {
      const filter = db.command.gt(0).and(db.command.lte(now));
      const started = Date.now();
      let purged = 0;
      do {
        const batch = await db.collection(COLLECTION).where({ nextExpiry: filter })
          .field({ _id: true }).limit(50).get();
        for (let offset = 0; offset < batch.data.length; offset += 5) {
          await Promise.all(batch.data.slice(offset, offset + 5).map(item =>
            change(item._id, state => { storeRecords(state, liveRecords(state, now)); })
          ));
        }
        purged += batch.data.length;
        if (batch.data.length < 50) break;
      } while (Date.now() - started < 20000);
      return { cleaned: purged };
    }
  };
}

function createHandler({ getContext, store, speech, family, lessonLines, readClip, env = process.env, now = Date.now }) {
  const allowed = new Set((env.XIAOSHE_FAMILY_OPENIDS || '').split(',').map(value => value.trim()).filter(Boolean));
  return async function handle(event = {}) {
    const { OPENID: openid } = getContext() || {};
    // TRIGGER_SRC is supplied by CloudBase. Event fields alone cannot authorize a sweep.
    if (!openid && env.TRIGGER_SRC === 'timer' && event?.Type === 'Timer' &&
        event.TriggerName === 'expireProgress') {
      try {
        return await store.sweep(now());
      } catch {
        // Reject so the asynchronous trigger can record and retry a failed sweep.
        throw new Error('过期练习清理暂未完成。');
      }
    }
    try {
      if (typeof openid !== 'string' || !openid) throw new InputError('请从微信小程序重新进入。');
      const key = ownerKey(openid);
      const familyReady = allowed.has(openid) && family.isFamilyConfigured();
      switch (event.action) {
        case 'status':
          return { openid, family: familyReady, asr: speech.configured, tts: speech.configured };
        case 'sync':
          return await store.change(key, state => sync(state, event, now()));
        case 'clear':
          return await store.change(key, state => clear(state, event, now()));
        case 'asr': {
          if (!speech.configured) throw new InputError('语音识别尚未开启，可以先用文字作答。');
          validateAudio(event.audio);
          await store.change(key, state => reserveSpeech(state, 'asr', now()));
          return { text: await speech.recognize(event.audio) };
        }
        case 'tts': {
          if (typeof event.text !== 'string' || !['en', 'zh'].includes(event.lang)) {
            throw new InputError('请选择课程中的一句话播放。');
          }
          const text = event.text.trim();
          if (!text || text.length > (event.lang === 'en' ? 500 : 150) || /[<>]/.test(text)) {
            throw new InputError('这句话暂时无法朗读。');
          }
          const useFamily = event.family === true;
          if (useFamily && (!familyReady || !lessonLines[event.lang]?.includes(text))) {
            throw new InputError('家庭音色仅供已授权家人播放课程内的句子。');
          }
          if (!useFamily && !speech.configured) throw new InputError('通用语音暂未开启。');
          await store.change(key, state => reserveSpeech(state, 'tts', now()));
          const options = { text, lang: event.lang, slow: event.slow === true };
          if (event.extraSlow === true) options.extraSlow = true;
          if (useFamily && event.lang === 'zh' && Object.prototype.hasOwnProperty.call(lessonLines.clips || {}, text)) {
            // Only a server-owned course mapping may select private audio. Never use client file IDs.
            const clipKey = lessonLines.clips[text];
            const fileID = env[clipKey];
            if (readClip && fileID && fileID.startsWith('cloud://')) {
              try {
                const clip = await readClip(fileID);
                if (Buffer.isBuffer(clip) && clip.length > 0 && clip.length <= 512 * 1024) {
                  return { audio: clip.toString('base64'), family: true, recorded: true };
                }
              } catch (_) { /* Fall back to the authorized synthetic voice for the same line. */ }
            }
            const name = (env.XIAOSHE_FAMILY_NAME || '').trim();
            if (clipKey.startsWith('XIAOSHE_INTRO_') && name && name.length <= 12 && !/[<>]/.test(name)) {
              options.text = text.replace(/^妈，/, () => name + '，');
            }
          }
          const audio = useFamily ? await family.synthesizeFamily(options) : await speech.synthesize(options);
          return { audio, family: useFamily };
        }
        default:
          throw new InputError('这个操作暂不支持，请更新小程序。');
      }
    } catch (error) {
      if (error instanceof InputError) return { error: error.message };
      if (event?.action === 'tts') return { error: '语音暂时无法播放，请重试或查看字幕。' };
      if (event?.action === 'asr') return { error: '识别暂时不可用，请重试或输入文字。' };
      return { error: '云端暂时无法连接，请稍后重试。' };
    }
  };
}

let handler;
exports.main = async event => {
  if (!handler) {
    const cloud = require('wx-server-sdk');
    cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
    handler = createHandler({
      getContext: () => cloud.getWXContext(),
      store: createStore(cloud.database({ throwOnNotFound: false })),
      speech: createSpeech(),
      family: require('./family'),
      readClip: async fileID => (await cloud.downloadFile({ fileID })).fileContent,
      lessonLines: require('./lesson-lines.json')
    });
  }
  return handler(event);
};
exports.createHandler = createHandler;
exports.createStore = createStore;
