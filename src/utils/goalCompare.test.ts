import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankStudent, createDemoStudent } from '../data/seedData';
import {
  buildSideBySideComparison,
  createCustomComparableGoal,
  getSelectableCompareGoals,
  parseTimelineProjection,
} from './goalCompare';

test('parseTimelineProjection parses months, weeks, years, and adjusts for full-time study pace', () => {
  const partTime = parseTimelineProjection('4–6 months', 55, 'Part-time alongside study or work');
  assert.equal(partTime.minMonths, 4);
  assert.equal(partTime.maxMonths, 6);
  assert.equal(partTime.midpointMonths, 5);
  assert.equal(partTime.milestones.length, 4);

  const fullTime = parseTimelineProjection('4–6 months', 55, 'Full-time for 3-6 months');
  assert.ok(fullTime.midpointMonths < partTime.midpointMonths);

  const years = parseTimelineProjection('1–2 years', 35, 'Part-time alongside study or work');
  assert.equal(years.minMonths, 12);
  assert.equal(years.maxMonths, 24);

  const weeks = parseTimelineProjection('4-week active roadmap', 70, 'Part-time alongside study or work');
  assert.ok(weeks.midpointMonths >= 0.8 && weeks.midpointMonths <= 1.2);
});

test('buildSideBySideComparison computes readiness delta, required skill coverage, shared overlap, and timeline winner', () => {
  const demo = createDemoStudent('stu_compare_demo');
  const options = getSelectableCompareGoals(demo);
  assert.ok(options.length >= 2);

  const dataAnalyst = options.find((o) => o.title.toLowerCase().includes('data analyst')) || options[0];
  const govtExam = options.find((o) => o.category.includes('government')) || options[1];

  const cmp = buildSideBySideComparison(demo, dataAnalyst, govtExam);

  assert.equal(cmp.readinessDelta, dataAnalyst.readiness - govtExam.readiness);
  assert.ok(cmp.goalA.requiredSkills.length >= 3);
  assert.ok(cmp.goalB.requiredSkills.length >= 3);
  assert.equal(cmp.goalA.timeline.milestones.length, 4);
  assert.equal(cmp.goalB.timeline.milestones.length, 4);
  assert.ok(cmp.timelineBarPercentA >= 16 && cmp.timelineBarPercentA <= 100);
  assert.ok(cmp.timelineBarPercentB >= 16 && cmp.timelineBarPercentB <= 100);
  assert.equal(
    cmp.goalA.coveredCount + cmp.goalA.strengthenCount + cmp.goalA.missingCount,
    cmp.goalA.requiredSkills.length
  );
});

test('getSelectableCompareGoals and createCustomComparableGoal work even on a blank student profile', () => {
  const blank = createBlankStudent('stu_blank_compare', 'Riya');
  blank.skills = 'Excel pivot tables, basic SQL, Python';

  const options = getSelectableCompareGoals(blank);
  assert.ok(options.length >= 4, 'Blank student still gets starter goals so Compare is immediately usable');

  const customGoal = createCustomComparableGoal('Junior Software Developer', blank);
  assert.equal(customGoal.title, 'Junior Software Developer');
  assert.equal(customGoal.category, 'custom career goal');
  assert.ok(customGoal.readiness >= 20 && customGoal.readiness <= 85);

  const cmp = buildSideBySideComparison(blank, options[0], customGoal);
  assert.equal(cmp.goalB.item.title, 'Junior Software Developer');
  assert.equal(cmp.goalB.readinessSourceLabel, 'Estimated from skill overlap');
  assert.ok(cmp.goalB.requiredSkills.length >= 3);
});
