'use strict';

const STORAGE_KEY = 'xiaoshe-progress-v1';
const DAY = 86400000;
const SCENES = ['call', 'coffee', 'station'];
const NAMES = { call: '约视频电话', coffee: '咖啡店点单', station: '车站问路' };
const HELP = ['zh', 'hint', 'repeat', 'slow', 'subtitle'];
const SPEAKING = ['solo', 'help', 'skip', 'text', 'partial'];
const BOOLS = ['guided', 'listening', 'quizHelp', 'clarified', 'plan'];

function localDay(time) {
  const d = new Date(time);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
}

function uniqueId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

// Copy only lesson results. User utterances, recordings and private voice settings never enter storage.
function cleanRow(row, time) {
  if (!row || typeof row.id !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(row.id) ||
      !Number.isSafeInteger(row.at) || row.at <= time - 30 * DAY || row.at > time + 300000 ||
      !SCENES.includes(row.scene) || !Number.isInteger(row.day) || row.day < 1 || row.day > 7 ||
      !Number.isInteger(row.attempt) || row.attempt < 0 || row.attempt > 100000 ||
      !Number.isInteger(row.seconds) || row.seconds < 0 || row.seconds > 86400 ||
      !SPEAKING.includes(row.speaking) || !BOOLS.every(key => typeof row[key] === 'boolean') ||
      !Array.isArray(row.help) || row.help.length > 20 || !row.help.every(item => HELP.includes(item))) {
    return null;
  }
  return {
    id: row.id, at: row.at, scene: row.scene, day: row.day, attempt: row.attempt,
    guided: row.guided, speaking: row.speaking, listening: row.listening, quizHelp: row.quizHelp,
    clarified: row.clarified, help: Array.from(new Set(row.help)), seconds: row.seconds, plan: row.plan
  };
}

function recordsByDate(rows, time) {
  const seen = new Map();
  for (const raw of rows) {
    const row = cleanRow(raw, time);
    if (row && !seen.has(row.id)) seen.set(row.id, row);
  }
  return Array.from(seen.values()).sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}

function reviewTopic(records, scene, day, time) {
  const date = localDay(time);
  const latest = new Map();
  for (const row of records) {
    if (row.scene === scene && row.day < day && !latest.has(row.day)) latest.set(row.day, row);
  }
  const previous = Array.from(latest.values()).filter(row => localDay(row.at) < date);
  const needsPractice = row => !row.listening || row.quizHelp || row.speaking === 'help' || row.speaking === 'partial';
  const byOldest = (a, b) => a.at - b.at || a.day - b.day;
  const weak = previous.filter(needsPractice).sort(byOldest);
  if (weak.length) return weak[0].day;
  if (day !== 4 && day !== 7) return null;
  const spaced = previous.filter(row => date - localDay(row.at) >= 2).sort(byOldest);
  return spaced.length ? spaced[0].day : null;
}

function makePlan(rows, time) {
  // If two devices both finish a day, its earliest planned completion anchors the next date.
  const date = localDay(time);
  const last = rows.find(row => row.plan && localDay(row.at) <= date);
  let day = 1;
  let scene = SCENES[0];
  let attempt = 0;
  let complete = false;
  if (last) {
    const lastDate = localDay(last.at);
    const daily = rows.filter(row => row.plan && localDay(row.at) === lastDate);
    const first = daily[daily.length - 1];
    complete = lastDate === date;
    day = complete ? first.day : first.day % 7 + 1;
    scene = !complete && first.day === 7
      ? SCENES[(SCENES.indexOf(first.scene) + 1) % SCENES.length] : first.scene;
    if (complete) attempt = first.attempt;
  }
  if (!complete) {
    // Attempts alternate lesson variants on repeated visits to this exact topic.
    const same = rows.filter(row => row.scene === scene && row.day === day);
    attempt = same.reduce((next, row) => Math.max(next, row.attempt + 1), 0);
  }
  const reviewDay = reviewTopic(rows, scene, day, time);
  return { scene, day, attempt, review: reviewDay !== null, reviewDay, complete };
}

