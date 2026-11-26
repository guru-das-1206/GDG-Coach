import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

test('firestore.rules uses rules_version 2 and default-deny safety net first', () => {
  assert.match(rulesText, /^rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.length >= 4);
  for (const colPath of paths) {
    const clean = colPath.replace(/^\//, '');
    assert.ok(rulesText.includes(`match /${clean}`), `Missing match block for ${colPath}`);
  }
});

test('Dirty Dozen guards: email_verified, isValidId, hasOnly, terminal state lock, and immutable timestamps', () => {
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes("existing().status == 'open'"));
  assert.ok(rulesText.includes("incoming().diff(existing()).affectedKeys().hasOnly(['reply', 'status', 'updatedAt'])"));
  assert.ok(rulesText.includes('allow list, create, update, delete: if false;'));
});

test('Pillar 8: list queries enforce resource.data ownership and contain no get()/exists() calls', () => {
  const listLines = rulesText.split('\n').filter((line) => line.includes('allow list:'));
  assert.ok(listLines.length >= 4);
  for (const line of listLines) {
    assert.ok(!line.includes('get('), `List rule must not call get(): ${line}`);
    assert.ok(!line.includes('exists('), `List rule must not call exists(): ${line}`);
    assert.ok(!line.includes('isAdmin()'), `List rule must use pure token check instead of isAdmin(): ${line}`);
  }
});

test('Firestore Rules v2 numeric safety: uses int || float instead of invalid "is number"', () => {
  assert.ok(!/\bis\s+number\b/.test(rulesText), 'firestore.rules must never use invalid "is number" type check');
  assert.ok(rulesText.includes('val is int || val is float'), 'isNum helper must check int || float');
});

test('Peer Study Rooms split collection enforces PII isolation and public opt-in scoping', () => {
  assert.ok(rulesText.includes('match /peerStudyRooms/{userId}'));
  assert.ok(rulesText.includes('isValidPeerStudyRoom(incoming(), userId)'));
  assert.ok(rulesText.includes('resource.data.isPublic == true'));
  assert.ok(rulesText.includes("data.goalSlug.matches('^[a-z0-9-]+$')"));
});

test('studentProfiles schema stays compact (<= 15 top-level keys) to remain well below Firestore 1,000-expression limit', () => {
  const match = rulesText.match(/function studentProfileAllowedKeys\(\)\s*\{\s*return\s*\[([\s\S]*?)\];/);
  assert.ok(match, 'studentProfileAllowedKeys() must be defined');
  const keys = Array.from(match[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
  assert.ok(keys.length >= 8 && keys.length <= 15, `Expected 8..15 keys, got ${keys.length}`);
  assert.ok(keys.includes('workspace'), 'Compact profile must store rich state inside workspace map');
  assert.ok(keys.includes('unlocked_badges'), 'Compact profile must allow unlocked_badges');
});

