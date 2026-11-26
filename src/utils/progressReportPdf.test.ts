import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankStudent, createDemoStudent } from '../data/seedData';
import { buildProgressReportFilename, buildProgressReportSnapshot } from './progressReportPdf';

test('buildProgressReportSnapshot captures badges, mock paper scores, and verified readiness levels', () => {
  const demo = createDemoStudent('test_uid');
  const fixedNow = new Date('2026-11-25T12:00:00Z');
  const snap = buildProgressReportSnapshot(demo, fixedNow);

  assert.equal(snap.studentName, 'Ananya Sharma');
  assert.equal(snap.activeGoal, 'Junior Data Analyst');
  assert.equal(snap.generatedOn, '2026-11-25');
  assert.deepEqual(snap.mockScores, [54, 68]);
  assert.equal(snap.mockAverage, 61);
  assert.equal(snap.mockBest, 68);
  assert.ok(snap.evidenceOverall !== null && snap.evidenceOverall > 0);
  assert.ok(snap.badgesUnlockedCount >= 1);
  assert.equal(snap.badgesTotalCount, 8);
  assert.ok(snap.latestSkillCheck !== null);
  assert.equal(snap.latestSkillCheck?.overall, 58);
  assert.ok(snap.syllabusSubjects.length >= 1);
});

test('buildProgressReportSnapshot handles blank student cleanly with zero NaN values', () => {
  const blank = createBlankStudent('blank_uid', 'Rohan Verma');
  const snap = buildProgressReportSnapshot(blank, new Date('2026-11-25T12:00:00Z'));

  assert.equal(snap.studentName, 'Rohan Verma');
  assert.equal(snap.evidenceOverall, null);
  assert.equal(snap.mockAverage, null);
  assert.equal(snap.mockBest, null);
  assert.equal(snap.badgesUnlockedCount, 0);
  assert.equal(snap.latestSkillCheck, null);
});

test('buildProgressReportFilename sanitizes student names cleanly', () => {
  assert.equal(
    buildProgressReportFilename('Ananya Sharma!', '2026-11-25'),
    'madam_shama_progress_report_ananya_sharma_2026-11-25.pdf'
  );
  assert.equal(
    buildProgressReportFilename('   ', '2026-11-25'),
    'madam_shama_progress_report_student_2026-11-25.pdf'
  );
});
