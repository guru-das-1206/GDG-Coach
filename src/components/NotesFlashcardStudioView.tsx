import React, { useEffect, useMemo, useState } from 'react';
import type { AppMode, FlashcardDeck, FlashcardItem, HybridInferencePreference, StudentData } from '../types';
import { api, ApiError, fileToPayload } from '../services/api';
import {
  detectOnDeviceModelStatus,
  getHybridPreference,
  ON_DEVICE_TEXT_CHAR_LIMIT,
  setHybridPreference,
  subscribeHybridPreference,
  type OnDeviceAvailability,
} from '../utils/hybridPreference';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileImage,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
} from 'lucide-react';

const STARTER_FLASHCARD_DECKS: FlashcardDeck[] = [
  {
    id: 'starter_physics_motion',
    title: 'Physics: Laws of Motion & Work-Energy',
    subject: 'High School Physics',
    summary:
      'Focuses on free-body force decomposition, Newton’s second law in non-inertial/pulley setups, and when mechanical energy conservation replaces messy kinematics.',
    examTraps: [
      'Forgetting normal force changes on inclined planes (N = mg cos θ, not mg).',
      'Applying v² = u² + 2as when acceleration is non-uniform instead of work-energy theorem.',
      'Confusing static friction upper bound (μs N) with actual friction force required for equilibrium.',
    ],
    cards: [
      {
        id: 'sp_1',
        front: 'When is static friction equal to μs · N?',
        back: 'Only at the threshold of impending motion. Below that threshold, static friction self-adjusts to match the applied force parallel to the surface.',
        hint: 'Think of a box sitting still when you push it gently.',
        tag: 'Friction',
        status: 'unseen',
      },
      {
        id: 'sp_2',
        front: 'State the Work-Energy Theorem in one equation and when it is valid.',
        back: 'W_net = ΔK = ½mv² − ½mu². It is valid for ALL forces (conservative and non-conservative) in an inertial frame.',
        hint: 'Includes friction and air resistance.',
        tag: 'Work & Energy',
        status: 'unseen',
      },
      {
        id: 'sp_3',
        front: 'On a smooth incline of angle θ, what is the acceleration of a sliding block?',
        back: 'a = g sin θ down the plane, independent of the block’s mass.',
        hint: 'Resolve mg parallel to the slope.',
        tag: 'Inclined Plane',
        status: 'unseen',
      },
      {
        id: 'sp_4',
        front: 'What is impulse and how does it relate to a Force–Time graph?',
        back: 'Impulse J = ∫ F dt = Δp (change in linear momentum). Geometrically, it equals the signed area under the Force–Time curve.',
        hint: 'Area under F–t curve.',
        tag: 'Momentum',
        status: 'unseen',
      },
      {
        id: 'sp_5',
        front: 'When is total mechanical energy (K + U) conserved?',
        back: 'When the net work done by all non-conservative forces (such as friction or external pushes) is zero.',
        hint: 'Gravity and ideal springs are conservative.',
        tag: 'Conservation',
        status: 'unseen',
      },
      {
        id: 'sp_6',
        front: 'How do you find instantaneous power delivered by a force F acting on a body moving at velocity v?',
        back: 'P = F · v = Fv cos θ, where θ is the angle between the force vector and velocity vector.',
        hint: 'Dot product of force and velocity.',
        tag: 'Power',
        status: 'unseen',
      },
    ],
    recallQuiz: [
      {
        question: 'A 5 kg block rests on a horizontal floor with μs = 0.4 (g = 10 m/s²). A horizontal force of 12 N is applied. What is the friction force acting on the block?',
        options: ['A) 20 N', 'B) 12 N', 'C) 8 N', 'D) 0 N'],
        answer: 'B',
        explanation: 'Maximum static friction is μs·N = 0.4 × 50 = 20 N. Because 12 N < 20 N, the block stays at rest and static friction matches the applied 12 N.',
      },
      {
        question: 'The area under a Force vs. Time graph represents which physical quantity?',
        options: ['A) Work done', 'B) Change in kinetic energy', 'C) Change in linear momentum', 'D) Instantaneous power'],
        answer: 'C',
        explanation: 'Area under F(t) equals ∫ F dt = Impulse = Δp (change in momentum).',
      },
      {
        question: 'Which statement about the Work-Energy Theorem (W_net = ΔK) is true?',
        options: [
          'A) Valid only when friction is absent',
          'B) Valid only for constant forces',
          'C) Valid for both conservative and non-conservative forces',
          'D) Valid only on horizontal surfaces',
        ],
        answer: 'C',
        explanation: 'W_net sums work done by every force acting on the body—including friction and variable forces.',
      },
    ],
    createdAt: 'Starter deck',
    sourceType: 'starter_deck',
  },
  {
    id: 'starter_sql_analytics',
    title: 'SQL: Joins, Window Functions & Indexing',
    subject: 'Data Analytics & CS',
    summary:
      'Covers the highest-frequency interview SQL patterns: avoiding row multiplication in joins, WHERE vs HAVING evaluation order, and ROW_NUMBER vs RANK vs DENSE_RANK.',
    examTraps: [
      'Filtering a RIGHT table column inside WHERE turns a LEFT JOIN into an INNER JOIN.',
      'Using RANK() instead of DENSE_RANK() when asked for the "2nd highest distinct salary".',
      'Forgetting that COUNT(*) counts NULL rows while COUNT(col) ignores NULL values.',
    ],
    cards: [
      {
        id: 'sql_1',
        front: 'What happens if you put a filter on the right table inside WHERE after a LEFT JOIN?',
        back: 'Rows where the right table is NULL get filtered out, effectively turning the LEFT JOIN into an INNER JOIN. Move the condition into the ON clause to keep unmatched left rows.',
        hint: 'Think about NULL rows from unmatched joins.',
        tag: 'Joins',
        status: 'unseen',
      },
      {
        id: 'sql_2',
        front: 'Compare ROW_NUMBER(), RANK(), and DENSE_RANK() for tied values [100, 100, 90].',
        back: 'ROW_NUMBER → 1, 2, 3 | RANK → 1, 1, 3 (skips 2) | DENSE_RANK → 1, 1, 2 (no gap).',
        hint: 'DENSE = no gaps.',
        tag: 'Window Functions',
        status: 'unseen',
      },
      {
        id: 'sql_3',
        front: 'What is the logical execution order of SELECT, FROM, WHERE, GROUP BY, HAVING, and ORDER BY?',
        back: 'FROM / JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT.',
        hint: 'WHERE filters rows before grouping; HAVING filters groups after.',
        tag: 'Query Order',
        status: 'unseen',
      },
      {
        id: 'sql_4',
        front: 'Difference between COUNT(*) and COUNT(email)?',
        back: 'COUNT(*) counts every row including rows where email is NULL; COUNT(email) counts only non-NULL email values.',
        hint: 'NULL handling.',
        tag: 'Aggregations',
        status: 'unseen',
      },
      {
        id: 'sql_5',
        front: 'Why can wrapping an indexed column in a function like YEAR(created_at) = 2026 slow down a query?',
        back: 'It makes the predicate non-sargable, preventing the database from using a standard B-tree index range scan. Use created_at >= "2026-01-01" AND created_at < "2027-01-01" instead.',
        hint: 'Sargable range predicates.',
        tag: 'Indexing',
        status: 'unseen',
      },
    ],
    recallQuiz: [
      {
        question: 'Which ranking function assigns ranks 1, 1, 2 to scores 95, 95, 88?',
        options: ['A) ROW_NUMBER()', 'B) RANK()', 'C) DENSE_RANK()', 'D) NTILE(3)'],
        answer: 'C',
        explanation: 'DENSE_RANK() assigns identical ranks to ties without leaving gaps in subsequent rank numbers.',
      },
      {
        question: 'In SQL logical execution order, which clause is evaluated BEFORE GROUP BY?',
        options: ['A) HAVING', 'B) WHERE', 'C) ORDER BY', 'D) LIMIT'],
        answer: 'B',
        explanation: 'WHERE filters individual rows before GROUP BY aggregates them; HAVING filters aggregated groups afterward.',
      },
      {
        question: 'To keep unmatched customers from a LEFT JOIN with orders while filtering orders to status = "paid", where should status = "paid" go?',
        options: [
          'A) In the WHERE clause',
          'B) In the ON clause of the LEFT JOIN',
          'C) In the HAVING clause',
          'D) In the ORDER BY clause',
        ],
        answer: 'B',
        explanation: 'Putting the filter in the ON clause preserves customers with zero paid orders (with NULL order columns).',
      },
    ],
    createdAt: 'Starter deck',
    sourceType: 'starter_deck',
  },
  {
    id: 'starter_polity_rights',
    title: 'Indian Polity: Fundamental Rights & Writs',
    subject: 'UPSC / SSC / Civics',
    summary:
      'High-yield constitutional provisions covering Articles 12–35, the five writs under Article 32, and which rights remain available to non-citizens.',
    examTraps: [
      'Mixing up rights available ONLY to citizens (Articles 15, 16, 19, 29, 30) with rights available to all persons (14, 20, 21, 21A, 22–28).',
      'Assuming Article 20 and 21 can be suspended during a National Emergency (44th Amendment prevents their suspension).',
      'Confusing Certiorari (quashing an order already passed) with Prohibition (stopping proceedings before order).',
    ],
    cards: [
      {
        id: 'pol_1',
        front: 'Which Fundamental Rights are available ONLY to Indian citizens (not foreigners)?',
        back: 'Articles 15, 16, 19, 29, and 30.',
        hint: 'Mnemonic: 15-16-19-29-30.',
        tag: 'Articles 12–35',
        status: 'unseen',
      },
      {
        id: 'pol_2',
        front: 'Which two Fundamental Rights can NEVER be suspended even during a National Emergency?',
        back: 'Article 20 (protection in respect of conviction for offences) and Article 21 (protection of life and personal liberty), per the 44th Constitutional Amendment Act, 1978.',
        hint: 'Protected by the 44th Amendment.',
        tag: 'Emergency',
        status: 'unseen',
      },
      {
        id: 'pol_3',
        front: 'Distinguish between the writs of Prohibition and Certiorari.',
        back: 'Prohibition is preventive (stops a lower court/tribunal from exceeding jurisdiction during proceedings); Certiorari is both preventive and curative (transfers a case or quashes an order already issued).',
        hint: 'Prohibition stops before; Certiorari quashes after.',
        tag: 'Writs (Art. 32)',
        status: 'unseen',
      },
      {
        id: 'pol_4',
        front: 'Which Constitutional Amendment added Article 21A (Right to Elementary Education)?',
        back: 'The 86th Constitutional Amendment Act, 2002 (free and compulsory education for ages 6–14).',
        hint: 'Year 2002.',
        tag: 'Amendments',
        status: 'unseen',
      },
    ],
    recallQuiz: [
      {
        question: 'Which pair of Fundamental Rights cannot be suspended during a National Emergency?',
        options: ['A) Articles 14 and 19', 'B) Articles 20 and 21', 'C) Articles 19 and 21', 'D) Articles 25 and 32'],
        answer: 'B',
        explanation: 'Under the 44th Amendment (1978), Articles 20 and 21 cannot be suspended even during a National Emergency.',
      },
      {
        question: 'Which of the following Fundamental Rights is available ONLY to Indian citizens?',
        options: ['A) Article 14', 'B) Article 19', 'C) Article 21', 'D) Article 25'],
        answer: 'B',
        explanation: 'Articles 15, 16, 19, 29, and 30 are exclusively reserved for citizens of India.',
      },
      {
        question: 'Which writ is issued by a higher court to quash an order already passed by a lower tribunal without jurisdiction?',
        options: ['A) Mandamus', 'B) Quo Warranto', 'C) Certiorari', 'D) Habeas Corpus'],
        answer: 'C',
        explanation: 'Certiorari is issued to quash orders passed in excess of jurisdiction or error of law.',
      },
    ],
    createdAt: 'Starter deck',
    sourceType: 'starter_deck',
  },
];

interface NotesFlashcardStudioViewProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

export function NotesFlashcardStudioView({
  student,
  onUpdateStudent,
  onNavigate,
  onNotify,
}: NotesFlashcardStudioViewProps) {
  const savedDecks = student.flashcard_decks || [];
  const allDecks = useMemo(() => [...savedDecks, ...STARTER_FLASHCARD_DECKS], [savedDecks]);

  const [selectedDeckId, setSelectedDeckId] = useState<string>(allDecks[0]?.id || STARTER_FLASHCARD_DECKS[0].id);
  const [studioTab, setStudioTab] = useState<'cards' | 'quiz' | 'summary'>('cards');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [reviewOnly, setReviewOnly] = useState(false);
  const [cardOrder, setCardOrder] = useState<string[] | null>(null);

  // Starter deck local status overrides so starter decks are interactive without mutating constants
  const [starterCardStatus, setStarterCardStatus] = useState<Record<string, FlashcardItem['status']>>({});

  // Notes generator form state
  const [subjectInput, setSubjectInput] = useState(student.role || '');
  const [notesText, setNotesText] = useState('');
  const [selectedFile, setSelectedFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [hybridMode, setHybridMode] = useState<HybridInferencePreference>(() => getHybridPreference());
  const [onDeviceStatus, setOnDeviceStatus] = useState<OnDeviceAvailability>('unavailable');

  useEffect(() => {
    const unsub = subscribeHybridPreference(setHybridMode);
    void detectOnDeviceModelStatus().then(setOnDeviceStatus);
    return unsub;
  }, []);

  const isLongDocument = notesText.trim().length > ON_DEVICE_TEXT_CHAR_LIMIT;
  const routesToCloud = Boolean(selectedFile) || isLongDocument || hybridMode === 'only_in_cloud';

  // Recall quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const activeDeck = useMemo(
    () => allDecks.find((d) => d.id === selectedDeckId) || allDecks[0],
    [allDecks, selectedDeckId]
  );

  const isSavedDeck = useMemo(
    () => savedDecks.some((d) => d.id === activeDeck?.id),
    [savedDecks, activeDeck]
  );

  const resolvedCards = useMemo(() => {
    if (!activeDeck) return [];
    const base = activeDeck.cards.map((c) => ({
      ...c,
      status: isSavedDeck ? c.status : starterCardStatus[c.id] || c.status,
    }));
    const ordered = cardOrder
      ? [...base].sort((a, b) => {
          const ia = cardOrder.indexOf(a.id);
          const ib = cardOrder.indexOf(b.id);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        })
      : base;
    return reviewOnly ? ordered.filter((c) => c.status !== 'mastered') : ordered;
  }, [activeDeck, isSavedDeck, starterCardStatus, cardOrder, reviewOnly]);

  const totalCards = activeDeck?.cards.length || 0;
  const masteredCount = useMemo(() => {
    if (!activeDeck) return 0;
    return activeDeck.cards.filter((c) => (isSavedDeck ? c.status : starterCardStatus[c.id] || c.status) === 'mastered').length;
  }, [activeDeck, isSavedDeck, starterCardStatus]);

  const safeCardIdx = resolvedCards.length > 0 ? Math.min(cardIndex, resolvedCards.length - 1) : 0;
  const currentCard = resolvedCards[safeCardIdx] || null;

  const selectDeck = (deckId: string) => {
    setSelectedDeckId(deckId);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    setReviewOnly(false);
    setCardOrder(null);
    setQuizAnswers({});
    setQuizSubmitted(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setError({ message: 'File must be under 6 MB.', guidance: 'Try a clear photo or compressed PDF page.' });
      return;
    }
    setError(null);
    try {
      const payload = await fileToPayload(file);
      setSelectedFile(payload);
    } catch {
      setError({ message: 'Could not read that file. Try another image or PDF.' });
    }
  };

  const handleGenerateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesText.trim() && !selectedFile) {
      setError({ message: 'Paste your study notes or upload a photo/PDF first.' });
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await api.analyzeStudyNotes({
        uid: student.uid,
        role: student.role || 'Student',
        subject: subjectInput.trim() || student.role || 'Study Notes',
        notesText: notesText.trim() || undefined,
        file: selectedFile ? { base64: selectedFile.base64, mimeType: selectedFile.mimeType } : undefined,
        inferenceMode: hybridMode,
      });

      const newDeck = res.deck;
      if (!newDeck || newDeck.cards.length === 0) {
        setError({
          message: 'No flashcards could be extracted from those notes.',
          guidance: 'Try pasting a bit more detail or uploading a sharper image.',
        });
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      onUpdateStudent((prev) => ({
        ...prev,
        flashcard_decks: [newDeck, ...(prev.flashcard_decks || [])].slice(0, 16),
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      }));
      selectDeck(newDeck.id);
      setStudioTab('cards');
      setNotesText('');
      setSelectedFile(null);
      onNotify(`Created "${newDeck.title}" with ${newDeck.cards.length} flashcards.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? { message: err.message, guidance: err.guidance }
          : { message: 'Could not analyze study notes right now. Please try again.' }
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleMarkCard = (cardId: string, status: 'mastered' | 'review') => {
    if (isSavedDeck && activeDeck) {
      onUpdateStudent((prev) => ({
        ...prev,
        flashcard_decks: (prev.flashcard_decks || []).map((deck) =>
          deck.id !== activeDeck.id
            ? deck
            : {
                ...deck,
                cards: deck.cards.map((c) => (c.id === cardId ? { ...c, status } : c)),
              }
        ),
      }));
    } else {
      setStarterCardStatus((prev) => ({ ...prev, [cardId]: status }));
    }

    setFlipped(false);
    setShowHint(false);
    if (safeCardIdx < resolvedCards.length - 1) {
      setCardIndex(safeCardIdx + 1);
    }
  };

  const handleShuffle = () => {
    if (!activeDeck) return;
    const ids = activeDeck.cards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setCardOrder(ids);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
  };

  const handleDeleteDeck = (deckId: string) => {
    onUpdateStudent((prev) => ({
      ...prev,
      flashcard_decks: (prev.flashcard_decks || []).filter((d) => d.id !== deckId),
    }));
    const remaining = allDecks.filter((d) => d.id !== deckId);
    if (remaining[0]) selectDeck(remaining[0].id);
    onNotify('Removed saved flashcard deck.');
  };

  const handleAddSubjectToStudyPlan = () => {
    if (!activeDeck) return;
    const topicName = activeDeck.subject || activeDeck.title;
    onUpdateStudent((prev) => {
      const exists = prev.topics.some((t) => t.toLowerCase() === topicName.toLowerCase());
      return {
        ...prev,
        topics: exists ? prev.topics : [...prev.topics, topicName].slice(0, 30),
      };
    });
    onNotify(`Added "${topicName}" to your Study Plan topics.`);
  };

  const handleSubmitRecallQuiz = () => {
    if (!activeDeck || activeDeck.recallQuiz.length === 0) return;
    setQuizSubmitted(true);
    let correct = 0;
    activeDeck.recallQuiz.forEach((q, idx) => {
      if (quizAnswers[idx] === q.answer) correct++;
    });
    const pct = Math.round((correct / activeDeck.recallQuiz.length) * 100);
    const today = new Date().toISOString().slice(0, 10);
    onUpdateStudent((prev) => ({
      ...prev,
      quiz_scores: [...prev.quiz_scores, pct].slice(-100),
      activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
    }));
    onNotify(`Notes recall check complete: ${correct}/${activeDeck.recallQuiz.length} (${pct}%).`);
  };

  const masteryPct = totalCards > 0 ? Math.round((masteredCount / totalCards) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Smart Notes &amp; Flashcard Studio
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Turn handwritten class notes, textbook photos, PDFs, or pasted summaries into structured active-recall
              flashcards, exam-trap alerts, and instant recall quizzes — powered by Firebase AI Logic.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
            <div>
              <div className="text-slate-500">Saved decks</div>
              <div className="mt-0.5 text-base font-semibold text-slate-900">{savedDecks.length}</div>
            </div>
            <div className="h-7 w-px bg-slate-200" aria-hidden="true" />
            <div>
              <div className="text-slate-500">Active mastery</div>
              <div className="mt-0.5 text-base font-semibold text-teal-800">{masteryPct}%</div>
            </div>
          </div>
        </div>
      </section>

      {/* Create Deck from Multimodal Notes or Pasted Text */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Generate a Flashcard Deck from Your Notes</h2>
            <p className="mt-1 text-xs text-slate-600">
              Short text notes run on-device first with Chrome Gemini Nano (private &amp; zero-quota); long notes
              (&gt;3,200 chars) and photo/PDF uploads automatically hand off to the cloud via Firebase AI Logic.
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs"
            role="group"
            aria-label="Notes hybrid inference mode"
          >
            {(
              [
                { id: 'prefer_on_device', label: 'Hybrid' },
                { id: 'only_on_device', label: 'On-device' },
                { id: 'only_in_cloud', label: 'Cloud' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHybridPreference(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  hybridMode === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleGenerateDeck} className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="notes-subject-input" className="block text-xs font-medium text-slate-700">
                Subject or chapter title
              </label>
              <input
                id="notes-subject-input"
                type="text"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                placeholder="e.g. Organic Chemistry — Aldehydes, or OS Deadlocks"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="notes-file-upload" className="block text-xs font-medium text-slate-700">
                Photo of handwritten notes or PDF (optional, max 6 MB)
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <label
                  htmlFor="notes-file-upload"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
                >
                  <FileImage className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  {selectedFile ? selectedFile.name : 'Choose photo or PDF'}
                </label>
                <input
                  id="notes-file-upload"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                {selectedFile && (
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="text-xs font-medium text-slate-500 hover:text-rose-700"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="notes-text-input" className="block text-xs font-medium text-slate-700">
              Paste lecture notes, key formulas, or chapter excerpts
            </label>
            <textarea
              id="notes-text-input"
              rows={4}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="Paste formulas, definitions, or class notes here — Madam Shama will extract high-yield flashcards, exam traps, and a 3-question recall check..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              <p className="font-medium">{error.message}</p>
              {error.guidance && <p className="mt-0.5 text-rose-800">{error.guidance}</p>}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              {selectedFile
                ? 'Photo/PDF attached · Routed to Cloud (Firebase AI Logic)'
                : isLongDocument
                  ? `Long notes (${notesText.trim().length.toLocaleString()} chars) · Routed to Cloud (Firebase AI Logic)`
                  : routesToCloud
                    ? 'Cloud mode selected · Firebase AI Logic'
                    : hybridMode === 'only_on_device'
                      ? `Private offline mode · Chrome Gemini Nano (${onDeviceStatus === 'available' ? 'ready' : 'requires Chrome AI'})`
                      : `Hybrid mode (${notesText.trim().length.toLocaleString()} chars) · On-device Gemini Nano first, cloud fallback ready`}
            </span>
            <button
              type="submit"
              disabled={generating || (!notesText.trim() && !selectedFile)}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Extracting flashcards...
                </>
              ) : (
                <>
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Build Flashcard Deck
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Deck Selector & Interactive Active Recall Workspace */}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Deck Library Rail */}
        <aside className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">Your Decks &amp; Starters</h2>
            <span className="text-xs text-slate-500 tabular-nums">{allDecks.length} total</span>
          </div>
          <div className="mt-3 space-y-2">
            {allDecks.map((deck) => {
              const active = deck.id === activeDeck?.id;
              const deckSaved = savedDecks.some((d) => d.id === deck.id);
              return (
                <div
                  key={deck.id}
                  className={`rounded-lg border p-3 transition-colors ${
                    active ? 'border-teal-700 bg-teal-50/50' : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectDeck(deck.id)}
                    className="w-full text-left"
                  >
                    <div className="text-xs font-semibold text-slate-900">{deck.title}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="truncate">{deck.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 tabular-nums">{deck.cards.length} cards</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {deckSaved ? `Saved · ${deck.createdAt}` : 'Zero-quota starter deck'}
                    </div>
                  </button>
                  {deckSaved && (
                    <div className="mt-2 flex justify-end border-t border-slate-100 pt-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteDeck(deck.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Active Deck Stage */}
        {activeDeck && (
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs text-slate-500">
                  {activeDeck.subject} · {activeDeck.cards.length} flashcards · {activeDeck.recallQuiz.length} recall
                  questions
                  {activeDeck.inferenceSource === 'on_device'
                    ? ' · Generated on-device (Gemini Nano)'
                    : activeDeck.inferenceSource === 'in_cloud'
                      ? ' · Generated in cloud (Firebase AI Logic)'
                      : ''}
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{activeDeck.title}</h2>
              </div>
              <button
                type="button"
                onClick={handleAddSubjectToStudyPlan}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Add to Study Plan
              </button>
            </div>

            {/* Segmented Mode Tabs */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={studioTab === 'cards'}
                  onClick={() => setStudioTab('cards')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    studioTab === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Study Flashcards
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={studioTab === 'quiz'}
                  onClick={() => setStudioTab('quiz')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    studioTab === 'quiz' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Recall Quiz ({activeDeck.recallQuiz.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={studioTab === 'summary'}
                  onClick={() => setStudioTab('summary')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    studioTab === 'summary' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Summary &amp; Exam Traps
                </button>
              </div>

              {studioTab === 'cards' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewOnly((v) => !v);
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      reviewOnly
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {reviewOnly ? 'Showing needs review' : 'Filter: needs review'}
                  </button>
                  <button
                    type="button"
                    onClick={handleShuffle}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                    Shuffle
                  </button>
                </div>
              )}
            </div>

            {/* Mastery Progress Bar */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>
                  Mastered {masteredCount} of {totalCards} cards
                </span>
                <span className="font-semibold text-teal-800">{masteryPct}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-700 transition-all duration-300"
                  style={{ width: `${masteryPct}%` }}
                />
              </div>
            </div>

            {/* Tab 1: Interactive Flip Flashcards */}
            {studioTab === 'cards' && (
              <div className="mt-5">
                {!currentCard ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-teal-700" aria-hidden="true" />
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      All cards in this filter are mastered.
                    </p>
                    <button
                      type="button"
                      onClick={() => setReviewOnly(false)}
                      className="mt-3 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                    >
                      Show all cards
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      aria-label={flipped ? 'Show question side of flashcard' : 'Reveal answer side of flashcard'}
                      className="flex min-h-[240px] w-full flex-col justify-between rounded-xl border border-slate-300 bg-slate-50/70 p-6 text-left transition-colors hover:border-teal-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          Card {safeCardIdx + 1} of {resolvedCards.length}
                          {currentCard.tag ? ` · ${currentCard.tag}` : ''}
                        </span>
                        <span className="font-medium text-teal-800">
                          {flipped ? 'Answer' : 'Question · click to flip'}
                        </span>
                      </div>

                      <div className="my-6">
                        <p className="text-base font-medium leading-relaxed text-slate-900 sm:text-lg">
                          {flipped ? currentCard.back : currentCard.front}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          Status:{' '}
                          <strong className="font-medium text-slate-800">
                            {currentCard.status === 'mastered'
                              ? 'Mastered'
                              : currentCard.status === 'review'
                                ? 'Needs review'
                                : 'New'}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1 text-teal-700">
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Flip card
                        </span>
                      </div>
                    </button>

                    {!flipped && currentCard.hint && (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs">
                        <span className="text-slate-600">
                          {showHint ? `Hint: ${currentCard.hint}` : 'Stuck on this recall prompt?'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowHint((h) => !h)}
                          className="font-medium text-teal-700 hover:underline"
                        >
                          {showHint ? 'Hide hint' : 'Reveal hint'}
                        </button>
                      </div>
                    )}

                    {/* Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCardIndex((i) => Math.max(0, i - 1));
                            setFlipped(false);
                            setShowHint(false);
                          }}
                          disabled={safeCardIdx === 0}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Previous
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCardIndex((i) => Math.min(resolvedCards.length - 1, i + 1));
                            setFlipped(false);
                            setShowHint(false);
                          }}
                          disabled={safeCardIdx >= resolvedCards.length - 1}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          Next
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleMarkCard(currentCard.id, 'review')}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
                        >
                          Review again
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMarkCard(currentCard.id, 'mastered')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark mastered
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: 3-Question Active Recall Quiz */}
            {studioTab === 'quiz' && (
              <div className="mt-5 space-y-5">
                {activeDeck.recallQuiz.length === 0 ? (
                  <p className="text-sm text-slate-600">No recall questions in this deck yet.</p>
                ) : (
                  <>
                    {activeDeck.recallQuiz.map((q, qIdx) => {
                      const chosen = quizAnswers[qIdx];
                      const isCorrect = quizSubmitted && chosen === q.answer;
                      return (
                        <div key={qIdx} className="border-b border-slate-200 pb-5 last:border-b-0">
                          <p className="text-sm font-medium text-slate-900">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {q.options.map((opt, oIdx) => {
                              const letter = ['A', 'B', 'C', 'D'][oIdx];
                              const selected = chosen === letter;
                              let cls = 'border-slate-200 bg-white text-slate-800 hover:border-teal-600';
                              if (quizSubmitted) {
                                if (letter === q.answer) cls = 'border-teal-600 bg-teal-50 text-teal-950 font-medium';
                                else if (selected) cls = 'border-rose-300 bg-rose-50 text-rose-900';
                              } else if (selected) {
                                cls = 'border-teal-700 bg-teal-50/70 text-teal-950 font-medium';
                              }
                              return (
                                <button
                                  key={letter}
                                  type="button"
                                  disabled={quizSubmitted}
                                  onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: letter }))}
                                  className={`rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {quizSubmitted && (
                            <p className={`mt-2.5 text-xs ${isCorrect ? 'text-teal-800' : 'text-slate-700'}`}>
                              <strong>{isCorrect ? 'Correct.' : `Correct answer: ${q.answer}.`}</strong> {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {!quizSubmitted ? (
                        <button
                          type="button"
                          onClick={handleSubmitRecallQuiz}
                          disabled={Object.keys(quizAnswers).length < activeDeck.recallQuiz.length}
                          className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          Check Recall Score
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setQuizAnswers({});
                              setQuizSubmitted(false);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            Retake Recall Quiz
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate('quiz')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                          >
                            Continue in Rapid Quiz
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tab 3: Concept Summary & Exam Traps */}
            {studioTab === 'summary' && (
              <div className="mt-5 space-y-5">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <BookOpen className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    Exam-Focused Summary
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{activeDeck.summary}</p>
                </div>

                {activeDeck.examTraps.length > 0 && (
                  <div className="border-t border-slate-200 pt-4">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      Common Exam Traps to Avoid
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-700">
                      {activeDeck.examTraps.map((trap, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="mt-0.5 text-xs font-semibold text-amber-700 tabular-nums">0{i + 1}.</span>
                          <span>{trap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
