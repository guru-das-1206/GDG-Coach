import { jsPDF } from 'jspdf';
import type { StudentData } from '../types';
import { evaluateBadges } from './badges';
import {
  computeEvidenceReadiness,
  computeReadinessScore,
  getLevelForScore,
  getStreakDays,
  getWeakTopics,
  recentAverage,
} from './readiness';

export interface ProgressReportSnapshot {
  generatedOn: string;
  studentName: string;
  activeGoal: string;
  qualification: string;
  readinessTotal: number;
  readinessLevel: string;
  evidenceOverall: number | null;
  evidenceConfidence: 'low' | 'medium' | 'high';
  claimedReadiness: number | null;
  gapFromClaimed: number | null;
  evidenceComponents: Array<{ label: string; percent: number; weight: number }>;
  streakDays: number;
  activeLast7Days: number;
  badgesUnlockedCount: number;
  badgesTotalCount: number;
  badges: Array<{
    id: string;
    title: string;
    unlocked: boolean;
    unlockedDate?: string;
    progressLabel: string;
    milestone: string;
  }>;
  mockScores: number[];
  mockAverage: number | null;
  mockBest: number | null;
  quizAverage: number | null;
  quizCount: number;
  interviewAverage: number | null;
  interviewCount: number;
  projectsCompleted: number;
  latestSkillCheck: {
    date: string;
    overall: number;
    areas: Array<{ area: string; percent: number }>;
  } | null;
  focusTopics: Array<{ topic: string; percent: number; correct: number; total: number }>;
  syllabusSubjects: Array<{ subject: string; exam: string; unitCount: number; papersTaken: number }>;
  pastGoals: Array<{ goal: string; until: string; mockCount: number; mockAvg: number }>;
}

/**
 * Builds a deterministic, verifiable snapshot of a student's badges, mock scores,
 * verified readiness levels, and multi-subject syllabus coverage for PDF export.
 */
export function buildProgressReportSnapshot(student: StudentData, now = new Date()): ProgressReportSnapshot {
  const generatedOn = now.toISOString().slice(0, 10);
  const score = computeReadinessScore(student);
  const evidence = computeEvidenceReadiness(student);
  const badgeEval = evaluateBadges(student);
  const streakDays = getStreakDays(student.activity);

  const sevenDaysAgo = new Date(now.getTime() - 6 * 86400000).toISOString().slice(0, 10);
  const activeLast7Days = (student.activity || []).filter((d) => d >= sevenDaysAgo).length;

  const mockScores = Array.isArray(student.mock_scores) ? student.mock_scores : [];
  const quizScores = Array.isArray(student.quiz_scores) ? student.quiz_scores : [];
  const interviewScores = Array.isArray(student.interview_scores) ? student.interview_scores : [];

  const mockAverage = mockScores.length > 0 ? Math.round(mockScores.reduce((a, b) => a + b, 0) / mockScores.length) : null;
  const mockBest = mockScores.length > 0 ? Math.max(...mockScores) : null;
  const quizAverage = quizScores.length > 0 ? Math.round(recentAverage(quizScores)) : null;
  const interviewAverage =
    interviewScores.length > 0 ? Number(recentAverage(interviewScores).toFixed(1)) : null;

  const latestCheckRaw =
    student.skill_checks && student.skill_checks.length > 0
      ? student.skill_checks[student.skill_checks.length - 1]
      : null;

  const latestSkillCheck = latestCheckRaw
    ? {
        date: latestCheckRaw.date,
        overall: latestCheckRaw.overall,
        areas: Object.entries(latestCheckRaw.areas || {})
          .map(([area, percent]) => ({ area, percent }))
          .sort((a, b) => b.percent - a.percent),
      }
    : null;

  const focusTopics = Object.entries(student.topic_stats || {})
    .filter(([, [, total]]) => total >= 1)
    .map(([topic, [correct, total]]) => ({
      topic,
      percent: Math.round((100 * correct) / total),
      correct,
      total,
    }))
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 8);

  const syllabusSubjects = (student.syllabi || []).map((s) => ({
    subject: s.subject,
    exam: s.exam,
    unitCount: (s.units || []).length,
    papersTaken: student.subject_papers?.[s.subject] || 0,
  }));

  const pastGoals = (student.past_goals || []).map((pg) => ({
    goal: pg.goal,
    until: pg.until,
    mockCount: (pg.mock_scores || []).length,
    mockAvg: (pg.mock_scores || []).length > 0 ? Math.round(recentAverage(pg.mock_scores)) : 0,
  }));

  return {
    generatedOn,
    studentName: student.displayName || 'Student',
    activeGoal: student.role || 'Exploring career & study paths',
    qualification: student.explorer_profile?.qualification || 'Not specified',
    readinessTotal: score.total,
    readinessLevel: getLevelForScore(score.total),
    evidenceOverall: evidence.overall,
    evidenceConfidence: evidence.confidence,
    claimedReadiness: evidence.claimed,
    gapFromClaimed: evidence.gapFromClaimed,
    evidenceComponents: evidence.components,
    streakDays,
    activeLast7Days,
    badgesUnlockedCount: badgeEval.unlockedCount,
    badgesTotalCount: badgeEval.totalCount,
    badges: badgeEval.badges.map((b) => ({
      id: b.id,
      title: b.title,
      unlocked: b.unlocked,
      unlockedDate: b.unlockedAt || undefined,
      progressLabel: `${b.current}/${b.target} ${b.unit}`,
      milestone: b.description,
    })),
    mockScores,
    mockAverage,
    mockBest,
    quizAverage,
    quizCount: quizScores.length,
    interviewAverage,
    interviewCount: interviewScores.length,
    projectsCompleted: student.skill_projects_completed || 0,
    latestSkillCheck,
    focusTopics: focusTopics.length > 0 ? focusTopics : getWeakTopics(student).map((t) => ({ topic: t, percent: 0, correct: 0, total: 0 })),
    syllabusSubjects,
    pastGoals,
  };
}

