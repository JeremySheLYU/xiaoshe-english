'use strict';

const { respond } = require('./lessons');

// When the partner's transcript is unavailable, a substantial silence can still
// separate two utterances. A comma or sentence boundary alone never does.
const TURN_GAP_MS = 2200;

function ms(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function clean(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/[’‘]/g, "'")
    .replace(/\[(?:silence|noise|music|inaudible|unintelligible|blank_audio)\]|\((?:silence|noise|inaudible)\)/gi, '');
}

function hasWords(text) {
  return /[a-z0-9\u3400-\u9fff]/i.test(text);
}

function assistantBoundary(previous, current, between) {
  if (previous.end !== null && current.start !== null && current.start < previous.end) return false;
  return between.some(part => {
    // A backchannel entirely inside the learner's previous speech, or a late
    // transcript from the opening prompt, does not make a new learner turn.
    if (part.end !== null && previous.end !== null && part.end <= previous.end) return false;
    if (part.start !== null && current.start !== null && part.start > current.start) return false;
    return true;
  });
}

function userTurns(fragments) {
  const turns = [];
  let previous = null;
  let partner = [];
  for (const raw of fragments) {
    if (!raw || (raw.role !== 'user' && raw.role !== 'assistant')) continue;
    const part = { text: clean(raw.text), start: ms(raw.start), end: ms(raw.end) };
    if (raw.role === 'assistant') {
      if (hasWords(part.text)) partner.push(part);
      continue;
    }
    if (!hasWords(part.text)) {
      // Punctuation and whitespace belong to the preceding learner turn.
      // Neither supplies a fresh time boundary nor cancels a partner turn.
      if (turns.length && part.text && !partner.length) turns[turns.length - 1].push(part);
      continue;
    }
    const gap = previous && previous.end !== null && part.start !== null ? part.start - previous.end : 0;
    if (!previous || gap >= TURN_GAP_MS || assistantBoundary(previous, part, partner)) turns.push([]);
    turns[turns.length - 1].push(part);
    previous = part;
    partner = [];
  }
  return turns;
}

// Same-start overlapping timed fragments can be updated ASR hypotheses. An
// untimed cumulative hypothesis is also recognizable when it extends old text.
function assemble(turn) {
  const parts = [];
  let joined = '';
  for (const part of turn) {
    const prior = parts[parts.length - 1];
    if (prior && part.start !== null && part.start === prior.start &&
        part.end !== null && prior.end !== null && prior.end > prior.start && part.end >= prior.end) {
      parts[parts.length - 1] = part;
      joined = joined.slice(0, joined.length - prior.text.length) + part.text;
    } else {
      const full = part.text.trim();
      if (joined && full.length > joined.trim().length &&
          full.toLowerCase().startsWith(joined.trim().toLowerCase() + ' ')) {
        parts.splice(0, parts.length, part);
        joined = part.text;
      } else {
        parts.push(part);
        joined += part.text;
      }
    }
  }
  // Timed recognizers can send whole trimmed tokens, while a delta stream
  // preserves its spaces (and can split a word). Prefer the stream's spacing.
  const texts = parts.map(part => part.text);
  const streamed = texts.some(text => /^\s|\s$/.test(text));
  return texts.join(streamed ? '' : ' ').replace(/\s*([:',.!?])\s*/g, '$1 ').replace(/(\d)([:.])\s+(?=\d{2}\b)/g, '$1$2')
    .replace(/'\s+(?=[a-z])/gi, "'").replace(/\s+/g, ' ').trim();
}

const helpRequest = /\b(?:how (?:do|should|would|can) (?:i|you) say|how (?:is|do you) (?:that )?pronounce|what does .+ mean|what should i (?:say|answer)|(?:give|show) me (?:a|an|the) (?:hint|example|answer)|(?:in|into) chinese|say (?:that|it) (?:more )?slowly|i (?:didn't|did not|don't|do not) (?:understand|catch|hear))\b|(?:再说一遍|再說一遍|没听清|沒聽清|听不懂|聽不懂|用中文|慢一[点點]|怎么说|怎麼說|提示)/i;
const agreement = /^(?:(?:oh|ah|uh|um|well)[\s,.!]+)*(?:yes|yep|yeah|okay|ok|correct|great|perfect|absolutely|sure|exactly|indeed|fine|confirmed|that's (?:fine|great|perfect|correct|right|it)|that (?:is|sounds) (?:fine|great|perfect|correct|right|good)|that works|sounds (?:good|great|perfect)|works for me|see you|talk to you|got it|all right|let's (?:do it|go with that)|book it|go ahead|please do|i confirm|thank(?:s| you))\b/i;
const anotherChoice = /\b(?:i changed my mind|on second thought|scratch that|make that|i mean(?:t)?|actually|instead i(?:'ll| will| would| want)|change (?:that|it|my order) to)\b\s*[,.:;-]?\s*|[,;.!]\s*no\s*[,;.!]\s*/gi;

function lastCorrection(text) {
  anotherChoice.lastIndex = 0;
  let end = -1;
  while (anotherChoice.exec(text)) end = anotherChoice.lastIndex;
  return end < 0 ? null : text.slice(end).trim();
}

function evaluateLive(course, fragments) {
  const result = { done: false, clarified: false, spoke: false };
  if (!course || !course.opening || !Array.isArray(fragments)) return result;
  let step = course.opening;
  for (const turn of userTurns(fragments)) {
    let text = assemble(turn);
    if (!hasWords(text)) continue;
    result.spoke = true;
    if (helpRequest.test(text)) {
      result.clarified = true;
      continue;
    }
    const correction = lastCorrection(text);
    if (correction !== null) {
      text = correction;
      if (!agreement.test(text)) {
        step = course.opening;
        result.done = false;
      }
    }
    if (!text || /\b(?:but|or|and|instead of|rather than|at)\s*[,.…-]*$/i.test(text)) continue;
    const reply = respond(course, step, text);
    if (reply.clarified) {
      result.clarified = true;
      continue;
    }
    if (step.state.phase !== 'confirm') {
      step = reply;
      continue;
    }
    if (reply.state.phase === 'choose') {
      result.done = false;
      step = reply;
      continue;
    }
    const statesTarget = respond(course, course.opening, text).state.phase === 'confirm';
    if (statesTarget || agreement.test(text)) {
      // respond handles the lesson's known foils, refusals and schedule conflicts.
      // Accept a clear live acknowledgement such as "book it" that its fixed
      // prompt doesn't use. If the learner offers an alternative, stay cautious.
      const hedged = /\b(?:but|maybe|unless|not|except|instead|can't|cannot|won't|before|rather than)\b/i.test(text);
      if (!hedged) result.done = true;
      else if (!reply.done) result.done = false;
    }
    // Keep the confirmation step even after success so a subsequent spoken
    // correction can withdraw that confirmation before the session ends.
  }
  return result;
}

module.exports = { evaluateLive };