function createProgress({ read, write, cloud, now = Date.now }) {
  let queue = Promise.resolve();
  function state() {
    const saved = read(STORAGE_KEY) || {};
    const before = Array.isArray(saved.records) ? saved.records : [];
    const records = recordsByDate(before, now());
    const data = {
      records, enabled: saved.enabled === true, linked: saved.linked === true,
      pending: saved.pending === true, lastSync: Number(saved.lastSync) || 0,
      epoch: typeof saved.epoch === 'string' ? saved.epoch : null,
      clearId: saved.clearId || null, fence: saved.fence || null
    };
    if (records.length !== before.length) save(data);
    return data;
  }
  function save(data) { write(STORAGE_KEY, data); }
  function status() {
    const s = state();
    return { enabled: s.enabled, pending: !!(s.clearId || (s.enabled && s.pending)), lastSync: s.lastSync };
  }
  function records() { return state().records; }
  function add(raw) {
    const s = state();
    const row = cleanRow(raw, now());
    if (!row) throw new Error('这次练习记录无效，请检查手机时间后重试。');
    if (!s.records.some(stored => stored.id === row.id)) {
      s.records = recordsByDate([row].concat(s.records), now());
      s.pending = true;
      save(s);
    }
  }
  function weekRows() {
    const time = now();
    const date = localDay(time);
    const monday = date - (new Date(time).getDay() + 6) % 7;
    return records().filter(row => localDay(row.at) >= monday && localDay(row.at) <= date);
  }
  function summary() {
    const week = weekRows();
    if (!week.length) return '这周我准备和小舍一起练英语。';
    const topics = Array.from(new Set(week.map(row => NAMES[row.scene]))).join('、');
    const dates = new Set(week.map(row => localDay(row.at))).size;
    const listening = week.filter(row => row.listening && !row.quizHelp).length;
    const speaking = week.filter(row => row.speaking === 'solo').length;
    return '这周我和小舍练了' + dates + '天，完成' + week.length + '次练习。' +
      '练过' + topics + '。听力小测有' + listening + '次独立答对，口语任务有' + speaking + '次独立完成。';
  }

  function enqueue(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }
  async function call(event) {
    if (typeof cloud !== 'function') return null;
    const result = await cloud(event);
    if (result == null) return null;
    if (!Array.isArray(result.records) || typeof result.epoch !== 'string' || !result.epoch ||
        (event.action === 'sync' && typeof result.reset !== 'boolean')) {
      throw new Error('云端未确认同步。请保留本机记录并重试。');
    }
    return result;
  }

  async function synchronize() {
    let s = state();
    if (!s.enabled && !s.clearId) return status();
    const fence = s.fence;
    if (s.clearId) {
      const clearId = s.clearId;
      let response;
      try {
        response = await call({ action: 'clear', clearId, epoch: s.epoch });
        if (!response) throw new Error('未连接云服务');
      } catch (error) {
        throw new Error('本机记录已清除，云端删除待重试。' + (error.message || '请检查网络。'));
      }
      s = state();
      if (s.fence !== fence || s.clearId !== clearId) return status();
      s.clearId = null;
      s.epoch = response.epoch;
      s.linked = true;
      const haveNewLessons = s.records.length > 0;
      if (s.enabled) s.records = recordsByDate(response.records.concat(s.records), now());
      s.lastSync = now();
      s.pending = haveNewLessons;
      save(s);
      if (!s.enabled || !haveNewLessons) return status();
    }

    const submittedIds = new Set(s.records.map(row => row.id));
    const wasLinked = s.linked;
    // The request can commit even when this device never sees an acknowledgement.
    s.linked = true;
    s.pending = true;
    save(s);
    const response = await call({ action: 'sync', epoch: s.epoch, records: s.records });
    s = state();
    if (s.fence !== fence || !s.enabled) return status();
    if (!response) {
      s.enabled = false;
      s.linked = wasLinked;
      s.pending = false;
      save(s);
      throw new Error('当前版本仅在本机保存，请在已配置云服务的小程序中开启同步。');
    }
    // A clear on another device invalidates every row under the old epoch.
    const addedDuringSync = response.reset ? [] : s.records.filter(row => !submittedIds.has(row.id));
    s.records = recordsByDate(response.records.concat(addedDuringSync), now());
    s.epoch = response.epoch;
    s.lastSync = now();
    s.pending = addedDuringSync.length > 0;
    save(s);
    return status();
  }
  function sync() { return enqueue(synchronize); }
  function setSync(enabled) {
    const s = state();
    if (enabled && typeof cloud !== 'function') {
      return Promise.reject(new Error('当前为本机体验。请在已配置云服务的小程序中开启同步。'));
    }
    if (s.enabled !== Boolean(enabled)) {
      s.enabled = Boolean(enabled);
      s.fence = uniqueId();
      if (s.enabled) s.pending = true;
      save(s);
    }
    return enabled ? sync() : Promise.resolve(status());
  }
  function clear() {
    const s = state();
    s.records = [];
    s.fence = uniqueId();
    // Reuse an unacknowledged remote clear ID for idempotent retries.
    if (s.linked || s.enabled || s.clearId) s.clearId = s.clearId || uniqueId();
    s.pending = false;
    save(s);
    return s.clearId ? sync() : Promise.resolve(status());
  }
  return {
    records, add, today: () => makePlan(records(), now()), weekCount: () => weekRows().length,
    summary, clear, sync, setSync, status
  };
}

module.exports = { createProgress };
