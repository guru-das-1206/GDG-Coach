import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStudent } from '../data/seedData';
import {
  clearLocalProfile,
  getLocalAiCache,
  loadLocalProfile,
  saveLocalProfile,
  setLocalAiCache,
  type StorageLike,
} from './localFirstStore';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('localFirstStore persists, reloads, and clears a student profile including active_exam', () => {
  const store = createMemoryStorage();
  const demo = createDemoStudent('student_local_1');
  demo.active_exam = {
    id: 123456,
    qs: [
      {
        type: 'mcq',
        topic: 'SQL Joins',
        question: 'Which join preserves unmatched left rows?',
        options: ['A) INNER', 'B) LEFT', 'C) RIGHT', 'D) CROSS'],
        answer: 'B',
        marks: 1,
      },
    ],
    endTimeMs: 9999999999999,
    minutes: 15,
    subject: 'SQL',
    dropped: 0,
  };

  assert.equal(saveLocalProfile('student_local_1', demo, store), true);
  const loaded = loadLocalProfile('student_local_1', store);
  assert.ok(loaded);
  assert.equal(loaded.role, demo.role);
  assert.equal(loaded.active_exam?.id, 123456);
  assert.equal(loaded.active_exam?.qs.length, 1);

  clearLocalProfile('student_local_1', store);
  assert.equal(loadLocalProfile('student_local_1', store), null);
});

test('localFirstStore AI cache returns hits before TTL expiry and evicts after expiry', () => {
  const store = createMemoryStorage();
  const baseNow = 1_000_000;

  setLocalAiCache('market_insights', ['Data Analyst', 'India'], { summary: 'Growing field' }, 60_000, baseNow, store);

  const hit = getLocalAiCache<{ summary: string }>('market_insights', ['  data   analyst ', 'INDIA'], baseNow + 30_000, store);
  assert.deepEqual(hit, { summary: 'Growing field' });

  const miss = getLocalAiCache<{ summary: string }>('market_insights', ['Data Analyst', 'India'], baseNow + 61_000, store);
  assert.equal(miss, null);
});
