'use strict';

const { randomUUID } = require('node:crypto');

const DAY = 24 * 60 * 60 * 1000;
const RETENTION = 30 * DAY;
const INITIAL = 'initial';
const HELP = new Set(['zh', 'hint', 'repeat', 'slow', 'subtitle']);
const SCENES = new Set(['call', 'coffee', 'station']);
const SPEAKING = new Set(['solo', 'help', 'skip', 'text', 'partial']);
const MAX_RECORDS = 1500;

class InputError extends Error {}

function validId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,100}$/.test(id);
}

function integer(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

// Only this summary of an exercise may cross the storage boundary.
function normalize(row, now) {
  if (!row || !validId(row.id) || !Number.isSafeInteger(row.at)) {
    throw new InputError('练习记录格式不完整，请更新小程序后重试。');
  }
  if (row.at <= now - RETENTION) return null;
  if (row.at > now + 5 * 60 * 1000) throw new InputError('请校准手机时间后再同步。');
  if (!SCENES.has(row.scene) || !integer(row.day, 1, 7) ||
      !integer(row.attempt, 0, 100000) || !integer(row.seconds, 0, 86400) ||
      !SPEAKING.has(row.speaking) ||
      !['guided', 'listening', 'quizHelp', 'clarified', 'plan'].every(key => typeof row[key] === 'boolean') ||
      !Array.isArray(row.help) || row.help.length > 20 || !row.help.every(value => HELP.has(value))) {
    throw new InputError('练习记录格式不完整，请更新小程序后重试。');
  }
  return {
    id: row.id, at: row.at, scene: row.scene, day: row.day, attempt: row.attempt,
    guided: row.guided, speaking: row.speaking, listening: row.listening,
    quizHelp: row.quizHelp, clarified: row.clarified, help: [...new Set(row.help)],
    seconds: row.seconds, plan: row.plan
  };
}

function liveRecords(state, now) {
  return (state.records || []).filter(row => row.at > now - RETENTION);
}

function storeRecords(state, records) {
  state.records = records;
  // Zero means this account has no course data waiting for physical expiry.
  state.nextExpiry = records.length ? records[0].at + RETENTION : 0;
}

function sync(state, event, now) {
  const epoch = state.epoch || INITIAL;
  const reset = !(event.epoch === epoch || (event.epoch == null && epoch === INITIAL));
  let records = liveRecords(state, now);
  if (!reset) {
    if (!Array.isArray(event.records) || event.records.length > MAX_RECORDS) {
      throw new InputError('一次同步的练习记录过多或格式不正确。');
    }
    const merged = new Map(records.map(row => [row.id, row]));
    for (const raw of event.records) {
      const row = normalize(raw, now);
      if (row && !merged.has(row.id)) merged.set(row.id, row);
    }
    if (merged.size > MAX_RECORDS) throw new InputError('最近三十天的记录已达到同步容量。');
    records = [...merged.values()].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  }
  state.epoch = epoch;
  storeRecords(state, records);
  return { records, epoch, reset };
}

function clear(state, event, now) {
  if (event.clearId != null && !validId(event.clearId)) throw new InputError('清除请求格式有误。');
  const epoch = state.epoch || INITIAL;
  const recent = (state.clearRequests || []).filter(entry => entry.at > now - RETENTION);
  const repeated = event.clearId && recent.some(entry => entry.id === event.clearId);
  if (repeated || (event.epoch != null && event.epoch !== epoch)) {
    const records = liveRecords(state, now);
    storeRecords(state, records);
    return { epoch, records };
  }
  if (event.clearId) recent.push({ id: event.clearId, at: now });
  state.clearRequests = recent.slice(-128);
  state.epoch = randomUUID();
  storeRecords(state, []);
  return { epoch: state.epoch, records: [] };
}

function reserveSpeech(state, action, now) {
  const day = Math.floor((now + 8 * 60 * 60 * 1000) / DAY);
  if (state.speechUsage?.day !== day) state.speechUsage = { day, asr: 0, tts: 0 };
  const cap = action === 'asr' ? 120 : 300;
  if (state.speechUsage[action] >= cap) throw new InputError('今天的语音额度已用完，明天可以继续。');
  state.speechUsage[action]++;
}

module.exports = { InputError, INITIAL, RETENTION, sync, clear, reserveSpeech, liveRecords, storeRecords };
