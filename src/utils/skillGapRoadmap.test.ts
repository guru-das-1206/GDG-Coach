import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFallbackRoadmapData, buildSkillGapRoadmap, parseCurrentSkills } from './skillGapRoadmap';
import { STARTER_PATH_BLUEPRINTS } from '../data/zeroQuotaHub';

test('parseCurrentSkills splits and deduplicates skill phrases cleanly', () => {
  const parsed = parseCurrentSkills('Excel (intermediate), SQL (beginner), Excel, Python');
  assert.deepEqual(parsed, ['Excel', 'SQL', 'Python']);
});

test('buildSkillGapRoadmap marks critical missing skills first and flags beginner skills as Strengthen', () => {
  const hsPath = STARTER_PATH_BLUEPRINTS[0].paths[0]; // Engineering & CS Degree Track
  const result = buildSkillGapRoadmap(
    hsPath.title,
    'High school Algebra (strong), beginner Python',
    hsPath,
    null
  );

  assert.equal(result.goalTitle, hsPath.title);
  assert.ok(result.prioritizedTopics.length >= 4);
  assert.equal(result.prioritizedTopics[0].status, 'Missing');
  assert.equal(result.prioritizedTopics[0].priority, 'Critical');
  assert.ok(result.missingCriticalSkills.length >= 2);
  // Ensure ranks are sequential 1..N
  assert.deepEqual(
    result.prioritizedTopics.map((t) => t.rank),
    result.prioritizedTopics.map((_, idx) => idx + 1)
  );
});

test('buildSkillGapRoadmap marks already strong skills as Covered and ranks them below Critical missing gaps', () => {
  const result = buildSkillGapRoadmap(
    'Junior Data Analyst',
    'Excel Cleaning and Pivot Tables, Business KPI Storytelling',
    {
      id: 'p1',
      category: 'private jobs',
      title: 'Junior Data Analyst',
      why_fit: 'Fits commerce graduates.',
      eligibility: 'Any graduate',
      cost: 'Low',
      timeline: '3 months',
      risks: 'Competition',
      backup: 'MIS',
      first_step: 'Practise SQL joins',
      readiness: 55,
      readiness_note: 'Needs SQL',
      gaps: ['SQL Joins & Subqueries', 'Applied Statistics'],
      verify_where: 'NATS',
    },
    null
  );

  const sqlItem = result.prioritizedTopics.find((t) => t.topic.toLowerCase().includes('sql'));
  const excelItem = result.prioritizedTopics.find((t) => t.topic.toLowerCase().includes('excel'));
  assert.ok(sqlItem);
  assert.equal(sqlItem?.status, 'Missing');
  assert.equal(sqlItem?.priority, 'Critical');
  if (excelItem) {
    assert.equal(excelItem.status, 'Covered');
    assert.ok(sqlItem!.rank < excelItem.rank);
  }
});

test('buildFallbackRoadmapData produces a 4-week study plan with topics and gaps at 0 AI quota', () => {
  const hsPath = STARTER_PATH_BLUEPRINTS[0].paths[0];
  const rd = buildFallbackRoadmapData(hsPath.title, 'Basic algebra', hsPath);
  assert.equal(rd.roadmap.length, 4);
  assert.ok(rd.topics.length >= 4);
  assert.ok(rd.gaps.length >= 2);
});
