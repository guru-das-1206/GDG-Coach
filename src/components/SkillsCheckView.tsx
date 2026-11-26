import React, { useState } from 'react';
import type { AppMode, SkillCheckQuestion, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import { formatRelativeReaction, validateMcq } from '../utils/readiness';
import { OFFLINE_SKILLS_CHECKS, type OfflineSkillsCheckDeck } from '../data/zeroQuotaHub';
import { ReadinessCard } from './ReadinessCard';
import { FormattedText, VoiceMicButton } from './VoiceControls';
import { BookOpenCheck, CheckCircle2, Flag, Loader2, ShieldAlert, Sparkles } from 'lucide-react';

const DIFF_WEIGHTS: Record<string, number> = { easy: 1, medium: 2, hard: 3 };

interface SkillsCheckViewProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

const STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  meets: { label: 'Meets bar (unverified)', tone: 'text-emerald-700' },
  partial: { label: 'Partly meets / vague', tone: 'text-amber-700' },
  gap: { label: 'Missing gap', tone: 'text-rose-700' },
  unknown: { label: 'Cannot judge yet', tone: 'text-slate-500' },
};

export function SkillsCheckView({ student, onUpdateStudent, onNavigate, onNotify }: SkillsCheckViewProps) {
  const [skillsDraft, setSkillsDraft] = useState(student.skills || student.explorer_profile.skills || '');
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingTest, setGeneratingTest] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  const [activeTest, setActiveTest] = useState<{
    questions: SkillCheckQuestion[];
    dropped: number;
    picks: Record<number, string>;
    sourceLabel?: string;
    isOffline?: boolean;
    result?: {
      overall: number;
      rows: Array<{ area: string; verified_percent: number; claim_status: string }>;
      analysis: string;
      reaction: string;
      details: Array<{ q: SkillCheckQuestion; picked: string; ok: boolean }>;
    };
  } | null>(null);

  const handleStartOfflineDeck = (deck: OfflineSkillsCheckDeck) => {
    setError(null);
    setActiveTest({
      questions: deck.questions,
      dropped: 0,
      picks: {},
      sourceLabel: `Offline Diagnostic · ${deck.label} (0 AI quota)`,
      isOffline: true,
    });
    onNotify(`Started zero-quota diagnostic: ${deck.label}.`);
  };

  const handleSaveAndAssess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillsDraft.trim()) {
      setError({ message: 'Please describe your skills and current proficiency level before running an estimate.' });
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.assessSkills({ uid: student.uid, role: student.role, skills: skillsDraft.trim() });
      if (res.assessment && Array.isArray(res.assessment.requirements)) {
        onUpdateStudent((prev) => ({
          ...prev,
          skills: skillsDraft.trim(),
          assessment: { ...res.assessment, date: res.date },
        }));
        onNotify('Updated your claim-based readiness estimate. Verify it with the diagnostic test below.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not analyse skills right now.' });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleStartTest = async () => {
    setGeneratingTest(true);
    setError(null);
    try {
      const areas =
        student.assessment?.requirements.map((r) => r.area) ||
        student.topics ||
        ['Core fundamentals'];
      const res = await api.generateSkillsCheck({
        uid: student.uid,
        role: student.role,
        skills: student.skills || skillsDraft,
        areas,
      });
      const valid = (res.questions || [])
        .map((q) => validateMcq(q))
        .filter((q): q is SkillCheckQuestion => Boolean(q))
        .map((q) => ({
          ...q,
          difficulty: (['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium') as 'easy' | 'medium' | 'hard',
          area: q.area || 'General',
        }));

      if (valid.length < 4) {
        setError({ message: 'Could not generate enough verified questions. Please try again.' });
        return;
      }
      setActiveTest({ questions: valid, dropped: res.dropped || 0, picks: {} });
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not start verification test.' });
    } finally {
      setGeneratingTest(false);
    }
  };

  const handleSubmitTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTest) return;
    setGrading(true);
    setError(null);

    const perArea: Record<string, [number, number]> = {};
    const details: Array<{ q: SkillCheckQuestion; picked: string; ok: boolean }> = [];
    const topicUpdates: Array<{ topic: string; ok: boolean }> = [];

    activeTest.questions.forEach((q, idx) => {
      const picked = activeTest.picks[idx] || '';
      const ok = Boolean(picked) && picked.trim().toUpperCase().slice(0, 1) === q.answer.trim().toUpperCase().slice(0, 1);
      const weight = DIFF_WEIGHTS[q.difficulty] || 2;
      if (!perArea[q.area]) perArea[q.area] = [0, 0];
      perArea[q.area][1] += weight;
      if (ok) perArea[q.area][0] += weight;
      topicUpdates.push({ topic: q.area, ok });
      details.push({ q, picked, ok });
    });

    const areasPct: Record<string, number> = {};
    let totalEarned = 0;
    let totalWeight = 0;
    for (const [area, [earned, weight]] of Object.entries(perArea)) {
      areasPct[area] = weight > 0 ? Math.round((100 * earned) / weight) : 0;
      totalEarned += earned;
      totalWeight += weight;
    }
    const overall = totalWeight > 0 ? Math.round((100 * totalEarned) / totalWeight) : 0;

    const claimsMap = new Map(
      (student.assessment?.requirements || []).map((r) => [r.area.toLowerCase(), r.status])
    );
    const rows = Object.entries(areasPct).map(([area, verified_percent]) => {
      let claim_status = 'unknown';
      for (const [k, st] of claimsMap.entries()) {
        if (k.includes(area.toLowerCase()) || area.toLowerCase().includes(k)) {
          claim_status = st;
          break;
        }
      }
      return { area, verified_percent, claim_status };
    });

    const strongAreas = rows.filter((r) => r.verified_percent >= 70).map((r) => r.area);
    const weakAreas = rows.filter((r) => r.verified_percent < 60).map((r) => r.area);
    let analysis = [
      `**Verdict**: Weighted verified score is **${overall}%** across ${rows.length} skill areas.`,
      `**Strongest areas**: ${strongAreas.length > 0 ? strongAreas.join(', ') : 'Still building baseline across all areas.'}`,
      `**Priority study focus**: ${weakAreas.length > 0 ? weakAreas.join(', ') : 'All tested areas met or exceeded 60% — step up to timed mock papers.'}`,
      '**Next step**: Review the explanations below, then drill your lowest area in Rapid Quiz or Doubt Solver.',
    ].join('\n\n');

    if (!activeTest.isOffline && student.role) {
      try {
        const res = await api.analyzeSkillsCheck({
          uid: student.uid,
          role: student.role,
          context: `Student skills: ${student.skills}`,
          claimedReadiness: student.assessment?.claimed_readiness ?? null,
          overall,
          rows,
        });
        if (res.analysis) analysis = res.analysis;
      } catch {
        // Keep deterministic local breakdown if free-tier AI is cooling down
      }
    }

    const prevOverall = student.skill_checks.length > 0 ? student.skill_checks[student.skill_checks.length - 1].overall : null;
    const reaction = formatRelativeReaction('skills check', overall, prevOverall);
    const today = new Date().toISOString().slice(0, 10);

    onUpdateStudent((prev) => {
      const nextTopicStats = { ...prev.topic_stats };
      for (const upd of topicUpdates) {
        const cur = nextTopicStats[upd.topic] || [0, 0];
        nextTopicStats[upd.topic] = [cur[0] + (upd.ok ? 1 : 0), cur[1] + 1];
      }
      const nextRoadmap = prev.roadmap_data ? { ...prev.roadmap_data, gaps: [...prev.roadmap_data.gaps] } : null;
      if (nextRoadmap) {
        const existing = new Set(nextRoadmap.gaps.map((g) => g.skill.toLowerCase()));
        for (const [area, pct] of Object.entries(areasPct)) {
          if (pct < 40 && !existing.has(area.toLowerCase())) {
            nextRoadmap.gaps.push({
              skill: area,
              why: 'Skills Check diagnostic showed this area is below the target bar.',
              priority: 'High',
            });
          }
        }
      }
      return {
        ...prev,
        topic_stats: nextTopicStats,
        roadmap_data: nextRoadmap,
        skill_checks: [...prev.skill_checks, { date: today, overall, areas: areasPct, analysis }].slice(-10),
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      };
    });

    setActiveTest((prev) => (prev ? { ...prev, result: { overall, rows, analysis, reaction, details } } : null));
    setGrading(false);
    onNotify(`Skills Check complete: ${overall}% verified readiness.`);
  };

  const handleReport = async (q: SkillCheckQuestion) => {
    try {
      await api.reportQuestion({
        uid: student.uid,
        kind: 'skillcheck',
        role: student.role,
        question: q.question,
        options: q.options,
        answer: q.answer,
      });
      onNotify('Reported to mentors for review. Thank you.');
    } catch {
      onNotify('Could not send report right now.');
    }
  };

  return (
    <div className="space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <div className="text-xs text-slate-500">
          {student.role ? `Target goal: ${student.role}` : 'Instant zero-quota diagnostics available immediately'}
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Skills Check &amp; Honest Readiness
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
          Verify what you genuinely know through weighted diagnostic tests (Easy 1x, Medium 2x, Hard 3x). Run any instant
          zero-quota deck below right away or generate a goal-specific AI diagnostic.
        </p>
      </header>

      <ReadinessCard student={student} onNavigate={onNavigate} />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1 text-rose-800">{error.guidance}</p>}
        </div>
      )}

      {/* Instant Zero-Quota Verification Decks (Always Available) */}
      {!activeTest && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-teal-800">Always available · 0 AI quota · Verified scoring</div>
              <h2 className="mt-0.5 text-base font-semibold text-slate-900">
                Instant Diagnostic Decks (High School, Data Analytics &amp; CS)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Each deck mixes Easy (1x), Medium (2x), and Hard (3x) questions across 4 areas and updates your verified readiness and badges immediately with zero Gemini API calls.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3.5 md:grid-cols-3">
            {OFFLINE_SKILLS_CHECKS.map((deck) => (
              <div
                key={deck.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              >
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    {deck.audience} · {deck.questions.length} questions
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{deck.label}</h3>
                  <p className="mt-1.5 text-xs text-slate-600">{deck.areas.join(' · ')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartOfflineDeck(deck)}
                  className="mt-4 inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:border-teal-600 hover:bg-teal-50/40"
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  Start deck (0 AI quota)
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Step 1: Claimed skills vs target requirements */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Claim-based readiness comparison</h2>
            <p className="text-xs text-slate-500">
              Update your skills and honest proficiency level at any time to refresh the gap breakdown.
            </p>
          </div>
          {student.assessment && (
            <span className="font-mono-num text-sm font-semibold text-slate-800">
              Claimed estimate: {student.assessment.claimed_readiness}% · Est. prep: {student.assessment.prep_weeks} weeks
            </span>
          )}
        </div>

        <form onSubmit={handleSaveAndAssess} className="mt-4 space-y-3">
          <label htmlFor="sc-skills-input" className="block text-xs font-medium text-slate-700">
            Your background, skills (with level), and concerns
          </label>
          <textarea
            id="sc-skills-input"
            rows={3}
            value={skillsDraft}
            onChange={(e) => setSkillsDraft(e.target.value)}
            placeholder="Example: B.Com final year. Excel (intermediate: pivot tables, VLOOKUP), SQL (beginner: basic SELECT), Statistics (rusty)."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <VoiceMicButton
              label="Dictate skills"
              onTranscript={(t) => setSkillsDraft((prev) => `${prev} ${t}`.trim())}
            />
            <button
              type="submit"
              disabled={analyzing}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {analyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {analyzing ? 'Analysing claims...' : 'Save & re-estimate readiness'}
            </button>
          </div>
        </form>

        {student.assessment && (
          <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
            <p className="text-sm text-slate-700">{student.assessment.summary}</p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-4">Skill Area</th>
                    <th className="py-2 pr-4">Target Bar</th>
                    <th className="py-2 pr-4">What You Claimed</th>
                    <th className="py-2">Claim Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {student.assessment.requirements.map((req, idx) => {
                    const meta = STATUS_LABELS[req.status] || STATUS_LABELS.unknown;
                    return (
                      <tr key={idx} className="align-top">
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{req.area}</td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">{req.needed}</td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">{req.claimed}</td>
                        <td className="py-2.5 text-xs">
                          <div className={`font-semibold ${meta.tone}`}>{meta.label}</div>
                          <div className="mt-0.5 text-slate-500">{req.note}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Step 2: Weighted 10-question verification test */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">2. Weighted Verification Test (10 Questions)</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
              Untimed diagnostic mixing Easy (1x), Medium (2x), and Hard (3x) questions at the real bar for{' '}
              <strong>{student.role}</strong>. Answer independently so your readiness report stays truthful.
            </p>
          </div>
          {!activeTest && (
            student.role ? (
              <button
                type="button"
                disabled={generatingTest}
                onClick={handleStartTest}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {generatingTest ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                {generatingTest ? 'Preparing & verifying keys...' : 'Start AI verification test'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
              >
                Pick a goal for AI test
              </button>
            )
          )}
        </div>

        {/* Previous check summary when no test is open */}
        {!activeTest && student.skill_checks.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Latest verified diagnostic ({student.skill_checks[student.skill_checks.length - 1].date})</span>
              <span className="font-mono-num font-semibold text-slate-900">
                Overall: {student.skill_checks[student.skill_checks.length - 1].overall}%
              </span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(student.skill_checks[student.skill_checks.length - 1].areas).map(([area, pct]) => (
                <div key={area} className="rounded-lg border border-slate-200 p-3">
                  <div className="text-xs font-medium text-slate-700">{area}</div>
                  <div className="font-mono-num mt-1 text-xl font-semibold text-slate-900">{pct}%</div>
                  <div className={`mt-0.5 text-[11px] font-medium ${pct >= 70 ? 'text-emerald-700' : pct >= 40 ? 'text-amber-700' : 'text-rose-700'}`}>
                    {pct >= 70 ? 'Verified at target bar' : pct >= 40 ? 'Developing' : 'Below target bar'}
                  </div>
                </div>
              ))}
            </div>
            {student.skill_checks[student.skill_checks.length - 1].analysis && (
              <div className="mt-4 rounded-lg bg-slate-50 p-4">
                <FormattedText text={student.skill_checks[student.skill_checks.length - 1].analysis!} />
              </div>
            )}
          </div>
        )}

        {/* Active diagnostic form */}
        {activeTest && !activeTest.result && (
          <form onSubmit={handleSubmitTest} className="mt-6 space-y-6 border-t border-slate-100 pt-6">
            {activeTest.dropped > 0 && (
              <p className="text-xs text-slate-500">
                Quality check: removed {activeTest.dropped} question(s) whose answer key could not be independently confirmed.
              </p>
            )}
            {activeTest.questions.map((q, idx) => (
              <fieldset key={idx} className="space-y-2.5 border-b border-slate-100 pb-5 last:border-b-0">
                <legend className="text-sm font-medium text-slate-900">
                  <span className="font-mono-num mr-2 text-xs text-slate-500">
                    Q{idx + 1} · {q.area} · {q.difficulty}
                  </span>
                  <div className="mt-1">{q.question}</div>
                </legend>
                <div className="space-y-1.5 pl-1">
                  {q.options.map((opt) => (
                    <label
                      key={opt}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <input
                        type="radio"
                        name={`sc-q-${idx}`}
                        value={opt}
                        checked={activeTest.picks[idx] === opt}
                        onChange={() =>
                          setActiveTest((prev) => (prev ? { ...prev, picks: { ...prev.picks, [idx]: opt } } : null))
                        }
                        className="mt-0.5 accent-teal-700"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveTest(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={grading}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {grading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {grading ? 'Scoring & analysing...' : 'Submit verification test'}
              </button>
            </div>
          </form>
        )}

        {/* Active diagnostic results */}
        {activeTest?.result && (
          <div className="mt-6 space-y-6 border-t border-slate-100 pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Verified diagnostic score</div>
                <div className="font-mono-num mt-1 text-3xl font-semibold text-slate-900">
                  {activeTest.result.overall}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="text-xs text-slate-500">Claimed estimate before test</div>
                <div className="font-mono-num mt-1 text-3xl font-semibold text-slate-700">
                  {student.assessment ? `${student.assessment.claimed_readiness}%` : '—'}
                </div>
              </div>
            </div>

            {activeTest.result.reaction && (
              <p className="text-sm font-medium text-teal-800">{activeTest.result.reaction}</p>
            )}

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Verified breakdown by area</h3>
              {activeTest.result.rows.map((r) => (
                <div key={r.area} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
                  <span className="font-medium text-slate-900">{r.area}</span>
                  <span className="text-xs text-slate-600">
                    <strong className="font-mono-num text-slate-900">{r.verified_percent}%</strong> · claim was {r.claim_status}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-slate-50 p-4">
              <FormattedText text={activeTest.result.analysis} />
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Question review</h3>
              {activeTest.result.details.map((d, idx) => (
                <details key={idx} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 font-medium text-slate-900">
                    <span className="flex items-center gap-2">
                      {d.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                      )}
                      {d.q.question}
                    </span>
                  </summary>
                  <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                    <p>Your answer: {d.picked || 'Not answered'}</p>
                    <p>
                      Correct answer: <strong className="text-slate-900">{d.q.answer}</strong>
                    </p>
                    <p>{d.q.explanation}</p>
                    <button
                      type="button"
                      onClick={() => handleReport(d.q)}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      Report unclear or wrong question
                    </button>
                  </div>
                </details>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTest(null)}
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
