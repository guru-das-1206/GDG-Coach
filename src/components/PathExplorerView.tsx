import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AppMode, ExploredPath, ExplorerProfileInput, PathAuditEntry, PathCategory, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import {
  createCounsellorRequestInFirestore,
  createPathAuditInFirestore,
  subscribeMyPathAudits,
} from '../services/firestoreService';
import { sanitizeExternalUrl } from '../utils/readiness';
import { STARTER_PATH_BLUEPRINTS, type StarterPathBlueprint } from '../data/zeroQuotaHub';
import {
  ALL_PATH_CATEGORIES,
  filterOpenCatalog,
  OPEN_PATHS_CATALOG,
  type PathStageFilter,
} from '../data/openPathsCatalog';
import { scorePathFitForStudent } from '../utils/readinessDivision';
import { HonestDiagnosticPanel } from './HonestDiagnosticPanel';
import { PathExplorerSummary } from './PathExplorerSummary';
import { PathRoadmapGraphic } from './PathRoadmapGraphic';
import { GoalComparisonView } from './GoalComparisonView';
import { MarketInsightsPanel } from './MarketInsightsPanel';
import { SkillGapRoadmapPanel } from './SkillGapRoadmapPanel';
import { FormattedText, VoiceMicButton } from './VoiceControls';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  Map as MapIcon,
  MessageSquareHeart,
  Search,
  SearchCheck,
  Target,
  TrendingUp,
} from 'lucide-react';

const CATEGORIES = ALL_PATH_CATEGORIES;

const STAGE_FILTERS: Array<{ id: PathStageFilter; label: string }> = [
  { id: 'all', label: 'All stages' },
  { id: 'high_school', label: 'High School' },
  { id: 'college', label: 'College' },
  { id: 'graduate_switcher', label: 'Graduate / Switcher' },
];

