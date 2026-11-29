import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InferenceMode,
  InferenceSource,
  type EnhancedGenerateContentResponse,
  type HybridParams,
  type ModelParams,
} from 'firebase/ai';
import {
  buildHybridModelParams,
  classifyFirebaseAiError,
  firebaseAiLogic,
  isFirebaseAiUnavailableError,
  normalizeFlashcardDeckResponse,
  resolveHybridInferenceMode,
  setFirebaseAiModelFactoryForTest,
  type MinimalGenerativeModel,
} from './firebaseAiLogic';

function makeMockResponse(
  text: string,
  groundingUrls: Array<{ title: string; uri: string }> = [],
  inferenceSource: InferenceSource = InferenceSource.IN_CLOUD
): EnhancedGenerateContentResponse {
  return {
    text: () => text,
    inferenceSource,
    candidates: [
      {
        index: 0,
        content: { role: 'model', parts: [{ text }] },
        groundingMetadata:
          groundingUrls.length > 0
            ? {
                groundingChunks: groundingUrls.map((u) => ({ web: u })),
              }
            : undefined,
      },
    ],
  } as unknown as EnhancedGenerateContentResponse;
}

test('resolveHybridInferenceMode prefers on-device for short text and hands long docs, media, or Search to cloud', () => {
  assert.equal(
    resolveHybridInferenceMode({ prompt: 'Summarize Newton second law.' }, 'prefer_on_device'),
    InferenceMode.PREFER_ON_DEVICE
  );
  assert.equal(
    resolveHybridInferenceMode({ prompt: 'Short private note.' }, 'only_on_device'),
    InferenceMode.ONLY_ON_DEVICE
  );
  assert.equal(
    resolveHybridInferenceMode({ prompt: 'a'.repeat(3500) }, 'prefer_on_device'),
    InferenceMode.ONLY_IN_CLOUD
  );
  assert.equal(
    resolveHybridInferenceMode({ prompt: 'Check exam dates', useSearch: true }, 'prefer_on_device'),
    InferenceMode.ONLY_IN_CLOUD
  );
  assert.equal(
    resolveHybridInferenceMode(
      { prompt: 'Read photo notes', media: { base64: 'YWJj', mimeType: 'image/png' } },
      'prefer_on_device'
    ),
    InferenceMode.ONLY_IN_CLOUD
  );
});

test('coachReplyStream uses official HybridParams, streams chunks live, and reports on-device vs cloud provenance', async () => {
  const capturedParams: Array<ModelParams | HybridParams> = [];
  const emitted: Array<{ acc: string; delta: string }> = [];

  setFirebaseAiModelFactoryForTest((params) => {
    capturedParams.push(params);
    const mock: MinimalGenerativeModel = {
      async generateContent() {
        return { response: makeMockResponse('unused') };
      },
      async generateContentStream() {
        const chunks = ['Focus first on ', 'Newton’s laws ', 'and free-body diagrams.'];
        async function* gen() {
          for (const c of chunks) {
            yield { text: () => c };
          }
        }
        return {
          stream: gen(),
          response: Promise.resolve(
            makeMockResponse(
              chunks.join(''),
              [{ title: 'NCERT Physics Syllabus', uri: 'https://ncert.nic.in/textbook.php' }],
              InferenceSource.IN_CLOUD
            )
          ),
        };
      },
    };
    return mock;
  });

  try {
    const res = await firebaseAiLogic.coachReplyStream(
      {
        uid: 'u1',
        message: 'How do I master Mechanics?',
        history: [],
        context: 'Class 11 Physics',
        useSearch: true,
        replyLanguage: 'English',
      },
      (acc, delta) => emitted.push({ acc, delta })
    );

    assert.equal(capturedParams.length, 1);
    const hybrid = capturedParams[0] as HybridParams;
    assert.equal(hybrid.mode, InferenceMode.ONLY_IN_CLOUD);
    assert.equal(hybrid.inCloudParams?.model, 'gemini-4-hydrogen');
    assert.ok(Array.isArray(hybrid.inCloudParams?.tools) && hybrid.inCloudParams.tools.length === 1);
    assert.equal(emitted.length, 3);
    assert.equal(res.text, 'Focus first on Newton’s laws and free-body diagrams.');
    assert.equal(res.inferenceSource, 'in_cloud');
    assert.equal(res.sources.length, 1);
    assert.equal(res.sources[0].url, 'https://ncert.nic.in/textbook.php');
  } finally {
    setFirebaseAiModelFactoryForTest(null);
  }
});

test('short text coachReply uses PREFER_ON_DEVICE HybridParams and reports on_device provenance when Gemini Nano serves it', async () => {
  let captured: HybridParams | null = null;

  setFirebaseAiModelFactoryForTest((params) => {
    captured = params as HybridParams;
    return {
      async generateContent() {
        return { response: makeMockResponse('On-device instant explanation!', [], InferenceSource.ON_DEVICE) };
      },
      async generateContentStream() {
        throw new Error('not used');
      },
    };
  });

  try {
    const res = await firebaseAiLogic.coachReply({
      uid: 'u1',
      message: 'Give me a 1-line hint on Bayes theorem.',
      history: [],
      context: 'Probability',
      useSearch: false,
      replyLanguage: 'English',
      inferenceMode: 'prefer_on_device',
    });

    assert.equal((captured as HybridParams | null)?.mode, InferenceMode.PREFER_ON_DEVICE);
    assert.ok((captured as HybridParams | null)?.onDeviceParams?.createOptions?.initialPrompts?.length);
    assert.equal(res.inferenceSource, 'on_device');
    assert.equal(res.model, 'gemini-nano (on-device)');
    assert.equal(res.text, 'On-device instant explanation!');
  } finally {
    setFirebaseAiModelFactoryForTest(null);
  }
});

