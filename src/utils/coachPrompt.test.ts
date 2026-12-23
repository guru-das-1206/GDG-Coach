import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankStudent, createDemoStudent } from '../data/seedData';
import {
  buildCoachRuntimeVars,
  buildContextualStarters,
  buildPersonalizedCoachContext,
  findRelevantLibrarySnippets,
  FOLLOW_UPS_MARKER,
  parseCoachFollowUps,
  suggestCoachAction,
} from './coachPrompt';

test('parseCoachFollowUps strips marker block cleanly and extracts up to 3 questions', () => {
  const raw =
    `**Direct answer:** Force equals mass times acceleration (F = ma).\n\n` +
    `${FOLLOW_UPS_MARKER}\n` +
    `- Can you walk me through 1 numerical?\n` +
    `- What is a common exam mistake here?\n` +
    `- Quiz me on Newton's laws\n` +
    `- Extra fourth question ignored`;

  const parsed = parseCoachFollowUps(raw);
  assert.equal(parsed.body, '**Direct answer:** Force equals mass times acceleration (F = ma).');
  assert.deepEqual(parsed.followUps, [
    'Can you walk me through 1 numerical?',
    "What is a common exam mistake here?",
    "Quiz me on Newton's laws",
  ]);
});

test('parseCoachFollowUps hides partial delimiter while streaming', () => {
  const partial = 'Here is the explanation.\n\n[[FOLL';
  const parsed = parseCoachFollowUps(partial);
  assert.equal(parsed.body, 'Here is the explanation.');
  assert.deepEqual(parsed.followUps, []);
});

test('findRelevantLibrarySnippets grounds coach in matching uploaded notes', () => {
  const demo = createDemoStudent('u1', 'Madhushree Sarkar');
  const snippets = findRelevantLibrarySnippets(demo, 'What is the difference between INNER JOIN and LEFT JOIN?');
  assert.equal(snippets.length, 1);
  assert.match(snippets[0], /SQL_Joins_Quick_Notes\.txt/);
  assert.match(snippets[0], /INNER JOIN/);
});

test('buildPersonalizedCoachContext includes actual student name and matching library notes', () => {
  const demo = createDemoStudent('u1', 'Madhushree Sarkar');
  const ctx = buildPersonalizedCoachContext(demo, {
    overrideName: 'Madhushree Sarkar',
    question: 'Explain SQL JOINs',
  });
  assert.match(ctx, /Student name: Madhushree Sarkar/);
  assert.match(ctx, /first name "Madhushree"/);
  assert.doesNotMatch(ctx, /Ananya|Rohan/);
  assert.match(ctx, /SQL_Joins_Quick_Notes\.txt/);
});

test('suggestCoachAction returns helpful contextual mode handoffs', () => {
  assert.equal(suggestCoachAction('turn my notes into flashcards', '', true)?.mode, 'notes');
  assert.equal(suggestCoachAction('give me a quiz on joins', '', true)?.mode, 'quiz');
  assert.equal(suggestCoachAction('how to answer tell me about yourself in interview', '', true)?.mode, 'interview');
  assert.equal(suggestCoachAction('help me choose a career stream', '', false)?.mode, 'explorer');
});

test('buildContextualStarters returns 4 focused starters tailored to student state', () => {
  const blank = createBlankStudent('u2', 'Madhushree');
  const blankStarters = buildContextualStarters(blank);
  assert.equal(blankStarters.length, 4);

  const demo = createDemoStudent('u3', 'Madhushree');
  const demoStarters = buildContextualStarters(demo);
  assert.equal(demoStarters.length, 4);
  assert.ok(demoStarters.some((s) => /Junior Data Analyst/i.test(s.label) || /Junior Data Analyst/i.test(s.prompt)));
});

test('buildCoachRuntimeVars and buildPersonalizedCoachContext pass dynamic vars and lock persona as Madam Shama', () => {
  const demo = createDemoStudent('u4', 'Madhushree Sarkar');
  const vars = buildCoachRuntimeVars(demo, {
    overrideName: 'Madhushree Sarkar',
    routingMode: 'Cloud · Firebase AI Logic',
  });
  assert.equal(vars.USER_NAME, 'Madhushree');
  assert.equal(typeof vars.READINESS_PCT, 'number');
  assert.ok(vars.LEVEL.length > 0);
  assert.equal(typeof vars.STREAK, 'number');
  assert.ok(vars.WEAK_TOPIC.length > 0);
  assert.equal(vars.ROUTING_MODE, 'Cloud · Firebase AI Logic');

  const ctx = buildPersonalizedCoachContext(demo, {
    overrideName: 'Madhushree Sarkar',
    routingMode: 'Cloud · Firebase AI Logic',
  });
  assert.match(ctx, /Persona: You are ALWAYS "Madam Shama"/);
  assert.match(ctx, /USER_NAME=Madhushree/);
  assert.match(ctx, /ROUTING_MODE=Cloud · Firebase AI Logic/);
});
