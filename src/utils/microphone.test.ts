import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyBrowserSpeechError, classifyMicrophoneError } from './microphone';

test('classifyMicrophoneError identifies insecure context before inspecting device error', () => {
  const res = classifyMicrophoneError(new Error('anything'), { isSecureContext: false });
  assert.equal(res.code, 'insecure_context');
  assert.equal(res.canRetry, false);
  assert.match(res.message, /HTTPS/i);
});

test('classifyMicrophoneError distinguishes denied permissions, iframe guidance, missing mic, and busy mic', () => {
  const denied = new Error('Permission denied');
  denied.name = 'NotAllowedError';
  const deniedTop = classifyMicrophoneError(denied, { isSecureContext: true, inIframe: false });
  assert.equal(deniedTop.code, 'permission_denied');
  assert.match(deniedTop.message, /address bar/i);

  const deniedIframe = classifyMicrophoneError(denied, { isSecureContext: true, inIframe: true });
  assert.equal(deniedIframe.code, 'permission_denied');
  assert.match(deniedIframe.message, /embedded frame/i);

  const notFound = new Error('Requested device not found');
  notFound.name = 'NotFoundError';
  assert.equal(classifyMicrophoneError(notFound).code, 'no_device');

  const busy = new Error('Could not start audio source');
  busy.name = 'NotReadableError';
  assert.equal(classifyMicrophoneError(busy).code, 'device_busy');

  const sec = new Error('Permissions policy violation');
  sec.name = 'SecurityError';
  assert.equal(classifyMicrophoneError(sec).code, 'security_policy');
});

test('classifyBrowserSpeechError converts SpeechRecognition error codes to clear messages', () => {
  const denied = classifyBrowserSpeechError('not-allowed');
  assert.equal(denied.isPermissionError, true);
  assert.match(denied.message, /Microphone permission/i);

  const noSpeech = classifyBrowserSpeechError('no-speech');
  assert.equal(noSpeech.isPermissionError, false);
  assert.match(noSpeech.message, /No speech/i);

  const aborted = classifyBrowserSpeechError('aborted');
  assert.equal(aborted.message, '');
});
