import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanTranscriptOutput,
  formatRecordingTime,
  normalizeAudioMimeType,
  parseMarketInsightsMarkdown,
} from './marketInsights';

test('parseMarketInsightsMarkdown splits grounded Markdown into trends, growth, and timelines sections', () => {
  const sample = `
### Industry Trends
Analytics teams increasingly pair SQL with lightweight BI and AI-assisted data prep.
- **SQL & Python remain baseline:** Most junior postings still screen SQL joins first.
- **Self-serve BI tools:** Power BI and Looker Studio appear frequently in entry descriptions.

### Entry-Level Job Growth
Official outlooks report steady demand for data-literate operations and analyst roles.
- Check national labour portals for current hiring cycle figures.
- Apprenticeships and MIS roles remain accessible entry points.

### Average Preparation Timelines
Preparation length depends on starting spreadsheet and SQL comfort.
- **Complete beginner:** Approximately 4–6 months part-time.
- **With spreadsheet/commerce base:** Approximately 8–12 weeks focused practice.
`;

  const sections = parseMarketInsightsMarkdown(sample);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].key, 'trends');
  assert.equal(sections[0].bullets.length, 2);
  assert.match(sections[0].summary, /Analytics teams/);

  assert.equal(sections[1].key, 'growth');
  assert.equal(sections[1].bullets.length, 2);

  assert.equal(sections[2].key, 'timelines');
  assert.equal(sections[2].bullets.length, 2);
  assert.match(sections[2].bullets[0], /4–6 months/);
});

test('parseMarketInsightsMarkdown gracefully handles unheaded fallback prose', () => {
  const sections = parseMarketInsightsMarkdown('Entry-level roles require verified SQL and portfolio projects.');
  assert.equal(sections.length, 1);
  assert.equal(sections[0].key, 'trends');
  assert.match(sections[0].summary, /verified SQL/);
});

test('normalizeAudioMimeType strips codec params and rejects unsupported types', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeType('AUDIO/MP4; codecs=mp4a.40.2'), 'audio/mp4');
  assert.equal(normalizeAudioMimeType('audio/x-wav'), 'audio/wav');
  assert.equal(normalizeAudioMimeType('audio/mpeg'), 'audio/mp3');
  assert.equal(normalizeAudioMimeType('application/pdf'), null);
  assert.equal(normalizeAudioMimeType('text/plain'), null);
  assert.equal(normalizeAudioMimeType(''), null);
});

test('formatRecordingTime formats seconds cleanly as M:SS', () => {
  assert.equal(formatRecordingTime(0), '0:00');
  assert.equal(formatRecordingTime(7), '0:07');
  assert.equal(formatRecordingTime(65), '1:05');
  assert.equal(formatRecordingTime(-4), '0:00');
});

test('cleanTranscriptOutput strips outer quotes and converts silence markers to empty string', () => {
  assert.equal(cleanTranscriptOutput('"Hello, I want to prepare for GATE CSE."'), 'Hello, I want to prepare for GATE CSE.');
  assert.equal(cleanTranscriptOutput('[silence]'), '');
  assert.equal(cleanTranscriptOutput('(No speech detected.)'), '');
  assert.equal(cleanTranscriptOutput('00:00'), '');
  assert.equal(cleanTranscriptOutput('[00:00 - 00:01]'), '');
  assert.equal(cleanTranscriptOutput('  SQL joins connect two tables.  '), 'SQL joins connect two tables.');
});

