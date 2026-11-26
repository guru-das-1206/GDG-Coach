export type MicPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';

export interface MicErrorDiagnosis {
  code:
    | 'insecure_context'
    | 'unsupported'
    | 'permission_denied'
    | 'no_device'
    | 'device_busy'
    | 'security_policy'
    | 'overconstrained'
    | 'aborted'
    | 'unknown';
  message: string;
  canRetry: boolean;
  suggestBrowserStt: boolean;
}

export interface BrowserSpeechErrorDiagnosis {
  message: string;
  isPermissionError: boolean;
}

export const PREFERRED_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

/**
 * Classifies MediaDevices.getUserMedia / MediaRecorder errors into clear,
 * actionable guidance for students across desktop, mobile, and iframe embeds.
 */
export function classifyMicrophoneError(
  err: unknown,
  context: { isSecureContext?: boolean; inIframe?: boolean } = {}
): MicErrorDiagnosis {
  if (context.isSecureContext === false) {
    return {
      code: 'insecure_context',
      message: 'Microphone access requires a secure HTTPS connection (or localhost). You can type your response instead.',
      canRetry: false,
      suggestBrowserStt: false,
    };
  }

  const name = err instanceof Error ? err.name : typeof err === 'object' && err && 'name' in err ? String((err as { name: unknown }).name) : '';
  const rawMsg = err instanceof Error ? err.message : String(err ?? '');

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /permission denied/i.test(rawMsg)) {
    const iframeHint = context.inIframe
      ? ' Allow microphone access in your browser address bar and ensure the embedded frame permits microphone use.'
      : ' Click the lock/mic icon in your browser address bar, allow microphone access, then try again.';
    return {
      code: 'permission_denied',
      message: `Microphone permission is blocked.${iframeHint}`,
      canRetry: true,
      suggestBrowserStt: false,
    };
  }

  if (name === 'SecurityError' || /permissions policy|feature policy|not allowed in this document/i.test(rawMsg)) {
    return {
      code: 'security_policy',
      message: 'Microphone access is blocked by browser or frame security permissions. Open the app in a direct HTTPS tab or type your response.',
      canRetry: false,
      suggestBrowserStt: false,
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /requested device not found/i.test(rawMsg)) {
    return {
      code: 'no_device',
      message: 'No microphone was detected on this device. Connect a mic or type your answer.',
      canRetry: true,
      suggestBrowserStt: false,
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError' || /could not start audio source/i.test(rawMsg)) {
    return {
      code: 'device_busy',
      message: 'Your microphone appears to be in use by another app or tab. Close it and click Retry.',
      canRetry: true,
      suggestBrowserStt: false,
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'overconstrained',
      message: 'Your microphone did not accept the default audio settings. Click Retry to use basic mic capture.',
      canRetry: true,
      suggestBrowserStt: true,
    };
  }

  if (name === 'AbortError') {
    return {
      code: 'aborted',
      message: 'Microphone setup was interrupted. Please click the microphone button to try again.',
      canRetry: true,
      suggestBrowserStt: true,
    };
  }

  return {
    code: 'unknown',
    message: 'Microphone unavailable right now. Check your device microphone settings or type your answer.',
    canRetry: true,
    suggestBrowserStt: true,
  };
}

/**
 * Maps Web Speech API (SpeechRecognition) error codes into student-friendly messages.
 */
export function classifyBrowserSpeechError(errorCode: string): BrowserSpeechErrorDiagnosis {
  switch (String(errorCode || '').toLowerCase()) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        message: 'Microphone permission was blocked for browser speech-to-text. Allow mic access in browser settings and retry.',
        isPermissionError: true,
      };
    case 'audio-capture':
      return {
        message: 'No working microphone was found for speech-to-text. Check your device mic.',
        isPermissionError: false,
      };
    case 'no-speech':
      return {
        message: 'No speech was detected. Hold a moment and speak clearly into your microphone.',
        isPermissionError: false,
      };
    case 'network':
      return {
        message: 'Browser speech recognition needs an active internet connection. Please retry or type your answer.',
        isPermissionError: false,
      };
    case 'aborted':
      return {
        message: '',
        isPermissionError: false,
      };
    default:
      return {
        message: 'Browser speech-to-text could not finish right now. Please try again or type your answer.',
        isPermissionError: false,
      };
  }
}
