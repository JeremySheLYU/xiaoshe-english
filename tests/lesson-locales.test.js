'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { lesson, scenes } = require('../miniprogram/lib/lessons');
const locales = require('../miniprogram/lib/lesson-locales');

function renderedCourseCopy() {
  const sources = new Set();
  for (const scene of scenes) {
    sources.add(scene.title);
    sources.add(scene.description);
    for (let day = 1; day <= 7; day++) {
      // Two dialogue variants and seven quiz variants complete a cycle in 14 attempts.
      for (let attempt = 0; attempt < 14; attempt++) {
        for (const guided of [true, false]) {
          const course = lesson(scene.id, day, attempt, guided);
          const quiz = course.quiz;
          for (const text of [course.title, course.goal, course.tip, course.opening.zh, quiz.zh, quiz.explanation, ...quiz.choices]) {
            sources.add(text);
          }
          for (const line of Object.values(course.lines)) sources.add(line.zh);
        }
      }
    }
  }
  return sources;
}

test('each scene, task, feedback line, and quiz has both UI translations', () => {
  const sources = renderedCourseCopy();
  assert.deepEqual(new Set(Object.keys(locales)), sources);
  for (const source of sources) {
    const pair = locales[source];
    assert.ok(Array.isArray(pair) && pair.length === 2, source);
    for (const translated of pair) assert.equal(translated.trim().length > 0, true, source);
    assert.doesNotMatch(pair[1], /[\u3400-\u9fff]/u, source);
  }
});

test('examples and learner-facing English dialogue continue to use their original texts', () => {
  for (const scene of scenes) {
    for (let day = 1; day <= 7; day++) {
      for (const attempt of [0, 1]) {
        for (const guided of [true, false]) {
          const course = lesson(scene.id, day, attempt, guided);
          const original = [course.model, course.quiz.en];
          for (const line of Object.values(course.lines)) original.push(line.en, line.hint);
          for (const english of original) assert.equal(locales[english], undefined, english);
        }
      }
    }
  }
});

test('similar alternatives stay distinct and time answers stay recognizable', () => {
  for (const scene of scenes) {
    for (let day = 1; day <= 7; day++) {
      const course = lesson(scene.id, day, 0);
      for (const language of [0, 1]) {
        const answers = course.quiz.choices.map(choice => locales[choice][language]);
        assert.equal(new Set(answers).size, course.quiz.choices.length);
      }
    }
  }
  assert.deepEqual(locales['3:30'], ['3:30', '3:30']);
  assert.deepEqual(locales['约视频电话'], ['約視訊通話', 'Plan a video call']);
});
