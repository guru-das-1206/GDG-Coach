import type { ConsentRecord } from './utils/privacyCompliance';

export type AppMode =
  | 'coach'
  | 'explorer'
  | 'skillcheck'
  | 'syllabus'
  | 'mock'
  | 'quiz'
  | 'interview'
  | 'doubt'
  | 'skills'
  | 'notes'
  | 'plan'
  | 'library'
  | 'progress'
  | 'rooms'
  | 'mentor';

export interface GroundingSource {
  title: string;
  url: string;
}

export type HybridInferencePreference = 'prefer_on_device' | 'only_on_device' | 'only_in_cloud';
export type InferenceOrigin = 'on_device' | 'in_cloud' | 'server_api';

export interface RoadmapGap {
  skill: string;
  why: string;
  priority: 'High' | 'Medium' | 'Low';
}

export interface RoadmapWeek {
  week: number;
  focus: string;
  tasks: string[];
}

export interface CareerSuggestion {
  title: string;
  why_fit: string;
  skills_needed: string[];
  next_steps: string[];
}

export interface RoadmapData {
  summary: string;
  exam_duration_minutes: number;
  topics: string[];
  gaps: RoadmapGap[];
  roadmap: RoadmapWeek[];
  careers: CareerSuggestion[];
}

export type PathCategory =
  | 'government exams and jobs'
  | 'private jobs'
  | 'higher studies and scholarships'
  | 'skill certificates and apprenticeships'
  | 'freelancing and entrepreneurship'
  | 'study or work abroad'
  | 'transferable skill roles';

export interface PathFactCheck {
  text: string;
  sources: GroundingSource[];
  date: string;
}

export interface ExploredPath {
  id: string;
  category: PathCategory;
  title: string;
  why_fit: string;
  eligibility: string;
  cost: string;
  timeline: string;
  risks: string;
  backup: string;
  first_step: string;
  readiness: number;
  readiness_note: string;
  gaps: string[];
  verify_where: string;
  checked?: PathFactCheck;
  counsellor_note?: string;
}

export interface ExplorerProfileInput {
  qualification: string;
  interests: string;
  skills: string;
  location: string;
  budget: string;
  timeAvailable: string;
  constraints: string;
}

export interface SkillRequirement {
  area: string;
  needed: string;
  claimed: string;
  status: 'meets' | 'partial' | 'gap' | 'unknown';
  note: string;
}

export interface SkillAssessment {
  claimed_readiness: number;
  summary: string;
  requirements: SkillRequirement[];
  prep_weeks: string;
  missing_areas: string[];
  date: string;
}

