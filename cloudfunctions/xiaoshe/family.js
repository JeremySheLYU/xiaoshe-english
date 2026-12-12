'use strict';

// Beijing Model Studio. Only the authorized cloud handler chooses the lesson text.
const MODEL = 'cosyvoice-v3.5-plus';
const MAX_AUDIO = 1024 * 1024;

function voiceFor(lang) {
  const override = lang === 'zh' ? process.env.XIAOSHE_VOICE_ID_ZH : process.env.XIAOSHE_VOICE_ID_EN;
  return (override || process.env.XIAOSHE_VOICE_ID || '').trim();
}

function isFamilyConfigured() {
  return Boolean(process.env.DASHSCOPE_API_KEY && validWorkspace() && voiceFor('zh') && voiceFor('en'));
}

function validWorkspace() {
  return /^[a-z0-9][a-z0-9-]{0,62}$/i.test(process.env.DASHSCOPE_WORKSPACE_ID || '');
}

async function postVoice(path, body, streaming = false) {
  const key = process.env.DASHSCOPE_API_KEY;
  const workspace = process.env.DASHSCOPE_WORKSPACE_ID;
  if (!validWorkspace() || !key) throw new Error('Configure DASHSCOPE_WORKSPACE_ID and DASHSCOPE_API_KEY for Beijing.');
  const url = 'https://' + workspace + '.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/tts/' + path;
  const headers = {'Content-Type': 'application/json', Authorization: 'Bearer ' + key};
  if (streaming) headers['X-DashScope-SSE'] = 'enable';
  const response = await fetch(url, {
    method: 'POST', headers, body: JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('Voice service returned HTTP ' + response.status + '. Check the Beijing account and configuration.');
  }
  return response;
}

async function synthesizeFamily({text, lang, slow = false, extraSlow = false}) {
  const language = String(lang).split('-')[0].toLowerCase();
  if (!['zh', 'en'].includes(language) || typeof text !== 'string' || !text.trim() || text.length > 500) {
    throw new Error('Expected short Chinese or English lesson text.');
  }
  const voice = voiceFor(language);
  if (!voice) throw new Error('Family voice is not configured.');
  const response = await postVoice('SpeechSynthesizer', {model: MODEL, input: {
    text, voice, format: 'mp3', sample_rate: 24000, rate: extraSlow ? 0.65 : slow ? 0.8 : 1,
    language_hints: [language]
  }}, true);
  // Use only inline audio, never the temporary download link included in the final event.
  const blocks = [];
  let bytes = 0;
  for await (const block of response.body) {
    bytes += block.length;
    if (bytes > 3 * MAX_AUDIO) throw new Error('Voice response exceeded the lesson size limit.');
    blocks.push(block);
  }
  const events = Buffer.concat(blocks).toString('utf8').split(/\r?\n\r?\n/);
  const audio = [];
  let size = 0;
  let finished = false;
  for (const event of events) {
    const data = event.split(/\r?\n/).filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).trimStart()).join('\n');
    if (!data) continue;
    let result;
    try { result = JSON.parse(data); }
    catch { throw new Error('Voice service sent an invalid event.'); }
    if (!result?.output || result.code) throw new Error('Voice synthesis did not succeed.');
    const {output} = result;
    if (output.type === 'sentence-synthesis' && output.audio?.data) {
      const chunk = Buffer.from(output.audio.data, 'base64');
      size += chunk.length;
      if (size > MAX_AUDIO) throw new Error('Audio exceeded the lesson size limit.');
      audio.push(chunk);
    }
    if (output.finish_reason === 'stop') finished = true;
  }
  if (!finished || !size) throw new Error('Voice synthesis returned incomplete audio.');
  return Buffer.concat(audio, size).toString('base64');
}

async function manageVoice(input) {
  const response = await postVoice('customization', {model: 'voice-enrollment', input});
  const result = await response.json();
  if (!result || result.code || !result.output) throw new Error('Voice management failed. Check the Beijing account and voice status.');
  return result.output;
}

module.exports = {MODEL, isFamilyConfigured, synthesizeFamily, manageVoice};
