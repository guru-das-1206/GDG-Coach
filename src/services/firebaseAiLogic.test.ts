import test from 'node:test';
import assert from 'node:assert/strict';
import type { EnhancedGenerateContentResponse, ModelParams } from 'firebase/ai';
import {
  classifyFirebaseAiError,
  firebaseAiLogic,
  isFirebaseAiUnavailableError,
  normalizeFlashcardDeckResponse,
  setFirebaseAiModelFactoryForTest,
  type MinimalGenerativeModel,
} from './firebaseAiLogic';

function makeMockResponse(
  text: string,
  groundingUrls: Array<{ title: string; uri: string }> = []
): EnhancedGenerateContentResponse {
  return {
    text: () => text,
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

test('coachReplyStream streams incremental chunks live and extracts Google Search grounding sources', async () => {
  const capturedParams: ModelParams[] = [];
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
            makeMockResponse(chunks.join(''), [
              { title: 'NCERT Physics Syllabus', uri: 'https://ncert.nic.in/textbook.php' },
            ])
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
    assert.equal(capturedParams[0].model, 'gemini-4-hydrogen');
    assert.ok(Array.isArray(capturedParams[0].tools) && capturedParams[0].tools.length === 1);
    assert.equal(emitted.length, 3);
    assert.equal(emitted[0].acc, 'Focus first on ');
    assert.equal(emitted[2].acc, 'Focus first on Newton’s laws and free-body diagrams.');
    assert.equal(res.text, 'Focus first on Newton’s laws and free-body diagrams.');
    assert.equal(res.sources.length, 1);
    assert.equal(res.sources[0].url, 'https://ncert.nic.in/textbook.php');
  } finally {
    setFirebaseAiModelFactoryForTest(null);
  }
});

test('analyzeStudyNotes sends multimodal inlineData and returns normalized flashcards + sanitized recall quiz', async () => {
  let receivedParts: unknown = null;
  let receivedConfig: ModelParams | null = null;

  setFirebaseAiModelFactoryForTest((params) => {
    receivedConfig = params;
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
        return { response: makeMockResponse(JSON.stringify(payload)) };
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
    assert.equal((receivedConfig as ModelParams | null)?.generationConfig?.responseMimeType, 'application/json');
    assert.equal(out.deck.title, 'Thermodynamics First Law Deck');
    assert.equal(out.deck.sourceType, 'photo_pdf');
    assert.equal(out.deck.cards.length, 2);
    assert.equal(out.deck.cards[0].status, 'unseen');
    assert.equal(out.deck.recallQuiz.length, 1);
    assert.equal(out.deck.recallQuiz[0].answer, 'C');
    assert.equal(out.deck.recallQuiz[0].options[2], 'C) Change in internal energy');
  } finally {
    setFirebaseAiModelFactoryForTest(null);
  }
});

test('Firebase AI Logic seamlessly fails over to next model when primary returns 404', async () => {
  const attemptedModels: string[] = [];

  setFirebaseAiModelFactoryForTest((params) => {
    attemptedModels.push(params.model);
    return {
      async generateContent() {
        if (params.model === 'gemini-3.1-flash-lite') {
          throw new Error('404 NOT_FOUND: model not available in this project');
        }
        return { response: makeMockResponse('Recovered via fallback model') };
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

test('detects Firebase AI Logic API-not-enabled errors with clear Firebase Console guidance', () => {
  const rawErr = new Error(
    'FirebaseError: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/metal-map-5g33w: SERVICE_DISABLED (ai/api-not-enabled)'
  );
  assert.equal(isFirebaseAiUnavailableError(rawErr), true);
  const classified = classifyFirebaseAiError(rawErr);
  assert.equal(classified.isFirebaseNotEnabled, true);
  assert.match(classified.guidance, /Firebase Console/i);
  assert.match(classified.guidance, /AI Logic/i);

  const fallbackDeck = normalizeFlashcardDeckResponse({}, 'Biology', 'pasted_notes');
  assert.equal(fallbackDeck.subject, 'Biology');
  assert.deepEqual(fallbackDeck.cards, []);
});
