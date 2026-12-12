#!/usr/bin/env node
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {MODEL, manageVoice, synthesizeFamily} = require('../cloudfunctions/xiaoshe/family');

const usage = `Private family voice setup — Node 18+, Beijing Model Studio
  node tools/voice.js enroll zh|en /private/directory/sample.wav
  node tools/voice.js status
  node tools/voice.js test /private/existing/directory
  node tools/voice.js delete --confirm

Set DASHSCOPE_WORKSPACE_ID and DASHSCOPE_API_KEY in the environment.
Use an authorized speaker's own 10–20 second clear sample per candidate (WAV 16-bit, MP3 or M4A, ≥16 kHz).
Enrollment writes the private voice ID to stdout. Save it privately as XIAOSHE_VOICE_ID.
For two selected candidates, the server also accepts XIAOSHE_VOICE_ID_ZH and XIAOSHE_VOICE_ID_EN.
Status and deletion target XIAOSHE_VOICE_ID. Remove a revoked voice from the cloud configuration first.`;

async function outsideProject(location) {
  const target = await fs.realpath(location);
  const root = await fs.realpath(path.join(__dirname, '..'));
  const relative = path.relative(root, target);
  if (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)) {
    throw new Error('Choose a private path outside the source tree.');
  }
  return target;
}

async function enroll(language, sample) {
  if (!['en', 'zh'].includes(language)) throw new Error('Choose zh or en for this sample.');
  const file = await outsideProject(sample);
  const type = {'.wav':'audio/wav', '.mp3':'audio/mpeg', '.m4a':'audio/mp4'}[path.extname(file).toLowerCase()];
  if (!type) throw new Error('Use a WAV, MP3, or M4A file.');
  const stat = await fs.stat(file);
  if (!stat.isFile() || !stat.size || stat.size > 10 * 1024 * 1024) throw new Error('Sample must be a non-empty file up to 10 MB.');
  const audio = 'data:' + type + ';base64,' + (await fs.readFile(file)).toString('base64');
  const result = await manageVoice({
    action: 'create_voice', target_model: MODEL, prefix: 'xiaoshe',
    audio, language_hints: [language], max_prompt_audio_length: 20
  });
  if (typeof result.voice_id !== 'string' || !/^[a-zA-Z0-9_.-]+$/.test(result.voice_id)) {
    throw new Error('No usable voice ID returned. Check your private provider console before retrying.');
  }
  process.stdout.write(result.voice_id + '\n');
}

async function audition(location) {
  const parent = await outsideProject(location);
  if (!(await fs.stat(parent)).isDirectory()) throw new Error('Select an existing private output directory.');
  const clips = [
    ['01-zh', 'zh', '我们先听一遍，没听清的话，随时可以让我再说一次。'],
    ['02-en', 'en', 'The train leaves at four thirty, and the platform is on your left.'],
    ['03-switch-zh', 'zh', '我们再试一次。'],
    ['04-switch-en', 'en', 'Would you like tea or coffee?']
  ];
  const directory = await fs.mkdtemp(path.join(parent, 'xiaoshe-audition-'));
  try {
    for (const [name, lang, text] of clips) {
      const data = await synthesizeFamily({lang, text});
      await fs.writeFile(path.join(directory, name + '.mp3'), Buffer.from(data, 'base64'), {mode: 0o600, flag:'wx'});
    }
  } catch (error) {
    await fs.rm(directory, {recursive:true, force:true});
    throw error;
  }
  console.log('Private synthetic samples: ' + directory + '\nPlay 03 then 04 to check the language switch.');
}

async function main(args) {
  const [command, first, second] = args;
  if (!command || command === '--help' || command === '-h') { console.log(usage); return; }
  if (command === 'enroll' && args.length === 3) return enroll(first, second);
  if (command === 'test' && args.length === 2) return audition(first);
  if ((command === 'status' && args.length === 1) || (command === 'delete' && first === '--confirm' && args.length === 2)) {
    const voice_id = (process.env.XIAOSHE_VOICE_ID || '').trim();
    if (!voice_id) throw new Error('Set the selected private XIAOSHE_VOICE_ID.');
    if (command === 'delete') {
      await manageVoice({action: 'delete_voice', voice_id});
      console.log('Provider confirmed voice deletion. Clear its local samples and cached audio.');
    } else {
      const result = await manageVoice({action: 'query_voice', voice_id});
      console.log('Voice status: ' + (/^[a-z_ -]{1,40}$/i.test(result.status || '') ? result.status : 'unknown'));
    }
    return;
  }
  throw new Error(usage);
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = {main};