export interface SkillCheckQuestion {
  area: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface SkillCheckRecord {
  date: string;
  overall: number;
  areas: Record<string, number>;
  analysis?: string;
}

export interface SyllabusUnit {
  unit: string;
  topics: string[];
}

export interface SyllabusSubject {
  subject: string;
  exam: string;
  units: SyllabusUnit[];
  books: string;
  sources: GroundingSource[];
  status: 'verified' | 'partial' | 'unverified' | 'auto';
  note: string;
}

export interface QuizQuestion {
  topic: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface MockQuestion {
  type: 'mcq' | 'short';
  topic: string;
  question: string;
  options?: string[];
  answer?: string;
  model_answer?: string;
  marks: number;
}

export interface ActiveExam {
  id: number;
  qs: MockQuestion[];
  endTimeMs: number;
  minutes: number;
  subject: string | null;
  dropped: number;
}

export interface PastGoalRecord {
  goal: string;
  until: string;
  mock_scores: number[];
  quiz_scores: number[];
  interview_scores: number[];
  projects: number;
  level: string | null;
}

export interface LibraryDocument {
  id: string;
  name: string;
  text: string;
  added: string;
}

export type CoachAnswerStyle = 'direct' | 'step_by_step' | 'quiz_me' | 'action_plan';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: GroundingSource[];
  inferenceSource?: InferenceOrigin;
  followUps?: string[];
  recommendedAction?: { label: string; mode: AppMode };
}

export interface ReadinessTrendPoint {
  date: string;
  score: number;
  verifiedScore?: number | null;
  label: string;
}

export interface GoalComparisonBrief {
  summary: string;
  date: string;
  sources: GroundingSource[];
  model: string;
}

export interface MarketInsightSection {
  key: 'trends' | 'growth' | 'timelines';
  title: string;
  summary: string;
  bullets: string[];
}

export interface MarketInsightsReport {
  goal: string;
  location: string;
  rawText: string;
  sections: MarketInsightSection[];
  sources: GroundingSource[];
  date: string;
  model: string;
  cached?: boolean;
}

export interface DailyMicroGoal {
  date: string;
  text: string;
  minutes: number;
  completed: boolean;
  completedAt?: string;
  skipped?: boolean;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint?: string;
  tag?: string;
  status: 'unseen' | 'review' | 'mastered';
}

export interface NoteRecallQuestion {
  question: string;
  options: string[];
  answer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  subject: string;
  summary: string;
  examTraps: string[];
  cards: FlashcardItem[];
  recallQuiz: NoteRecallQuestion[];
  createdAt: string;
  sourceType: 'photo_pdf' | 'pasted_notes' | 'starter_deck';
  model?: string;
  inferenceSource?: InferenceOrigin;
}

export interface StudentData {
  uid: string;
  displayName: string;
  notice_ok: boolean;
  consent?: ConsentRecord | null;
  step: 'ask_role' | 'choose_path' | 'ask_skills' | 'coach_mode';
  role: string;
  skills: string;
  situation: string;
  roadmap_data: RoadmapData | null;
  topics: string[];
  exam_duration: number;
  interview_scores: number[];
  interview_runs: number[];
  quiz_scores: number[];
  mock_scores: number[];
  topic_stats: Record<string, [number, number]>;
  skill_projects_completed: number;
  done: Record<string, boolean>;
  activity: string[];
  last_visit: string | null;
  level_name: string | null;
  readiness_division?: 'beginner' | 'intermediate' | 'exam_ready' | null;
  active_exam: ActiveExam | null;
  syllabi: SyllabusSubject[];
  subject_papers: Record<string, number>;
  passes: { week: string; used: number };
  past_goals: PastGoalRecord[];
  assessment: SkillAssessment | null;
  skill_checks: SkillCheckRecord[];
  readiness_history?: ReadinessTrendPoint[];
  selected_path_id?: string;
  compared_path_ids?: string[];
  daily_micro_goal?: DailyMicroGoal | null;
  micro_goals_completed?: number;
  unlocked_badges?: string[];
  badge_unlock_dates?: Record<string, string>;
  explorer_profile: ExplorerProfileInput;
  explorer: {
    paths: ExploredPath[];
    date: string;
  } | null;
  market_insights?: MarketInsightsReport | null;
  flashcard_decks?: FlashcardDeck[];
  library: LibraryDocument[];
  messages: ChatMessage[];
}

export interface HelpRequest {
  id: string;
  uid: string;
  studentName: string;
  category: 'counsellor' | 'mentor' | 'path_review';
  pathTitle?: string;
  message: string;
  time: string;
  reply?: string;
  repliedAt?: string;
}

export interface ReportedQuestion {
  id: string;
  uid: string;
  kind: 'quiz' | 'mock' | 'skillcheck';
  role: string;
  question: string;
  options: string[];
  answer: string;
  time: string;
  status?: 'wrong' | 'fine';
}

export interface PathAuditEntry {
  id: string;
  uid: string;
  studentName: string;
  qualification: string;
  location: string;
  paths: Array<{ title: string; category: string; readiness: number }>;
  time: string;
  reviewed?: boolean;
  counsellorNote?: string;
}

export interface PeerStudyRoomMember {
  uid: string;
  displayName: string;
  goalSlug: string;
  goalTitle: string;
  streakDays: number;
  microGoalsCompleted: number;
  statusNote: string;
  isPublic: boolean;
  lastActiveDate: string;
  updatedAtIso?: string;
}
