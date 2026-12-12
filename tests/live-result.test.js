'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateLive } = require('../miniprogram/lib/live-result');
const { lesson, scenes } = require('../miniprogram/lib/lessons');

const coffee = lesson('coffee', 1);
const call = lesson('call', 1);
const user = (text, start, end) => ({ role: 'user', text, start, end });
const assistant = (text, start, end) => ({ role: 'assistant', text, start, end });
const empty = { done: false, clarified: false, spoke: false };

test('no transcripts, noise, or assistant demonstrations give the learner credit', () => {
  for (const parts of [undefined, [], [null, {role: 'model', text: 'latte'}],
    [user('[inaudible]'), user('...')], [assistant('I want a latte. Yes, that’s right.')]]) {
    assert.deepEqual(evaluateLive(coffee, parts), empty);
  }
  assert.deepEqual(evaluateLive(coffee, [assistant('Say: a latte'), user('Yes')]), { ...empty, spoke: true });
});

test('accepts full, independent proposal and subsequent confirmation for all 21 units and variants', () => {
  for (const scene of scenes) {
    for (let day = 1; day <= 7; day++) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const course = lesson(scene.id, day, attempt);
        const parts = [user(course.model), assistant('Does that work for you?'), user('That sounds great.')];
        assert.deepEqual(evaluateLive(course, parts), { ...empty, done: true, spoke: true }, course.model);
      }
    }
  }
});

test('accepts punctuation and split-word deltas without timestamps; combines distinct learner details', () => {
  const parts = [
    assistant('When works?'), user(' Friday'), assistant('What time?'),
    user('Four'), user(' thir'), user('ty'), user('.'),
    assistant('Shall we put that in the calendar?'), user('Yes'), user(','), user(' please.'),
  ];
  assert.equal(evaluateLive(call, parts).done, true);
  assert.equal(evaluateLive(call, [user('Friday'), user('at'), user('4'), user(':'), user('30'), assistant('Right?'), user('Yes')]).done, true);
});

test('a single learner utterance never fills both the proposal and confirmation slots', () => {
  assert.equal(evaluateLive(coffee, [user('A latte, please.'), user(' Thank you!')]).done, false);
  assert.equal(evaluateLive(coffee, [user('A latte.', 100, 650), user('Yes.', 720, 900)]).done, false);
  assert.equal(evaluateLive(coffee, [user('A latte.', 100, 650), user('Yes.', 3500, 3800)]).done, true);
});

test('overlapping backchannels do not divide a single utterance; barge-in after key facts can confirm', () => {
  const inside = [user('A latte.', 100, 1300), assistant('Mm-hm.', 750, 990), user('Thanks.', 1000, 1500)];
  assert.equal(evaluateLive(coffee, inside).done, false);
  const barge = [user('A latte.', 100, 600), assistant('A latte, correct?', 550, 1800), user('Exactly.', 1300, 1600)];
  assert.equal(evaluateLive(coffee, barge).done, true);
});

test('learning-support requests and clarification do not supply target information', () => {
  const parts = [assistant('What would you like?'), user('How do I say a latte in English?'), assistant('A latte.'), user('Yes.')];
  assert.deepEqual(evaluateLive(coffee, parts), { ...empty, spoke: true, clarified: true });
  assert.equal(evaluateLive(call, [user('Did you say before four?')]).clarified, true);
  assert.equal(evaluateLive(call, [user('请用中文讲讲。')]).clarified, true);
});

test('corrections within a turn and after a confirmation replace old information', () => {
  const wrong = [user("I'd like a latte. Actually, a cappuccino."), assistant('Okay?'), user('Yes.')];
  assert.equal(evaluateLive(coffee, wrong).done, false);
  const right = [user("A cappuccino. No, a latte."), assistant('Okay?'), user('Yes please.')];
  assert.equal(evaluateLive(coffee, right).done, true);
  const withdrawn = [user('A latte please.'), assistant('Correct?'), user('Yes.'), assistant('Okay.'), user('Actually, make that a mocha.')];
  assert.equal(evaluateLive(coffee, withdrawn).done, false);
  assert.equal(evaluateLive(coffee, withdrawn.concat([assistant('Which one?'), user('A latte.'), assistant('Right?'), user('Book it.')])).done, true);
  assert.equal(evaluateLive(call, [user('Friday at 4:30'), assistant('Correct?'), user('Yes, Friday at 3:30.')]).done, false);
});

test('updated same-span hypotheses replace earlier draft words and incomplete proposals are not graded', () => {
  const parts = [user('A latte.', 100, 510), user('A cappuccino.', 100, 660), assistant('Okay?', 800, 1100), user('Yes.', 1300, 1500)];
  assert.equal(evaluateLive(coffee, parts).done, false);
  assert.equal(evaluateLive(coffee, [user('a latte or'), assistant('Right?'), user('yes')]).done, false);
  assert.equal(evaluateLive(coffee, [user('A'), user('A latte please'), assistant('Right?'), user('yes')]).done, true);
});
