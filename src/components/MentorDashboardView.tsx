import React, { useEffect, useState } from 'react';
import type { HelpRequest, PathAuditEntry, ReportedQuestion } from '../types';
import { api, ApiError } from '../services/api';
import { CheckCircle2, Loader2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';

interface MentorDashboardViewProps {
  mentorToken: string | null;
  onSetMentorToken: (token: string | null) => void;
  onNotify: (msg: string) => void;
}

export function MentorDashboardView({ mentorToken, onSetMentorToken, onNotify }: MentorDashboardViewProps) {
  const [authStatus, setAuthStatus] = useState<{ configuredViaEnv: boolean; claimed: boolean } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [loading, setLoading] = useState(false);
  const [dashboard, setDashboard] = useState<{
    students: Array<{
      uid: string;
      studentName: string;
      goal: string;
      level: string;
      daysAway: number | null;
      mockCount: number;
      mockAvg: number | null;
      quizAvg: number | null;
      needsAttention: boolean;
    }>;
    helpRequests: HelpRequest[];
    reports: ReportedQuestion[];
    pathAudits: PathAuditEntry[];
  } | null>(null);

  const [replies, setReplies] = useState<Record<string, string>>({});
  const [auditNotes, setAuditNotes] = useState<Record<string, string>>({});
  const [aiHealth, setAiHealth] = useState<Array<{ model: string; status: string; detail: string }> | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  useEffect(() => {
    api
      .mentorStatus()
      .then(setAuthStatus)
      .catch(() => setAuthStatus({ configuredViaEnv: false, claimed: false }));
  }, []);

  const loadDashboard = async (token: string) => {
    setLoading(true);
    try {
      const data = await api.mentorDashboard(token);
      setDashboard(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onSetMentorToken(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mentorToken) loadDashboard(mentorToken);
  }, [mentorToken]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcode.trim().length < 6) {
      setAuthError('Enter a passcode of at least 6 characters.');
      return;
    }
    setSubmittingAuth(true);
    try {
      const res =
        authStatus && !authStatus.claimed && !authStatus.configuredViaEnv
          ? await api.mentorClaim(passcode.trim())
          : await api.mentorLogin(passcode.trim());
      onSetMentorToken(res.token);
      setPasscode('');
      setAuthStatus({ configuredViaEnv: Boolean(authStatus?.configuredViaEnv), claimed: true });
      onNotify('Signed in to the Mentor & Counsellor Dashboard.');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Sign-in failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleReplyHelp = async (id: string) => {
    if (!mentorToken || !replies[id]?.trim()) return;
    await api.mentorReplyHelp(mentorToken, id, replies[id].trim());
    setReplies((prev) => ({ ...prev, [id]: '' }));
    onNotify('Counsellor reply sent to the student.');
    loadDashboard(mentorToken);
  };

  const handleReviewReport = async (id: string, status: 'wrong' | 'fine') => {
    if (!mentorToken) return;
    await api.mentorReviewReport(mentorToken, id, status);
    onNotify(`Marked question as ${status}.`);
    loadDashboard(mentorToken);
  };

  const handleReviewAudit = async (id: string) => {
    if (!mentorToken) return;
    await api.mentorReviewPath(mentorToken, id, auditNotes[id] || 'Reviewed by career counsellor.');
    setAuditNotes((prev) => ({ ...prev, [id]: '' }));
    onNotify('Path suggestion review saved.');
    loadDashboard(mentorToken);
  };

  const runHealthCheck = async () => {
    setCheckingHealth(true);
    try {
      const res = await api.checkAiHealth();
      setAiHealth(res.results);
    } catch {
      setAiHealth([{ model: 'gemini-4-hydrogen', status: 'error', detail: 'Health endpoint unavailable.' }]);
    } finally {
      setCheckingHealth(false);
    }
  };

  if (!mentorToken) {
    const isClaimMode = authStatus && !authStatus.claimed && !authStatus.configuredViaEnv;
    return (
      <div className="mx-auto max-w-md space-y-6 py-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-slate-900">
            <Lock className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h1 className="text-lg font-semibold">Mentor &amp; Career Counsellor Access</h1>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {isClaimMode
              ? 'First-run setup: set the Mentor Dashboard passcode below (stored hashed on the server). You can also configure MENTOR_PASSCODE in Settings > Secrets.'
              : 'Enter the mentor passcode to view student progress, answer counsellor requests, and audit AI path suggestions.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
            <div>
              <label htmlFor="mentor-passcode" className="block text-xs font-medium text-slate-700">
                {isClaimMode ? 'Create mentor passcode (6+ characters)' : 'Mentor passcode'}
              </label>
              <input
                id="mentor-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            {authError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={submittingAuth}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submittingAuth && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {isClaimMode ? 'Set passcode & open dashboard' : 'Unlock Mentor Dashboard'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Mentor &amp; Counsellor Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Human-in-the-loop oversight: spot students who need support, answer counsellor requests, audit Path Explorer
            suggestions, and review flagged questions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadDashboard(mentorToken)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onSetMentorToken(null)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Lock dashboard
          </button>
        </div>
      </header>

      {/* 1. Student Roster */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Student Roster ({dashboard?.students.length ?? 0})
        </h2>
        {!dashboard || dashboard.students.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No student profiles stored yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-4">Student</th>
                  <th className="py-2 pr-4">Goal</th>
                  <th className="py-2 pr-4">Level</th>
                  <th className="py-2 pr-4 text-right">Mocks</th>
                  <th className="py-2 pr-4 text-right">Mock Avg</th>
                  <th className="py-2 pr-4 text-right">Quiz Avg</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboard.students.map((st) => (
                  <tr key={st.uid}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{st.studentName}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-700">{st.goal}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600">{st.level}</td>
                    <td className="font-mono-num py-2.5 pr-4 text-right text-xs text-slate-700">{st.mockCount}</td>
                    <td className="font-mono-num py-2.5 pr-4 text-right text-xs text-slate-700">
                      {st.mockAvg !== null ? `${st.mockAvg}%` : '—'}
                    </td>
                    <td className="font-mono-num py-2.5 pr-4 text-right text-xs text-slate-700">
                      {st.quizAvg !== null ? `${st.quizAvg}%` : '—'}
                    </td>
                    <td className="py-2.5 text-xs">
                      {st.needsAttention ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          Needs check-in
                        </span>
                      ) : (
                        <span className="text-emerald-700">On track</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 2. Counsellor & Help Requests */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Counsellor &amp; Mentor Requests ({dashboard?.helpRequests.filter((r) => !r.reply).length ?? 0} waiting)
        </h2>
        {!dashboard || dashboard.helpRequests.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No counsellor requests submitted yet.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {dashboard.helpRequests.map((req) => (
              <article key={req.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">
                    {req.studentName}
                    {req.pathTitle ? ` · ${req.pathTitle}` : ''}
                  </span>
                  <span>
                    {req.reply ? 'Answered' : 'Waiting for reply'} · {req.time.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{req.message}</p>
                {req.reply && (
                  <p className="mt-2 rounded-md bg-emerald-50 p-2.5 text-xs text-emerald-900">
                    <strong>Counsellor reply:</strong> {req.reply}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={replies[req.id] || ''}
                    onChange={(e) => setReplies({ ...replies, [req.id]: e.target.value })}
                    placeholder="Write your counsellor advice or next step..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleReplyHelp(req.id)}
                    className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    Send reply
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. Periodic Career Counsellor Path Audit Queue */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Path Explorer Audit Queue ({dashboard?.pathAudits.filter((a) => !a.reviewed).length ?? 0} unreviewed)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Career counsellors periodically spot-check AI path suggestions and attach verified guidance notes visible to the student.
        </p>
        {!dashboard || dashboard.pathAudits.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No path explorations logged yet.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {dashboard.pathAudits.map((audit) => (
              <article key={audit.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">
                    {audit.studentName} · {audit.qualification} ({audit.location || 'Location not set'})
                  </span>
                  <span className={audit.reviewed ? 'text-emerald-700' : 'text-amber-700'}>
                    {audit.reviewed ? 'Reviewed' : 'Pending counsellor check'}
                  </span>
                </div>
                <ul className="mt-2 grid gap-1 text-xs text-slate-700 sm:grid-cols-2">
                  {audit.paths.map((p, idx) => (
                    <li key={idx}>
                      {p.title} <span className="text-slate-500">({p.category} · {p.readiness}%)</span>
                    </li>
                  ))}
                </ul>
                {audit.counsellorNote && (
                  <p className="mt-2 text-xs text-teal-800">
                    <strong>Counsellor note:</strong> {audit.counsellorNote}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={auditNotes[audit.id] || ''}
                    onChange={(e) => setAuditNotes({ ...auditNotes, [audit.id]: e.target.value })}
                    placeholder="Add counsellor verification note or correction..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleReviewAudit(audit.id)}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Mark reviewed
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 4. Reported Questions */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Reported Questions ({dashboard?.reports.filter((r) => !r.status).length ?? 0} pending)
        </h2>
        {!dashboard || dashboard.reports.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No questions reported.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {dashboard.reports.map((rep) => (
              <article key={rep.id} className="rounded-lg border border-slate-200 p-4 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>
                    {rep.kind} · {rep.role}
                  </span>
                  <span className="font-semibold text-slate-700">{rep.status || 'Needs review'}</span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-slate-900">{rep.question}</p>
                <p className="mt-1 text-slate-600">Answer key: {rep.answer}</p>
                {!rep.status && (
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewReport(rep.id, 'wrong')}
                      className="rounded-md border border-rose-300 bg-rose-50 px-3 py-1.5 font-medium text-rose-800 hover:bg-rose-100"
                    >
                      Confirm wrong
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewReport(rep.id, 'fine')}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Mark fine
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 5. Gemini Model Connection Check (Mentor Diagnostics) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Gemini Model Diagnostics</h2>
            <p className="text-xs text-slate-500">
              Verify active server-side Gemini models (gemini-4-hydrogen &amp; gemini-3.1-flash-lite) to rule out 403/404 issues.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingHealth}
            onClick={runHealthCheck}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {checkingHealth && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Test Gemini connection
          </button>
        </div>
        {aiHealth && (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
            {aiHealth.map((r) => (
              <div key={r.model} className="flex items-center justify-between gap-2">
                <span className="font-mono-num font-medium text-slate-900">{r.model}</span>
                <span className={r.status === 'ok' ? 'inline-flex items-center gap-1 text-emerald-700' : 'text-rose-700'}>
                  {r.status === 'ok' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  {r.status}: {r.detail}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