test('analyzeStudyNotes sends multimodal inlineData to cloud via HybridParams and returns normalized flashcards + recall quiz', async () => {
  let receivedParts: unknown = null;
  let receivedConfig: HybridParams | null = null;

  setFirebaseAiModelFactoryForTest((params) => {
    receivedConfig = params as HybridParams;
    return {
      async generateContent(parts) {
        receivedParts = parts;
        const payload = {
          title: 'Thermodynamics First Law Deck',
          subject: 'Physics',
          summary: 'Energy conservation in thermodynamic systems relating heat, work, and internal energy.',
          examTraps: ['Mixing sign convention of work done BY vs ON the gas.'],
          cards: [
            {
              front: 'Write the First Law of Thermodynamics.',
              back: 'ΔQ = ΔU + W (physics convention where W is work done by the gas).',
              hint: 'Heat in = internal energy change + work out.',
              tag: 'First Law',
            },
            {
              front: 'What is ΔU in an isothermal process for an ideal gas?',
              back: 'Zero, because internal energy of an ideal gas depends only on temperature.',
              tag: 'Processes',
            },
          ],
          recallQuiz: [
            {
              question: 'For an ideal gas undergoing an isothermal expansion, which quantity is zero?',
              options: ['Heat absorbed', 'Work done', 'Change in internal energy', 'Entropy change'],
              answer: 'C',
              explanation: 'Internal energy depends only on temperature for an ideal gas.',
            },
          ],
        };
        return { response: makeMockResponse(JSON.stringify(payload), [], InferenceSource.IN_CLOUD) };
      },
      async generateContentStream() {
        throw new Error('not used');
      },
    };
  });

  try {
    const out = await firebaseAiLogic.analyzeStudyNotes({
      uid: 'u1',
      role: 'JEE Physics',
      subject: 'Thermodynamics',
      notesText: 'dQ = dU + dW',
      file: { base64: 'ZmFrZS1pbWFnZQ==', mimeType: 'image/png' },
    });

    assert.ok(Array.isArray(receivedParts));
    assert.equal((receivedParts as Array<{ inlineData?: { mimeType: string } }>)[0].inlineData?.mimeType, 'image/png');
    assert.equal((receivedConfig as HybridParams | null)?.mode, InferenceMode.ONLY_IN_CLOUD);
    assert.equal(
      (receivedConfig as HybridParams | null)?.inCloudParams?.generationConfig?.responseMimeType,
      'application/json'
    );
    assert.equal(out.deck.title, 'Thermodynamics First Law Deck');
    assert.equal(out.deck.sourceType, 'photo_pdf');
    assert.equal(out.deck.inferenceSource, 'in_cloud');
    assert.equal(out.deck.cards.length, 2);
    assert.equal(out.deck.recallQuiz[0].answer, 'C');
    assert.equal(out.deck.recallQuiz[0].options[2], 'C) Change in internal energy');
  } finally {
    setFirebaseAiModelFactoryForTest(null);
  }
});

test('Firebase AI Logic seamlessly fails over to next cloud model when primary returns 404', async () => {
  const attemptedModels: string[] = [];

  setFirebaseAiModelFactoryForTest((params) => {
    const cloudModel = 'mode' in params ? params.inCloudParams?.model || '' : params.model;
    attemptedModels.push(cloudModel);
    return {
      async generateContent() {
        if (cloudModel === 'gemini-3.1-flash-lite') {
          throw new Error('404 NOT_FOUND: model not available in this project');
        }
        return { response: makeMockResponse('Recovered via fallback model', [], InferenceSource.IN_CLOUD) };
      },
      async generateContentStream() {
        throw new Error('not used');
      },
    };
  });

  try {
    const res = await firebaseAiLogic.coachReply({
      uid: 'u1',
      message: 'Quick tip for SQL joins',
      history: [],
      context: 'Data Analyst',
      useSearch: false,
      replyLanguage: 'English',
    });

    assert.deepEqual(attemptedModels, ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']);
    assert.equal(res.model, 'gemini-4-hydrogen');
    assert.equal(res.text, 'Recovered via fallback model');
  } finally {
    setFirebaseAiModelFactoryForTest(null);
  }
});

test('buildHybridModelParams omits onDeviceParams for ONLY_IN_CLOUD and detects Firebase AI Logic not-enabled errors', () => {
  const cloudOnly = buildHybridModelParams('gemini-4-hydrogen', {
    prompt: 'Check official syllabus',
    useSearch: true,
  });
  assert.equal(cloudOnly.mode, InferenceMode.ONLY_IN_CLOUD);
  assert.equal(cloudOnly.onDeviceParams, undefined);

  const rawErr = new Error(
    'FirebaseError: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/metal-map-5g33w: SERVICE_DISABLED (ai/api-not-enabled)'
  );
  assert.equal(isFirebaseAiUnavailableError(rawErr), true);
  const classified = classifyFirebaseAiError(rawErr);
  assert.equal(classified.isFirebaseNotEnabled, true);
  assert.match(classified.guidance, /Firebase Console/i);

  const fallbackDeck = normalizeFlashcardDeckResponse({}, 'Biology', 'pasted_notes');
  assert.equal(fallbackDeck.subject, 'Biology');
  assert.deepEqual(fallbackDeck.cards, []);
});
