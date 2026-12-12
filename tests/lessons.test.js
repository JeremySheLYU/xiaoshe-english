'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { scenes, lesson, respond, voiceLines } = require('../miniprogram/lib/lessons');

test('all 21 lessons have distinct tasks, playable prompts and an independent listening quiz', () => {
  assert.deepEqual(scenes.map(scene => scene.id), ['call', 'coffee', 'station']);
  for (const scene of scenes) {
    const titles = new Set();
    for (let day = 1; day <= 7; day++) {
      const first = lesson(scene.id, day, 0, true);
      titles.add(first.title);
      const second = lesson(scene.id, day, 1, true);
      assert.notEqual(first.model, second.model);
      assert.notEqual(first.quiz.en, second.quiz.en);
      assert.notEqual(first.opening.en, lesson(scene.id, day, 0, false).opening.en);
      assert.notEqual(first.quiz.en, first.opening.en);
      assert.equal(first.quiz.choices.length, 3);
      assert.ok(first.quiz.choices[first.quiz.answer]);
      assert.ok(!JSON.stringify(first).match(/\{[ab]\}/));
      assert.deepEqual(JSON.parse(JSON.stringify(first)), first);
      for (const course of [first, second]) {
        const confirmation = respond(course, course.opening, course.model);
        assert.equal(confirmation.state.phase, 'confirm', course.model);
        assert.equal(confirmation.done, false);
        assert.equal(respond(course, confirmation, 'Yes, that works.').done, true);
      }
    }
    assert.equal(titles.size, 7);
  }
});

test('video call mirrors the family pilot, including clarification, repairs and a spoken close', () => {
  const c = lesson('call', 1);
  const clarification = respond(c, c.opening, 'Did you say before four?');
  assert.equal(clarification.clarified, true);
  assert.match(clarification.en, /After four/);
  const wrongTime = respond(c, clarification, 'Friday at 3:30');
  assert.equal(wrongTime.state.phase, 'choose');
  assert.equal(wrongTime.state.seen.length, 0);
  const wrongDay = respond(c, wrongTime, 'Thursday at 4:30');
  assert.equal(wrongDay.state.phase, 'choose');
  assert.equal(wrongDay.state.seen.length, 0);
  const confirm = respond(c, wrongDay, 'How about half past four on Friday?');
  assert.equal(confirm.state.phase, 'confirm');
  assert.equal(respond(c, confirm, 'What did you say?').state.phase, 'confirm');
  assert.equal(respond(c, confirm, 'Great, Friday at 3:30.').state.phase, 'choose');
  assert.equal(respond(c, c.opening, 'Friday 16:30').state.phase, 'confirm');
  assert.equal(respond(c, confirm, 'Great, see you then.').done, true);
  assert.equal(c.quiz.choices[c.quiz.answer], '3:30');
});

test('mixed information is gathered over turns and unrelated speech does not finish a task', () => {
  const c = lesson('call', 1);
  const empty = respond(c, c.opening, '');
  assert.equal(empty.unclear, true);
  const day = respond(c, empty, 'Friday');
  assert.equal(day.state.phase, 'choose');
  const confirm = respond(c, day, '4:30');
  assert.equal(confirm.state.phase, 'confirm');
  assert.equal(respond(c, confirm, 'purple elephants').done, false);
  const revise = respond(c, confirm, 'No, could we change it?');
  assert.equal(revise.state.phase, 'choose');
  assert.equal(revise.state.seen.length, 0);
  assert.equal(respond(c, revise, 'Yes').done, false);
});

test('meaning-equivalent expressions are recognized in coffee and station settings', () => {
  for (const [scene, day, spoken] of [
    ['coffee', 1, "I'd love a latte, please."],
    ['coffee', 5, 'Takeaway, please.'],
    ['coffee', 6, 'No sugar, please.'],
    ['station', 1, 'The third platform?'],
    ['station', 2, 'I need to go east.'],
    ['station', 4, 'Exit bee.']
  ]) {
    const c = lesson(scene, day);
    assert.equal(respond(c, c.opening, spoken).state.phase, 'confirm', spoken);
  }
  const milk = lesson('coffee', 2);
  assert.equal(respond(milk, milk.opening, 'Soy milk please.').state.phase, 'choose');
  assert.equal(respond(milk, milk.opening, 'Not soy milk, but oat milk please.').state.phase, 'confirm');
});

test('finite voice allowlist includes every scripted line regardless of unit, difficulty and replay', () => {
  const list = voiceLines();
  const allowed = { en: new Set(list.en), zh: new Set(list.zh) };
  assert.equal(list.en.length, allowed.en.size);
  for (const scene of scenes) {
    for (let day = 1; day <= 7; day++) {
      for (let attempt = 0; attempt < 14; attempt++) {
        for (const guided of [true, false]) {
          const c = lesson(scene.id, day, attempt, guided);
          for (const line of Object.values(c.lines)) {
            assert.ok(allowed.en.has(line.en));
            assert.ok(allowed.zh.has(line.zh));
          }
          assert.ok(allowed.en.has(c.quiz.en));
          assert.ok(allowed.en.has(c.model));
        }
      }
    }
  }
});

test('invalid course requests fail clearly', () => {
  for (const args of [['park', 1], ['call', 0], ['station', 9], ['coffee', 4, -1]]) {
    assert.throws(() => lesson(...args), RangeError);
  }
});
