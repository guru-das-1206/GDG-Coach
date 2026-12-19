import React, { useState } from 'react';
import { Download, ShieldCheck, Trash2, X } from 'lucide-react';
import { PRIVACY_NOTICE_VERSION } from '../utils/privacyCompliance';

export type LegalTab = 'privacy' | 'terms' | 'rights';

interface PrivacyAndTermsModalProps {
  initialTab?: LegalTab;
  onClose: () => void;
  onExportData?: () => void;
  onRequestDelete?: () => void;
}

export function PrivacyAndTermsModal({
  initialTab = 'privacy',
  onClose,
  onExportData,
  onRequestDelete,
}: PrivacyAndTermsModalProps) {
  const [tab, setTab] = useState<LegalTab>(initialTab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-teal-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Privacy Notice, Terms &amp; Your Data Rights ({PRIVACY_NOTICE_VERSION})
            </div>
            <h2 id="legal-modal-title" className="mt-0.5 text-lg font-semibold text-slate-900">
              How Madam Shama handles your data &amp; safety
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy and terms notice"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label="Legal notice sections"
          className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-6 py-2"
        >
          {(
            [
              { id: 'privacy', label: 'Privacy Notice (DPDP)' },
              { id: 'terms', label: 'Terms & AI Limits' },
              { id: 'rights', label: 'Your Rights & Grievance' },
            ] as Array<{ id: LegalTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs leading-relaxed text-slate-700">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[11px] text-amber-950">
            <strong>Important note:</strong> This notice is designed to align with the principles of India’s{' '}
            <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong> and Information Technology rules, but it is
            not formal legal advice. Before commercial or large-scale public launch, have a qualified Indian lawyer
            verify current DPDP Rules and regulatory filings on <strong>MeitY (meity.gov.in)</strong>.
          </div>

          {tab === 'privacy' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">1. What data is collected</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  <li>
                    <strong>Account info (only if you sign in with Google):</strong> display name, verified email address,
                    and Google account UID.
                  </li>
                  <li>
                    <strong>Learning &amp; profile data:</strong> chosen career/exam goal, class/qualification, skills,
                    study plans, quiz/mock/interview scores, readiness division, and uploaded syllabus or notes.
                  </li>
                  <li>
                    <strong>Messages &amp; voice input:</strong> questions sent to the AI Coach, Doubt Solver, Voice
                    Interview, or human counsellor requests. Browser speech recognition runs inside your browser.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">2. Purpose &amp; third-party processors</h3>
                <p className="mt-1">
                  Data is used strictly to personalize study plans, answer academic doubts, track readiness, and deliver
                  counsellor replies you explicitly request. <strong>Zero ads and zero sale of personal data.</strong>
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  <li>
                    <strong>Google Firebase (Auth &amp; Firestore):</strong> stores your signed-in account and synced
                    workspace data with owner-only security rules.
                  </li>
                  <li>
                    <strong>Google Gemini / Firebase AI Logic:</strong> processes prompts and uploaded study content to
                    generate tutoring replies (never include sensitive IDs like Aadhaar, PAN, or bank details).
                  </li>
                  <li>
                    <strong>Render &amp; browser localStorage:</strong> hosts the web service and caches guest/offline
                    progress locally on your device.
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">3. Students under 18 (Minors)</h3>
                <p className="mt-1">
                  If you are under 18 (for example, Grades 9–12), a <strong>parent or legal guardian</strong> must read
                  this notice and consent before you sign in or store progress. We do <strong>not</strong> run targeted
                  advertising, behavioural tracking, or sell minor data. Peer Study Rooms are strictly opt-in and do not
                  expose email addresses.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">4. Retention &amp; safety hygiene</h3>
                <p className="mt-1">
                  Your saved profile stays until you delete it or withdraw consent. Guest progress lives in your
                  browser until cleared. Please <strong>never type Aadhaar, PAN, phone numbers, home addresses, or
                  passwords</strong> into AI chat or uploaded files.
                </p>
              </div>
            </div>
          )}

          {tab === 'terms' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">1. Educational guidance only — no guarantees</h3>
                <p className="mt-1">
                  Madam Shama is an AI-assisted study and career-exploration tool. It <strong>cannot guarantee</strong>{' '}
                  exam ranks, college admissions, scholarships, salaries, placement offers, or government job selection.
                  Always verify official eligibility, fees, reservations, age limits, and deadlines directly on official
                  exam/university portals.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">2. Not professional legal, financial, or medical advice</h3>
                <p className="mt-1">
                  Suggestions are for educational planning only and are not a substitute for licensed legal, tax,
                  financial, medical, or mental-health professionals. If you are experiencing severe stress or feel
                  unsafe, please speak promptly with a trusted parent, teacher, school counsellor, or official national
                  support helpline in your region.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">3. Responsible use</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  <li>Do not upload copyrighted exam papers illegally, abusive content, or another person’s private data.</li>
                  <li>Do not attempt to bypass security rules, rate limits, or abuse the Mentor Dashboard / counsellor inbox.</li>
                  <li>Peer Study Rooms must remain respectful and free of harassment, spam, or contact-sharing solicitation.</li>
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900">4. Accuracy &amp; limitation of liability</h3>
                <p className="mt-1">
                  AI outputs can occasionally contain errors or outdated facts even when Google Search grounding is on.
                  Verify critical career or exam decisions independently with official authorities and human counsellors.
                  This free educational app is provided on an “as-is” basis to the extent permitted by applicable Indian law.
                </p>
              </div>
            </div>
          )}

          {tab === 'rights' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Your data rights (access, correction, erasure &amp; withdrawal)</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  <li>
                    <strong>Access &amp; portability:</strong> Download a complete JSON copy of your saved profile,
                    scores, plans, library notes, and chat history below.
                  </li>
                  <li>
                    <strong>Correction:</strong> Edit your display name, skills, qualification, goal, or readiness
                    division anytime inside the workspace.
                  </li>
                  <li>
                    <strong>Erasure &amp; consent withdrawal:</strong> Permanently erase your saved profile, synced
                    counsellor requests, peer room entry, path audits, and browser cache at any time.
                  </li>
                </ul>
              </div>

              {(onExportData || onRequestDelete) && (
                <div className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  {onExportData && (
                    <button
                      type="button"
                      onClick={onExportData}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      Download my data (JSON)
                    </button>
                  )}
                  {onRequestDelete && (
                    <button
                      type="button"
                      onClick={onRequestDelete}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Withdraw consent &amp; erase all data
                    </button>
                  )}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                <h3 className="text-sm font-semibold text-slate-900">Grievance Officer &amp; Privacy Contact</h3>
                <p className="mt-1">
                  For data deletion, correction, parental withdrawal of consent, or privacy complaints, contact:
                </p>
                <p className="mt-1.5 font-medium text-slate-900">
                  Contact Email:{' '}
                  <a href="mailto:sarkarmadhu1206@gmail.com" className="text-teal-700 hover:underline">
                    sarkarmadhu1206@gmail.com
                  </a>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Operator note: Before commercial/public launch, publish the designated Grievance Officer’s full name,
                  postal jurisdiction/address, and official acknowledgment/resolution timeline in accordance with Indian
                  law.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
