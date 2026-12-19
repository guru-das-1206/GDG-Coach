import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankStudent } from '../data/seedData';
import {
  buildStudentDataExport,
  detectSensitivePersonalData,
  isConsentComplete,
} from './privacyCompliance';

test('detectSensitivePersonalData flags Aadhaar, PAN, phone, email, and IFSC patterns', () => {
  assert.ok(detectSensitivePersonalData('My aadhaar is 2345 6789 0123').some((m) => m.kind === 'aadhaar'));
  assert.ok(detectSensitivePersonalData('PAN ABCDE1234F').some((m) => m.kind === 'pan'));
  assert.ok(detectSensitivePersonalData('Call me on 9876543210').some((m) => m.kind === 'phone'));
  assert.ok(detectSensitivePersonalData('Mail test.user@example.com').some((m) => m.kind === 'email'));
  assert.ok(detectSensitivePersonalData('IFSC SBIN0001234').some((m) => m.kind === 'ifsc'));
  assert.equal(detectSensitivePersonalData('Explain Newton second law F = ma with an example').length, 0);
});

test('isConsentComplete enforces age selection and guardian consent for under-18 students', () => {
  assert.equal(
    isConsentComplete({ privacyAccepted: true, termsAccepted: true, ageBracket: null, guardianConfirmed: false }),
    false
  );
  assert.equal(
    isConsentComplete({ privacyAccepted: true, termsAccepted: true, ageBracket: 'minor_under_18', guardianConfirmed: false }),
    false
  );
  assert.equal(
    isConsentComplete({ privacyAccepted: true, termsAccepted: true, ageBracket: 'minor_under_18', guardianConfirmed: true }),
    true
  );
  assert.equal(
    isConsentComplete({ privacyAccepted: true, termsAccepted: true, ageBracket: 'adult_18_plus', guardianConfirmed: false }),
    true
  );
  assert.equal(
    isConsentComplete({ privacyAccepted: false, termsAccepted: true, ageBracket: 'adult_18_plus', guardianConfirmed: false }),
    false
  );
});

test('buildStudentDataExport produces structured portable JSON with profile, progress, and content', () => {
  const s = createBlankStudent('u-export', 'Riya');
  s.role = 'SSC CGL';
  const out = buildStudentDataExport(s);
  assert.equal(out.export_format, 'madam_shama_student_data_v1');
  assert.equal((out.profile as Record<string, unknown>).uid, 'u-export');
  assert.equal((out.profile as Record<string, unknown>).role, 'SSC CGL');
  assert.ok(out.progress);
  assert.ok(out.saved_content);
});
