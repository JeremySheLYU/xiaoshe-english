'use strict';

const { createHash, createHmac, randomUUID } = require('node:crypto');
const { InputError } = require('./progress');

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function hmac(key, text) {
  return createHmac('sha256', key).update(text).digest();
}

function signedHeaders(service, version, action, body, env, timestamp) {
  const host = service + '.tencentcloudapi.com';
  const contentType = 'application/json; charset=utf-8';
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const scope = date + '/' + service + '/tc3_request';
  const canonical = ['POST', '/', '', 'content-type:' + contentType + '\nhost:' + host + '\n',
    'content-type;host', sha256(body)].join('\n');
  const toSign = ['TC3-HMAC-SHA256', timestamp, scope, sha256(canonical)].join('\n');
  const dateKey = hmac('TC3' + env.TENCENT_SECRET_KEY, date);
  const signingKey = hmac(hmac(dateKey, service), 'tc3_request');
  const signature = hmac(signingKey, toSign).toString('hex');
  const auth = 'TC3-HMAC-SHA256 Credential=' + env.TENCENT_SECRET_ID + '/' + scope +
    ', SignedHeaders=content-type;host, Signature=' + signature;
  const headers = {
    'Content-Type': contentType, Authorization: auth, 'X-TC-Action': action,
    'X-TC-Version': version, 'X-TC-Timestamp': String(timestamp)
  };
  if (env.TENCENT_SESSION_TOKEN) headers['X-TC-Token'] = env.TENCENT_SESSION_TOKEN;
  return headers;
}

function createSpeech(env = process.env, fetchImpl = globalThis.fetch) {
  const configured = Boolean(env.TENCENT_SECRET_ID && env.TENCENT_SECRET_KEY);
  async function request(service, version, action, parameters) {
    const body = JSON.stringify(parameters);
    const headers = signedHeaders(service, version, action, body, env, Math.floor(Date.now() / 1000));
    const response = await fetchImpl('https://' + service + '.tencentcloudapi.com/', {
      method: 'POST', headers, body, signal: AbortSignal.timeout(15000), redirect: 'error'
    });
    if (!response.ok) throw new Error('speech service unavailable');
    const { Response: result } = await response.json();
    if (!result || result.Error) throw new Error('speech service unavailable');
    return result;
  }
  return {
    configured,
    async recognize(audio) {
      const result = await request('asr', '2019-06-14', 'SentenceRecognition', {
        EngSerViceType: '16k_en', SourceType: 1, VoiceFormat: 'mp3',
        Data: audio, DataLen: Buffer.from(audio, 'base64').length
      });
      const text = typeof result.Result === 'string' ? result.Result.trim() : '';
      if (!text) throw new InputError('没听清这句话，可以再录一次或输入文字。');
      return text;
    },
    async synthesize({ text, lang, slow, extraSlow }) {
      const english = lang === 'en';
      const result = await request('tts', '2019-08-23', 'TextToVoice', {
        Text: text, SessionId: randomUUID(), Codec: 'mp3', Speed: extraSlow ? -2 : slow ? -1 : 0,
        SampleRate: 16000, PrimaryLanguage: english ? 2 : 1,
        VoiceType: Number(english ? (env.TENCENT_VOICE_EN || 101050) : (env.TENCENT_VOICE_ZH || 101001))
      });
      if (typeof result.Audio !== 'string' || !result.Audio) throw new Error('no audio');
      return result.Audio;
    }
  };
}

function validateAudio(audio) {
  // The Tencent limit applies after Base64 encoding; WeChat records short MP3 turns.
  if (typeof audio !== 'string' || !audio.length || audio.length > 3 * 1024 * 1024 ||
      audio.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) {
    throw new InputError('这段录音无效或太长，请重新录一段短句。');
  }
}

module.exports = { createSpeech, validateAudio };
