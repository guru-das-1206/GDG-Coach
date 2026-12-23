import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveNameFromEmail,
  formatCleanGoalTagline,
  getFirstName,
  isDirectStudentQuestion,
  isSampleStudentName,
  needsOneTimeNamePrompt,
  personalizeMessagesForStudent,
  resolveSignedInDisplayName,
} from './studentIdentity';

test('isSampleStudentName identifies leftover demo names and generic labels', () => {
  assert.equal(isSampleStudentName('Rohan Verma (Class 11)'), true);
  assert.equal(isSampleStudentName('Rohan'), true);
  assert.equal(isSampleStudentName('Ananya Sharma'), true);
  assert.equal(isSampleStudentName('Student'), true);
  assert.equal(isSampleStudentName(''), true);
  assert.equal(isSampleStudentName('Madhushree Sarkar'), false);
  assert.equal(isSampleStudentName('Priya Das'), false);
});

test('resolveSignedInDisplayName replaces Rohan/Ananya/Student with Google display name', () => {
  assert.equal(
    resolveSignedInDisplayName('Rohan Verma (Class 11)', 'Madhushree Sarkar', 'madhu@gmail.com'),
    'Madhushree Sarkar'
  );
  assert.equal(
    resolveSignedInDisplayName('Ananya Sharma', 'Arjun Sen', 'arjun@gmail.com'),
    'Arjun Sen'
  );
  assert.equal(
    resolveSignedInDisplayName('Student', '', 'priya.sen99@gmail.com'),
    'Priya Sen'
  );
  // Keeps a real non-sample custom name chosen by the user
  assert.equal(
    resolveSignedInDisplayName('Madhu', 'Madhushree Sarkar', 'madhu@gmail.com'),
    'Madhu'
  );
});

test('deriveNameFromEmail formats clean fallback names', () => {
  assert.equal(deriveNameFromEmail('sarkarmadhu1206@gmail.com'), 'Sarkarmadhu');
  assert.equal(deriveNameFromEmail('rahul.kumar_07@college.edu'), 'Rahul Kumar');
  assert.equal(deriveNameFromEmail(''), '');
});

test('getFirstName extracts clean first name without class tags', () => {
  assert.equal(getFirstName('Madhushree Sarkar'), 'Madhushree');
  assert.equal(getFirstName('Rohan Verma (Class 11)'), 'Rohan');
  assert.equal(getFirstName('High School Student'), '');
  assert.equal(getFirstName('College Student'), '');
  assert.equal(getFirstName('Student'), '');
  assert.equal(getFirstName(''), '');
});

test('personalizeMessagesForStudent replaces hardcoded Rohan/Ananya greetings with real name', () => {
  const { messages, changed } = personalizeMessagesForStudent(
    [
      {
        id: 'hs-m1',
        role: 'assistant',
        content: 'Welcome, Rohan! I am Madam Shama, your High School & Future Coach.',
      },
      {
        id: 'demo-m1',
        role: 'assistant',
        content: 'Welcome back, Ananya! Your evidence-based readiness is ready.',
      },
      {
        id: 'u-1',
        role: 'user',
        content: 'Welcome, Rohan! Keep my own message unchanged.',
      },
    ],
    'Madhushree Sarkar'
  );
  assert.equal(changed, true);
  assert.equal(messages[0].content, 'Welcome, Madhushree! I am Madam Shama, your High School & Future Coach.');
  assert.equal(messages[1].content, 'Welcome back, Madhushree! Your evidence-based readiness is ready.');
  assert.equal(messages[2].content, 'Welcome, Rohan! Keep my own message unchanged.');
});

test('isDirectStudentQuestion prevents real doubts from being hijacked as career goals', () => {
  assert.equal(isDirectStudentQuestion("What is Newton's second law?"), true);
  assert.equal(isDirectStudentQuestion('Explain polymorphism in Java with an example'), true);
  assert.equal(isDirectStudentQuestion('How should I prepare for my semester exam'), true);
  assert.equal(isDirectStudentQuestion('JEE Main'), false);
  assert.equal(isDirectStudentQuestion('B.Tech CSE Software Developer'), false);
  assert.equal(isDirectStudentQuestion('Class 12 PCM Boards'), false);
});

test('needsOneTimeNamePrompt asks only when both Firebase displayName and profile name are missing/generic', () => {
  assert.equal(needsOneTimeNamePrompt('', ''), true);
  assert.equal(needsOneTimeNamePrompt('Student', null), true);
  assert.equal(needsOneTimeNamePrompt('Rohan', ''), true);
  assert.equal(needsOneTimeNamePrompt('Madhushree', ''), false);
  assert.equal(needsOneTimeNamePrompt('', 'Madhushree Sarkar'), false);
});

test('formatCleanGoalTagline summarizes raw conversational onboarding text cleanly', () => {
  assert.equal(
    formatCleanGoalTagline('hello myself a 2nd year B.Tech student from CSC help me to explore the parts'),
    '2nd Year B.Tech CSE · Exploring tech career paths'
  );
  assert.equal(formatCleanGoalTagline('GATE CS 2026'), 'GATE CS 2026');
  assert.equal(formatCleanGoalTagline('', 'Class 12 PCM'), 'Class 12 PCM');
});
