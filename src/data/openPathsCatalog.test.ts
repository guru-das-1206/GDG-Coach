import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PATH_CATEGORIES, filterOpenCatalog, OPEN_PATHS_CATALOG } from './openPathsCatalog';

test('OPEN_PATHS_CATALOG provides far more than 7 open pathways covering all 7 categories', () => {
  assert.ok(OPEN_PATHS_CATALOG.length >= 20, `expected >= 20 paths, got ${OPEN_PATHS_CATALOG.length}`);
  const uniqueIds = new Set(OPEN_PATHS_CATALOG.map((p) => p.id));
  assert.equal(uniqueIds.size, OPEN_PATHS_CATALOG.length, 'every catalog path id must be unique');

  const requiredCategories = ALL_PATH_CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.id);
  for (const cat of requiredCategories) {
    assert.ok(
      OPEN_PATHS_CATALOG.some((p) => p.category === cat),
      `missing open catalog paths for category: ${cat}`
    );
  }
});

test('filterOpenCatalog filters cleanly by stage, category, and search query', () => {
  const hs = filterOpenCatalog({ stage: 'high_school' });
  assert.ok(hs.length >= 10);
  assert.ok(hs.every((p) => p.stages.includes('high_school')));

  const gov = filterOpenCatalog({ category: 'government exams and jobs' });
  assert.ok(gov.length >= 5);
  assert.ok(gov.every((p) => p.category === 'government exams and jobs'));

  const sql = filterOpenCatalog({ query: 'sql' });
  assert.ok(sql.length >= 2);
});