interface PathExplorerViewProps {
  student: StudentData;
  isFirebaseSignedIn?: boolean;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onSelectGoal: (title: string, options?: { stayInExplorer?: boolean; pathHint?: ExploredPath | null }) => Promise<void>;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

export function PathExplorerView({
  student,
  isFirebaseSignedIn = false,
  onUpdateStudent,
  onSelectGoal,
  onNavigate,
  onNotify,
}: PathExplorerViewProps) {
  const paths = student.explorer?.paths || [];
  const [form, setForm] = useState<ExplorerProfileInput>(student.explorer_profile);
  const [subView, setSubView] = useState<'explore' | 'compare' | 'insights'>('explore');
  const [showIntake, setShowIntake] = useState<boolean>(paths.length === 0);
  const [activeCategory, setActiveCategory] = useState<'all' | PathCategory>('all');
  const [catalogStage, setCatalogStage] = useState<PathStageFilter>('all');
  const [catalogCategory, setCatalogCategory] = useState<'all' | PathCategory>('all');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [goalSwitchingId, setGoalSwitchingId] = useState<string | null>(null);
  const [counsellorModalPath, setCounsellorModalPath] = useState<ExploredPath | null>(null);
  const [counsellorMessage, setCounsellorMessage] = useState('');
  const [sendingCounsellor, setSendingCounsellor] = useState(false);
  const [formError, setFormError] = useState('');
  const [aiError, setAiError] = useState<{ message: string; guidance?: string } | null>(null);
  const [counsellorAudits, setCounsellorAudits] = useState<PathAuditEntry[]>([]);
  const [justSelectedGoal, setJustSelectedGoal] = useState(false);

  const roadmapRef = useRef<HTMLDivElement | null>(null);
  const skillGapRef = useRef<HTMLDivElement | null>(null);

  const selectedPathId =
    student.selected_path_id && paths.some((p) => p.id === student.selected_path_id)
      ? student.selected_path_id
      : paths[0]?.id || null;
  const selectedPath = paths.find((p) => p.id === selectedPathId) || null;
  const activeGoalPath =
    paths.find((p) => p.title.toLowerCase() === (student.role || '').toLowerCase()) || null;
  const comparedIds = Array.isArray(student.compared_path_ids) ? student.compared_path_ids : [];

  useEffect(() => {
    setForm(student.explorer_profile);
  }, [student.uid]);

  useEffect(() => {
    if (isFirebaseSignedIn) {
      return subscribeMyPathAudits(student.uid, (items) => {
        setCounsellorAudits(items);
      });
    }
    api
      .getPathAuditsForStudent(student.uid)
      .then((res) => setCounsellorAudits(res.audits || []))
      .catch(() => {});
  }, [student.uid, isFirebaseSignedIn]);

  const handleSelectPath = (id: string, scrollToGraphic = false) => {
    onUpdateStudent((prev) => ({ ...prev, selected_path_id: id }));
    setSubView('explore');
    if (scrollToGraphic) {
      window.setTimeout(() => {
        roadmapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleToggleCompare = (id: string) => {
    let shouldOfferCompare = false;
    onUpdateStudent((prev) => {
      const current = Array.isArray(prev.compared_path_ids) ? prev.compared_path_ids : [];
      if (current.includes(id)) {
        return { ...prev, compared_path_ids: current.filter((x) => x !== id) };
      }
      const next = current.length >= 2 ? [current[current.length - 1], id] : [...current, id];
      if (next.length === 2) shouldOfferCompare = true;
      return { ...prev, compared_path_ids: next };
    });
    if (shouldOfferCompare) {
      onNotify('2 goals selected for side-by-side comparison. Open the Compare tab to inspect them.');
    }
  };

  const handleSetComparedPair = (idA: string, idB: string) => {
    onUpdateStudent((prev) => ({
      ...prev,
      compared_path_ids: [idA, idB].filter(Boolean),
    }));
  };

  const handleExplore = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setAiError(null);

    if (!form.qualification.trim()) {
      setFormError('Please enter your current qualification and field of study.');
      return;
    }
    if (!form.interests.trim() && !form.skills.trim()) {
      setFormError('Please share at least your interests/strengths or your current skills.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.explorePaths({
        uid: student.uid,
        studentName: student.displayName,
        profile: form,
      });
      if (!res.paths || res.paths.length === 0) {
        setAiError({ message: 'No paths were returned. Please add a bit more detail and try again.' });
      } else {
        onUpdateStudent((prev) => ({
          ...prev,
          explorer_profile: form,
          skills: prev.skills || form.skills,
          explorer: { paths: res.paths, date: res.date },
          selected_path_id: res.paths[0]?.id,
          compared_path_ids: res.paths.slice(0, 3).map((p) => p.id),
        }));
        if (isFirebaseSignedIn) {
          createPathAuditInFirestore({
            uid: student.uid,
            studentName: student.displayName,
            qualification: form.qualification,
            location: form.location,
            paths: res.paths.map((p) => ({ title: p.title, category: p.category, readiness: p.readiness })),
          }).catch(() => {});
        }
        setActiveCategory('all');
        setShowIntake(false);
        setSubView('explore');
        onNotify(`Explored ${res.paths.length} tailored paths across multiple categories.`);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setAiError({ message: err.message, guidance: err.guidance });
      } else {
        setAiError({ message: 'Could not explore paths right now. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFactCheck = async (pathItem: ExploredPath) => {
    setVerifyingId(pathItem.id);
    setAiError(null);
    try {
      const res = await api.verifyPath({
        uid: student.uid,
        title: pathItem.title,
        location: form.location || student.explorer_profile.location,
      });
      onUpdateStudent((prev) => {
        if (!prev.explorer) return prev;
        return {
          ...prev,
          explorer: {
            ...prev.explorer,
            paths: prev.explorer.paths.map((p) =>
              p.id === pathItem.id
                ? { ...p, checked: { text: res.text, sources: res.sources, date: res.date } }
                : p
            ),
          },
        };
      });
      onNotify(`Fact-checked "${pathItem.title}" using Google Search.`);
    } catch (err) {
      if (err instanceof ApiError) {
        setAiError({ message: err.message, guidance: err.guidance });
      } else {
        setAiError({ message: 'Could not run Google Search check right now.' });
      }
    } finally {
      setVerifyingId(null);
    }
  };

  const handleLoadStarterBlueprint = (bp: StarterPathBlueprint) => {
    const nextProfile: ExplorerProfileInput = {
      qualification: bp.qualification,
      interests: bp.interests,
      skills: bp.skills,
      location: bp.location,
      budget: bp.budget,
      timeAvailable: bp.timeAvailable,
      constraints: bp.constraints,
    };
    const today = new Date().toISOString().slice(0, 10);
    setForm(nextProfile);
    setAiError(null);
    setFormError('');
    setActiveCategory('all');
    setShowIntake(false);
    setSubView('explore');
    onUpdateStudent((prev) => ({
      ...prev,
      explorer_profile: nextProfile,
      skills: prev.skills || bp.skills,
      explorer: { paths: bp.paths, date: today },
      selected_path_id: bp.paths[0]?.id,
      compared_path_ids: bp.paths.slice(0, 3).map((p) => p.id),
    }));
    onNotify(`Loaded ${bp.paths.length} instant ${bp.label} routes (0 AI quota used).`);
  };

  const handleMakeGoal = async (pathItem: ExploredPath) => {
    setGoalSwitchingId(pathItem.id);
    try {
      await onSelectGoal(pathItem.title, { stayInExplorer: true, pathHint: pathItem });
      setSubView('explore');
      setJustSelectedGoal(true);
      window.setTimeout(() => {
        skillGapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    } finally {
      setGoalSwitchingId(null);
    }
  };

  const handleSelectGoalFromChild = async (title: string) => {
    const matched = paths.find((p) => p.title.toLowerCase() === title.toLowerCase()) || null;
    await onSelectGoal(title, { stayInExplorer: true, pathHint: matched });
    setSubView('explore');
    setJustSelectedGoal(true);
    window.setTimeout(() => {
      skillGapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 90);
  };

  const handleSendCounsellor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!counsellorModalPath) return;
    setSendingCounsellor(true);
    try {
      const summary =
        counsellorMessage.trim() ||
        `Please advise me on "${counsellorModalPath.title}" given my qualification (${form.qualification || 'unspecified'}) and location (${form.location || 'unspecified'}).`;
      await api.sendHelpRequest({
        uid: student.uid,
        studentName: student.displayName,
        category: 'counsellor',
        pathTitle: counsellorModalPath.title,
        message: summary,
      });
      if (isFirebaseSignedIn) {
        await createCounsellorRequestInFirestore({
          uid: student.uid,
          studentName: student.displayName,
          category: 'counsellor',
          pathTitle: counsellorModalPath.title,
          message: summary,
        });
      }
      onNotify(`Counsellor request sent for "${counsellorModalPath.title}". Check replies in Account & Preferences.`);
      setCounsellorModalPath(null);
      setCounsellorMessage('');
    } catch {
      setAiError({ message: 'Could not send your counsellor request. Please try again.' });
    } finally {
      setSendingCounsellor(false);
    }
  };

  const filteredPaths =
    activeCategory === 'all' ? paths : paths.filter((p) => p.category === activeCategory);

  const filteredCatalog = useMemo(() => {
    const raw = filterOpenCatalog({
      category: catalogCategory,
      stage: catalogStage,
      query: catalogQuery,
    });
    return raw
      .map((path) => ({ path, fitScore: scorePathFitForStudent(path, student) }))
      .sort((a, b) => b.fitScore - a.fitScore);
  }, [catalogCategory, catalogStage, catalogQuery, student]);

  const handleAdoptCatalogPath = (p: ExploredPath, scrollToRoadmap = true) => {
    const alreadyExists = paths.find((x) => x.title.toLowerCase() === p.title.toLowerCase());
    if (alreadyExists) {
      handleSelectPath(alreadyExists.id, scrollToRoadmap);
      return;
    }
    onUpdateStudent((prev) => {
      const existing = prev.explorer?.paths || [];
      return {
        ...prev,
        explorer: {
          paths: [p, ...existing],
          date: prev.explorer?.date || new Date().toISOString().slice(0, 10),
        },
        selected_path_id: p.id,
      };
    });
    setSubView('explore');
    onNotify(`Added "${p.title}" to your mapped routes.`);
    if (scrollToRoadmap) {
      window.setTimeout(() => {
        roadmapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-view switcher */}
      <header className="border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Path Explorer</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Track your readiness trends, inspect a visual 4-phase roadmap for any selected path, compare goals side by
              side, and verify official requirements via Google Search.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Path Explorer view mode"
            className="flex max-w-full flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'explore'}
              onClick={() => setSubView('explore')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                subView === 'explore' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Explore &amp; Visual Roadmap
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'compare'}
              onClick={() => setSubView('compare')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                subView === 'compare' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Compare
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'insights'}
              onClick={() => setSubView('insights')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                subView === 'insights' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Market Insights
            </button>
          </div>
        </div>
      </header>

      {/* Error banner if any */}
      {aiError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="font-medium">{aiError.message}</div>
          {aiError.guidance && <div className="mt-1 text-xs text-rose-700">{aiError.guidance}</div>}
        </div>
      )}

      {/* SUBVIEW 3: GOOGLE SEARCH MARKET INSIGHTS */}
      {subView === 'insights' && (
        <MarketInsightsPanel
          student={student}
          onUpdateStudent={onUpdateStudent}
          onNavigate={onNavigate}
          onNotify={onNotify}
        />
      )}

      {/* SUBVIEW 2: SIDE-BY-SIDE 2-GOAL COMPARISON WORKBENCH */}
      {subView === 'compare' && (
        <GoalComparisonView
          student={student}
          comparedIds={comparedIds}
          onToggleCompare={handleToggleCompare}
          onSetComparedPair={handleSetComparedPair}
          onSelectGoal={handleSelectGoalFromChild}
          onSelectPathRoadmap={(id) => handleSelectPath(id, true)}
        />
      )}

      {/* SUBVIEW 1: DIVISION & DIAGNOSTIC + STARTER BLUEPRINTS + SKILL-GAP + SUMMARY + ROADMAP + ALL OPEN PATHS */}
      {subView === 'explore' && (
        <>
          {/* 3-Division Selector + Honest Strengths/Gaps/Ready-to-Go & Easier Path Check */}
          <HonestDiagnosticPanel
            student={student}
            defaultExpanded
            onChangeDivision={(div) =>
              onUpdateStudent((prev) => ({ ...prev, readiness_division: div }))
            }
            onNavigate={onNavigate}
            onSelectEasierPath={(path) => handleAdoptCatalogPath(path, true)}
          />

          {/* Zero-Quota Instant Starter Blueprints for High School, College, and Career/Exam Learners */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Instant Starter Path Blueprints (0 AI quota)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Browse realistic routes immediately by stage — including High School (Grades 9–12) — before spending any free-tier AI call.
                </p>
              </div>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {STARTER_PATH_BLUEPRINTS.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => handleLoadStarterBlueprint(bp)}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{bp.label}</span>
                      <span className="font-mono-num text-[11px] font-medium text-teal-700">
                        {bp.paths.length} routes
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{bp.subtitle}</p>
                  </div>
                  <span className="mt-2.5 text-xs font-medium text-teal-700">Load routes instantly →</span>
                </button>
              ))}
            </div>
          </section>

          {/* Auto-suggested Skill-Gap Roadmap whenever an active goal is selected */}
          {student.role && (
            <div ref={skillGapRef} className="scroll-mt-20">
              <SkillGapRoadmapPanel
                student={student}
                matchedPath={activeGoalPath}
                justSelectedGoal={justSelectedGoal}
                onNavigate={onNavigate}
              />
            </div>
          )}

          {/* Integrated Readiness Score Trends & Route Landscape Summary */}
          <PathExplorerSummary
            student={student}
            paths={paths}
            selectedPathId={selectedPathId}
            comparedIds={comparedIds}
            onSelectPath={(id) => handleSelectPath(id, true)}
            onOpenCompare={() => setSubView('compare')}
            onNavigate={onNavigate}
          />

          {/* Interactive Visual Roadmap Graphic for the Selected Path */}
          {selectedPath && (
            <div ref={roadmapRef} className="scroll-mt-20">
              <PathRoadmapGraphic
                path={selectedPath}
                student={student}
                isPinnedForCompare={comparedIds.includes(selectedPath.id)}
                verifying={verifyingId === selectedPath.id}
                switchingGoal={goalSwitchingId === selectedPath.id}
                onToggleCompare={handleToggleCompare}
                onVerifyPath={handleFactCheck}
                onSelectGoal={handleSelectGoalFromChild}
                onAskCounsellor={(p) => {
                  setCounsellorModalPath(p);
                  setCounsellorMessage('');
                }}
                onNavigate={onNavigate}
              />
            </div>
          )}

          {/* Collapsible Intake Questionnaire */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setShowIntake((v) => !v)}
              aria-expanded={showIntake}
              className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {paths.length > 0 ? 'Update your background & explore fresh paths' : '1. Tell Madam Shama your situation'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Qualification, interests, skills, location, budget, time, and family/health constraints.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-teal-700">
                {showIntake ? 'Hide form' : 'Edit profile'}
                {showIntake ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </span>
            </button>

            {showIntake && (
              <form onSubmit={handleExplore} className="border-t border-slate-100 p-6">
                <div className="mb-4 flex justify-end">
                  <VoiceMicButton
                    label="Dictate interests"
                    onTranscript={(t) => setForm((f) => ({ ...f, interests: `${f.interests} ${t}`.trim() }))}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="pe-qual" className="block text-xs font-medium text-slate-700">
                      Qualification and field *
                    </label>
                    <input
                      id="pe-qual"
                      type="text"
                      value={form.qualification}
                      onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))}
                      placeholder="e.g., B.Com final year, 12th Science, Diploma in Electrical"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="pe-loc" className="block text-xs font-medium text-slate-700">
                      Country and state / city
                    </label>
                    <input
                      id="pe-loc"
                      type="text"
                      value={form.location}
                      onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                      placeholder="e.g., Pune, Maharashtra, India"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="pe-int" className="block text-xs font-medium text-slate-700">
                      Interests and strengths *
                    </label>
                    <textarea
                      id="pe-int"
                      rows={2}
                      value={form.interests}
                      onChange={(e) => setForm((f) => ({ ...f, interests: e.target.value }))}
                      placeholder="What kind of work do you enjoy or feel naturally good at?"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="pe-skills" className="block text-xs font-medium text-slate-700">
                      Current skills &amp; honest level
                    </label>
                    <textarea
                      id="pe-skills"
                      rows={2}
                      value={form.skills}
                      onChange={(e) => setForm((f) => ({ ...f, skills: e.target.value }))}
                      placeholder="e.g., Excel pivot tables, basic SQL, fluent Hindi & English"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="pe-budget" className="block text-xs font-medium text-slate-700">
                      Budget for exams, courses, or tuition
                    </label>
                    <select
                      id="pe-budget"
                      value={form.budget}
                      onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="None">None (free resources &amp; scholarships only)</option>
                      <option value="Low">Low (modest course or book budget)</option>
                      <option value="Moderate">Moderate (diploma / test prep / public university)</option>
                      <option value="Flexible">Flexible (including private degree or study abroad)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pe-time" className="block text-xs font-medium text-slate-700">
                      Time you can dedicate
                    </label>
                    <select
                      id="pe-time"
                      value={form.timeAvailable}
                      onChange={(e) => setForm((f) => ({ ...f, timeAvailable: e.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Part-time alongside study or work">Part-time alongside study or work</option>
                      <option value="Full-time for 3-6 months">Full-time for 3–6 months</option>
                      <option value="Full-time for 1-2 years">Full-time for 1–2 years</option>
                      <option value="Need income within 1-2 months">Need income within 1–2 months</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="pe-constraints" className="block text-xs font-medium text-slate-700">
                      Family, health, or location constraints (optional)
                    </label>
                    <input
                      id="pe-constraints"
                      type="text"
                      value={form.constraints}
                      onChange={(e) => setForm((f) => ({ ...f, constraints: e.target.value }))}
                      placeholder="e.g., Cannot relocate right now, caregiving duties in mornings, prefer remote work"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="mt-3 text-xs font-medium text-rose-700">
                    {formError}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">
                    Honest limits: suggestions are starting points to verify officially—never guaranteed jobs or unverified salary claims.
                  </p>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}
                    {loading ? 'Mapping paths…' : 'Explore all my paths'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Counsellor Audit Notes if a human counsellor reviewed these paths */}
          {counsellorAudits.some((a) => a.reviewed && a.counsellorNote) && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm text-teal-950">
              <div className="font-semibold">Career Counsellor Review Note</div>
              {counsellorAudits
                .filter((a) => a.reviewed && a.counsellorNote)
                .slice(0, 2)
                .map((a) => (
                  <p key={a.id} className="mt-1 text-slate-700">
                    {a.counsellorNote} <span className="text-xs text-slate-500">({a.time.slice(0, 10)})</span>
                  </p>
                ))}
            </div>
          )}

          {/* Explored Path Cards */}
          {paths.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    All Mapped Routes ({paths.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Generated {student.explorer?.date}. Click <strong>Visual roadmap</strong> on any card to update the interactive graphic above, or pin up to 4 paths to compare side by side.
                  </p>
                </div>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Filter paths by category">
                {CATEGORIES.map((cat) => {
                  const count = cat.id === 'all' ? paths.length : paths.filter((p) => p.category === cat.id).length;
                  if (cat.id !== 'all' && count === 0) return null;
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {filteredPaths.map((p) => {
                  const isCurrentGoal = student.role.toLowerCase() === p.title.toLowerCase();
                  const isSelectedRoadmap = p.id === selectedPathId;
                  const isPinned = comparedIds.includes(p.id);
                  return (
                    <article
                      key={p.id}
                      className={`flex flex-col justify-between rounded-xl border bg-white p-5 transition-colors ${
                        isSelectedRoadmap ? 'border-teal-700 ring-1 ring-teal-700/20' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="capitalize">{p.category}</span>
                          <span className="font-mono-num font-medium text-slate-700">
                            Est. readiness {p.readiness}%
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-lg font-semibold text-slate-900">{p.title}</h3>

                        {/* Readiness bar */}
                        <div className="mt-2.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                p.readiness >= 65 ? 'bg-teal-600' : p.readiness >= 40 ? 'bg-amber-500' : 'bg-slate-400'
                              }`}
                              style={{ width: `${Math.max(5, Math.min(100, p.readiness))}%` }}
                            />
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{p.readiness_note}</p>
                        </div>

                        <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
                          <div>
                            <dt className="text-xs font-semibold text-slate-800">Why it fits you</dt>
                            <dd className="mt-0.5 text-slate-600">{p.why_fit}</dd>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-3">
                            <div>
                              <dt className="text-xs font-semibold text-slate-800">Eligibility</dt>
                              <dd className="mt-0.5 text-xs text-slate-600">{p.eligibility}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-semibold text-slate-800">Rough cost</dt>
                              <dd className="mt-0.5 text-xs text-slate-600">{p.cost}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-semibold text-slate-800">Rough timeline</dt>
                              <dd className="mt-0.5 text-xs text-slate-600">{p.timeline}</dd>
                            </div>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <dt className="text-xs font-semibold text-amber-800">Risks to watch</dt>
                              <dd className="mt-0.5 text-xs text-slate-600">{p.risks}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-semibold text-slate-800">Backup option</dt>
                              <dd className="mt-0.5 text-xs text-slate-600">{p.backup}</dd>
                            </div>
                          </div>
                          {p.gaps.length > 0 && (
                            <div>
                              <dt className="text-xs font-semibold text-slate-800">Skills to close</dt>
                              <dd className="mt-0.5 text-xs text-slate-600">{p.gaps.join(' · ')}</dd>
                            </div>
                          )}
                          <div>
                            <dt className="text-xs font-semibold text-teal-800">First step this month</dt>
                            <dd className="mt-0.5 text-xs text-slate-700">{p.first_step}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium text-slate-500">Verify officially at</dt>
                            <dd className="mt-0.5 text-xs text-slate-600">{p.verify_where}</dd>
                          </div>
                        </dl>

                        {p.checked && (
                          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                            <div className="mb-1.5 flex items-center justify-between text-slate-500">
                              <span className="font-semibold text-slate-800">Google Search fact-check</span>
                              <span>Checked {p.checked.date}</span>
                            </div>
                            <FormattedText text={p.checked.text} className="text-xs" />
                            {p.checked.sources.length > 0 ? (
                              <ul className="mt-2.5 space-y-1 border-t border-slate-200 pt-2">
                                {p.checked.sources.map((src, sIdx) => {
                                  const safe = sanitizeExternalUrl(src.url);
                                  if (!safe) return null;
                                  return (
                                    <li key={sIdx}>
                                      <a
                                        href={safe}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-teal-700 hover:underline"
                                      >
                                        {src.title}
                                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      </a>
                                    </li>
                                  );
                                })}
                              </ul>
                            ) : (
                              <p className="mt-2 text-slate-500">No direct source links returned — please check the official site.</p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          onClick={() => handleSelectPath(p.id, true)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            isSelectedRoadmap
                              ? 'border-teal-700 bg-teal-50 text-teal-800'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <MapIcon className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                          {isSelectedRoadmap ? 'Viewing roadmap' : 'Visual roadmap'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleCompare(p.id)}
                          aria-pressed={isPinned}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            isPinned
                              ? 'border-teal-700 bg-teal-50 text-teal-800'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                          {isPinned ? 'In compare' : 'Compare'}
                        </button>

                        <button
                          type="button"
                          disabled={verifyingId === p.id}
                          onClick={() => handleFactCheck(p)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
                        >
                          {verifyingId === p.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <SearchCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                          )}
                          {p.checked ? 'Re-check' : 'Verify facts'}
                        </button>

                        <button
                          type="button"
                          disabled={goalSwitchingId === p.id || isCurrentGoal}
                          onClick={() => handleMakeGoal(p)}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                            isCurrentGoal
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60'
                          }`}
                        >
                          {goalSwitchingId === p.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : isCurrentGoal ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Target className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {isCurrentGoal ? 'Active goal' : 'Make goal'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCounsellorModalPath(p);
                            setCounsellorMessage('');
                          }}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          <MessageSquareHeart className="h-3.5 w-3.5" aria-hidden="true" />
                          Ask counsellor
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* ALL OPEN & AVAILABLE PATHWAYS CATALOG (26+ routes, zero AI quota, never capped at 7) */}
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  All Open Pathways Library ({OPEN_PATHS_CATALOG.length} routes)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Every realistic door open across all 7 categories — government exams, private jobs, higher studies,
                  apprenticeships, freelancing, study abroad, and transferable roles — ranked honestly by your current fit.
                </p>
              </div>
              <span className="font-mono-num text-xs text-slate-500">
                Showing {filteredCatalog.length} of {OPEN_PATHS_CATALOG.length}
              </span>
            </div>

            {/* Search + Stage Filter */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Search exams, roles, skills, or scholarships..."
                  aria-label="Search all open pathways"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div role="tablist" aria-label="Filter open pathways by stage" className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {STAGE_FILTERS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={catalogStage === st.id}
                    onClick={() => setCatalogStage(st.id)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      catalogStage === st.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter across all 7 categories */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3" role="tablist" aria-label="Filter open pathways by category">
              {CATEGORIES.map((cat) => {
                const count =
                  cat.id === 'all'
                    ? OPEN_PATHS_CATALOG.length
                    : OPEN_PATHS_CATALOG.filter((p) => p.category === cat.id).length;
                const active = catalogCategory === cat.id;
                return (
                  <button
                    key={`cat-lib-${cat.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCatalogCategory(cat.id)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>

            {filteredCatalog.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No pathways matched your search. Clear filters to see all {OPEN_PATHS_CATALOG.length} open options.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredCatalog.map(({ path: cp, fitScore }) => {
                  const isCurrentGoal = student.role.toLowerCase() === cp.title.toLowerCase();
                  const fitTone =
                    fitScore >= 68
                      ? 'text-emerald-800'
                      : fitScore >= 50
                        ? 'text-teal-800'
                        : 'text-amber-800';
                  const barTone =
                    fitScore >= 68
                      ? 'bg-emerald-600'
                      : fitScore >= 50
                        ? 'bg-teal-600'
                        : 'bg-amber-500';
                  return (
                    <article
                      key={cp.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4 transition-colors hover:border-teal-600/60 hover:bg-white"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate capitalize">{cp.category}</span>
                          <span className={`font-mono-num shrink-0 font-semibold ${fitTone}`}>
                            {fitScore}% fit
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-semibold leading-snug text-slate-900">{cp.title}</h3>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                          <div className={`h-full rounded-full ${barTone}`} style={{ width: `${fitScore}%` }} />
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">{cp.why_fit}</p>
                        <div className="mt-2.5 space-y-1 text-[11px] text-slate-600">
                          <div>
                            <strong className="text-slate-800">Timeline:</strong> {cp.timeline}
                          </div>
                          <div>
                            <strong className="text-slate-800">Cost:</strong> {cp.cost}
                          </div>
                          <div>
                            <strong className="text-slate-800">Backup:</strong> {cp.backup}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-3">
                        <button
                          type="button"
                          onClick={() => handleAdoptCatalogPath(cp, true)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:border-teal-600 hover:text-teal-800"
                        >
                          <MapIcon className="h-3 w-3 text-teal-700" aria-hidden="true" />
                          Roadmap
                        </button>
                        <button
                          type="button"
                          disabled={goalSwitchingId === cp.id || isCurrentGoal}
                          onClick={() => void handleMakeGoal(cp)}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11px] font-medium ${
                            isCurrentGoal
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60'
                          }`}
                        >
                          {isCurrentGoal ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Target className="h-3 w-3" aria-hidden="true" />
                          )}
                          {isCurrentGoal ? 'Active goal' : 'Make goal'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCounsellorModalPath(cp);
                            setCounsellorMessage('');
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <MessageSquareHeart className="h-3 w-3" aria-hidden="true" />
                          Ask
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Honest limits footer */}
      <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        <p>
          <strong>Honest limits:</strong> Madam Shama suggests options and uses Google Search to find official pages where
          available. She cannot guarantee admission or job offers and does not invent salary or placement numbers—always
          confirm deadlines, fees, and eligibility on official portals or with a career counsellor.
        </p>
      </div>

      {/* Talk to a Counsellor Modal */}
      {counsellorModalPath && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="counsellor-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="counsellor-modal-title" className="text-lg font-semibold text-slate-900">
              Talk to a career counsellor
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Topic: <strong>{counsellorModalPath.title}</strong>. Your message is sent directly to the Mentor Dashboard
              for human review.
            </p>
            <form onSubmit={handleSendCounsellor} className="mt-4 space-y-4">
              <div>
                <label htmlFor="counsellor-msg" className="block text-xs font-medium text-slate-700">
                  Your question or situation
                </label>
                <textarea
                  id="counsellor-msg"
                  rows={4}
                  value={counsellorMessage}
                  onChange={(e) => setCounsellorMessage(e.target.value)}
                  placeholder="Share any doubts about eligibility, budget, family constraints, or whether this path fits you..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCounsellorModalPath(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingCounsellor}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {sendingCounsellor && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send to counsellor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