export function buildProgressReportFilename(studentName: string, generatedOn: string): string {
  const safeName = String(studentName || 'student')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'student';
  return `madam_shama_progress_report_${safeName}_${generatedOn}.pdf`;
}

/**
 * Generates and downloads a formatted A4 PDF progress snapshot containing
 * verified readiness levels, achievement badges, mock paper scores, and focus topics.
 */
export function downloadProgressReportPdf(student: StudentData): { filename: string; snapshot: ProgressReportSnapshot } {
  const snapshot = buildProgressReportSnapshot(student);
  const filename = buildProgressReportFilename(snapshot.studentName, snapshot.generatedOn);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 118, 110); // teal-700
    doc.text(title, margin, y);
    y += 2.5;
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.35);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  // Top Header Band
  doc.setFillColor(15, 118, 110); // teal-700
  doc.rect(0, 0, pageWidth, 32, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('Madam Shama — Student Progress Report', margin, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(204, 251, 241); // teal-100
  doc.text(`Snapshot generated on ${snapshot.generatedOn} · Evidence-Based Career & Exam Readiness`, margin, 22);
  y = 41;

  // Student Identity Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Student: ${snapshot.studentName}`, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  y += 5.5;
  doc.text(`Active Goal: ${snapshot.activeGoal}`, margin, y);
  y += 5;
  doc.text(`Stage / Qualification: ${snapshot.qualification}`, margin, y);
  y += 8;

  // 4-Box KPI Strip
  const kpiW = (contentWidth - 9) / 4;
  const kpis = [
    {
      label: 'Verified Readiness',
      value: snapshot.evidenceOverall !== null ? `${snapshot.evidenceOverall}%` : 'Unverified',
      sub: `${snapshot.evidenceConfidence} confidence`,
    },
    {
      label: 'Overall Level',
      value: `${snapshot.readinessTotal}/100`,
      sub: snapshot.readinessLevel,
    },
    {
      label: 'Mock Paper Avg',
      value: snapshot.mockAverage !== null ? `${snapshot.mockAverage}%` : 'No mocks yet',
      sub: `${snapshot.mockScores.length} attempt(s)`,
    },
    {
      label: 'Badges & Streak',
      value: `${snapshot.badgesUnlockedCount}/${snapshot.badgesTotalCount} badges`,
      sub: `${snapshot.streakDays}-day streak`,
    },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiW, 21, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x + 3, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, x + 3, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k.sub, x + 3, y + 18.2);
  });
  y += 28;

  // Section 1: Verified Readiness Levels
  drawSectionHeading('1. Verified Readiness Levels');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);

  const claimLine =
    snapshot.claimedReadiness !== null
      ? `Claimed Readiness: ${snapshot.claimedReadiness}%` +
        (snapshot.gapFromClaimed !== null
          ? ` (Verified vs. Claimed gap: ${snapshot.gapFromClaimed >= 0 ? '+' : ''}${snapshot.gapFromClaimed}%)`
          : '')
      : 'Claimed Readiness: Not estimated yet';
  doc.text(claimLine, margin, y);
  y += 5.5;

  if (snapshot.evidenceComponents.length > 0) {
    for (const comp of snapshot.evidenceComponents) {
      ensureSpace(6);
      doc.text(`• ${comp.label} (weight ${comp.weight}%): ${comp.percent}%`, margin + 2, y);
      y += 5;
    }
  } else {
    doc.text('• Complete a Skills Check, Rapid Quiz, or Timed Mock Paper to record verified signals.', margin + 2, y);
    y += 5;
  }

  if (snapshot.latestSkillCheck) {
    y += 2;
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Latest Skills Check (${snapshot.latestSkillCheck.date}) — Overall ${snapshot.latestSkillCheck.overall}%`,
      margin,
      y
    );
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    for (const row of snapshot.latestSkillCheck.areas) {
      ensureSpace(5.5);
      const status = row.percent >= 60 ? 'Verified' : 'Needs practice';
      doc.text(`• ${row.area}: ${row.percent}% (${status})`, margin + 2, y);
      y += 4.8;
    }
  }
  y += 4;

  // Section 2: Achievement Badges
  drawSectionHeading(`2. Achievement Badges (${snapshot.badgesUnlockedCount} of ${snapshot.badgesTotalCount} Unlocked)`);
  doc.setFontSize(9.2);
  for (const b of snapshot.badges) {
    ensureSpace(6.5);
    const statusText = b.unlocked ? `UNLOCKED${b.unlockedDate ? ` (${b.unlockedDate})` : ''}` : `In progress: ${b.progressLabel}`;
    doc.setFont('helvetica', b.unlocked ? 'bold' : 'normal');
    doc.setTextColor(b.unlocked ? 15 : 100, b.unlocked ? 118 : 116, b.unlocked ? 110 : 139);
    doc.text(`[${b.unlocked ? 'X' : ' '}] ${b.title}`, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${statusText} — ${b.milestone}`, margin + 52, y, { maxWidth: contentWidth - 52 });
    y += 5.5;
  }
  y += 4;

  // Section 3: Mock Paper Scores & Practice Summary
  drawSectionHeading('3. Mock Paper Scores & Practice History');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  if (snapshot.mockScores.length > 0) {
    const scoreTrail = snapshot.mockScores.map((s, i) => `#${i + 1}: ${s}%`).join('   |   ');
    const wrapped = doc.splitTextToSize(`Mock Paper Scores: ${scoreTrail}`, contentWidth);
    ensureSpace(wrapped.length * 5 + 8);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 4.8 + 2;
    doc.text(
      `Average Mock Score: ${snapshot.mockAverage}%   ·   Highest Mock Score: ${snapshot.mockBest}%   ·   Consistency: ${snapshot.activeLast7Days}/7 recent days`,
      margin,
      y
    );
    y += 5.5;
  } else {
    doc.text('No timed mock papers completed yet. Sit a Timed Mock Paper (AI or Offline Campus Bank) to log scores.', margin, y);
    y += 5.5;
  }
  doc.text(
    `Rapid Quizzes: ${snapshot.quizCount} attempt(s)${snapshot.quizAverage !== null ? ` (recent avg ${snapshot.quizAverage}%)` : ''}   ·   Voice Interviews: ${snapshot.interviewCount} turn(s)${snapshot.interviewAverage !== null ? ` (avg ${snapshot.interviewAverage}/10)` : ''}   ·   Verified Projects: ${snapshot.projectsCompleted}`,
    margin,
    y,
    { maxWidth: contentWidth }
  );
  y += 9;

  // Section 4: Focus Topics & Multi-Subject Syllabus
  if (snapshot.focusTopics.length > 0) {
    drawSectionHeading('4. Topic Accuracy & Priority Focus Areas');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(51, 65, 85);
    for (const t of snapshot.focusTopics) {
      ensureSpace(5.5);
      const tag = t.percent < 70 ? 'Focus priority' : 'On track';
      doc.text(`• ${t.topic}: ${t.percent}% (${t.correct}/${t.total}) — ${tag}`, margin + 2, y);
      y += 4.8;
    }
    y += 4;
  }

  if (snapshot.syllabusSubjects.length > 0) {
    drawSectionHeading('5. Loaded Syllabus Subjects');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(51, 65, 85);
    for (const s of snapshot.syllabusSubjects) {
      ensureSpace(5.5);
      doc.text(
        `• ${s.subject} (${s.exam}) — ${s.unitCount} unit(s), ${s.papersTaken} mock paper(s) completed`,
        margin + 2,
        y,
        { maxWidth: contentWidth - 2 }
      );
      y += 5;
    }
    y += 3;
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Madam Shama Career & Exam Coach · Self-assessment & practice snapshot (not an official certificate) · Page ${p} of ${pageCount}`,
      margin,
      pageHeight - 10
    );
  }

  doc.save(filename);
  return { filename, snapshot };
}
