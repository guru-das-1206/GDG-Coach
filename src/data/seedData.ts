import type { AppMode, StudentData } from '../types';

export interface ModeGuideItem {
  mode: AppMode;
  name: string;
  stage: 'Discover' | 'Measure' | 'Practise' | 'Prove' | 'Support';
  whatItDoes: string;
  howItHelpsStudents: string;
}

export const MODE_GUIDE: ModeGuideItem[] = [
  {
    mode: 'explorer',
    name: 'Path Explorer',
    stage: 'Discover',
    whatItDoes:
      'Maps 7+ legal routes—government exams, private jobs, higher studies & scholarships, certificates/apprenticeships, freelancing, study/work abroad, and transferable-skill roles—tailored to qualification, budget, time, and family constraints.',
    howItHelpsStudents:
      'Prevents tunnel vision on a single crowded exam by showing realistic alternatives with risks, backups, first steps, Google Search fact-checking, and counsellor escalation.',
  },
  {
    mode: 'skillcheck',
    name: 'Skills Check',
    stage: 'Measure',
    whatItDoes:
      'Compares what a student claims they know against what the target role requires, then verifies those claims through a weighted 10-question diagnostic test (easy, medium, hard).',
    howItHelpsStudents:
      'Replaces false confidence or imposter syndrome with honest, evidence-based readiness percentages so students spend time on genuine gaps.',
  },
  {
    mode: 'coach',
    name: 'AI Coach',
    stage: 'Discover',
    whatItDoes:
      'Personalised mentor chat with optional Google Search grounding and voice input/output that builds a 4-week roadmap and picks Today’s Mission automatically.',
    howItHelpsStudents:
      'Removes decision paralysis—students always know the single highest-impact activity to do today.',
  },
  {
    mode: 'syllabus',
    name: 'Syllabus & Papers',
    stage: 'Practise',
    whatItDoes:
      'Reads uploaded PDF/image/text syllabi or fetches official exam syllabi via Google Search, verifies uploads against the student’s goal, and finds textbooks/resources.',
    howItHelpsStudents:
      'Ensures every practice paper stays strictly aligned with real exam units instead of generic trivia.',
  },
  {
    mode: 'mock',
    name: 'Timed Mock Paper',
    stage: 'Practise',
    whatItDoes:
      'Coach-timed exams (70% verified MCQs + 30% short written answers) with strict deadlines, one weekly grace pass for connection drops, and AI marking with feedback.',
    howItHelpsStudents:
      'Builds real exam stamina, time management, and written expression under pressure.',
  },
  {
    mode: 'quiz',
    name: 'Rapid Quiz',
    stage: 'Practise',
    whatItDoes:
      'Adaptive 5-question drills automatically targeting the student’s weakest topic with cross-checked answer keys and concise explanations.',
    howItHelpsStudents:
      'Turns 5 free minutes a day into compounding accuracy gains on weak units.',
  },
  {
    mode: 'interview',
    name: 'Voice Interview',
    stage: 'Practise',
    whatItDoes:
      'A dual-panel room with a strict interviewer (HR + technical rounds) and Madam Shama beside the student coaching every mistake—pausing for a mini-lesson after two weak answers.',
    howItHelpsStudents:
      'Reduces interview fear by letting students stumble safely, hear concrete model answers, and build structured speaking habits.',
  },
  {
    mode: 'doubt',
    name: 'Doubt Solver',
    stage: 'Practise',
    whatItDoes:
      'Answers typed or photographed/PDF questions at three chosen depths: Hint only, Step-by-step guidance, or Full worked solution.',
    howItHelpsStudents:
      'Encourages genuine problem-solving rather than passive copying.',
  },
  {
    mode: 'skills',
    name: 'Skill Builder',
    stage: 'Prove',
    whatItDoes:
      'Finds real free tools, courses, and tutorials via Google Search, assigns a 3-step mini-project, and checks genuine understanding with a 2-question viva.',
    howItHelpsStudents:
      'Creates verifiable portfolio proof that hiring managers and scholarship panels actually trust.',
  },
  {
    mode: 'notes',
    name: 'Notes & Flashcards',
    stage: 'Practise',
    whatItDoes:
      'Turns photos of handwritten notes, PDFs, or pasted chapters into structured flip flashcards, exam-trap alerts, and 3-question recall checks via Firebase AI Logic.',
    howItHelpsStudents:
      'Replaces passive re-reading with active recall decks that sync across devices and track mastered vs. needs-review cards.',
  },
  {
    mode: 'library',
    name: 'My Library',
    stage: 'Practise',
    whatItDoes:
      'Stores uploaded study notes and turns them into crisp 6-bullet summaries, source-only Q&A, or instant 5-MCQ quizzes.',
    howItHelpsStudents:
      'Converts dense class handouts and PDFs into active recall practice.',
  },
  {
    mode: 'plan',
    name: 'Study Plan',
    stage: 'Support',
    whatItDoes:
      'Displays the 4-week milestone checklist, high-priority gaps, and one-click Google Calendar (.ics) export.',
    howItHelpsStudents:
      'Anchors study goals directly inside a student’s real weekly calendar.',
  },
  {
    mode: 'progress',
    name: 'My Progress',
    stage: 'Measure',
    whatItDoes:
      'Combines Skills Check (35%), Mock Papers (25%), Quizzes (15%), Interviews (15%), and Projects (10%) into an Evidence-Based Readiness Report alongside trend charts.',
    howItHelpsStudents:
      'Shows honest growth over time, highlights confidence level, and keeps history across past goals.',
  },
  {
    mode: 'rooms',
    name: 'Peer Study Rooms',
    stage: 'Support',
    whatItDoes:
      'Groups students pursuing the same career goal into opt-in accountability rooms showing public study streak counts and short daily check-in notes without exposing emails or private scores.',
    howItHelpsStudents:
      'Turns solo exam preparation into steady peer accountability so students keep showing up every day.',
  },
  {
    mode: 'mentor',
    name: 'Mentor Dashboard',
    stage: 'Support',
    whatItDoes:
      'Human-in-the-loop oversight where career counsellors reply to help requests, review reported AI questions, spot inactive/struggling students, and audit Path Explorer suggestions.',
    howItHelpsStudents:
      'Keeps real human judgement and accountability behind AI guidance.',
  },
];

export function createBlankStudent(uid: string, displayName = 'Student'): StudentData {
  const today = new Date().toISOString().slice(0, 10);
  const cleanName = displayName.trim() || 'Student';
  const firstName =
    cleanName && !/^(student|guest|learner)$/i.test(cleanName)
      ? cleanName.replace(/\([^)]*\)/g, '').trim().split(/\s+/)[0]
      : '';
  const welcomePrefix = firstName ? `Welcome, ${firstName}!` : 'Welcome!';
  return {
    uid,
    displayName: cleanName,
    notice_ok: false,
    step: 'ask_role',
    role: '',
    skills: '',
    situation: '',
    roadmap_data: null,
    topics: [],
    exam_duration: 60,
    interview_scores: [],
    interview_runs: [],
    quiz_scores: [],
    mock_scores: [],
    topic_stats: {},
    skill_projects_completed: 0,
    done: {},
    activity: [today],
    last_visit: today,
    level_name: null,
    micro_goals_completed: 0,
    unlocked_badges: [],
    badge_unlock_dates: {},
    active_exam: null,
    syllabi: [],
    subject_papers: {},
    passes: { week: '', used: 0 },
    past_goals: [],
    assessment: null,
    skill_checks: [],
    explorer_profile: {
      qualification: '',
      interests: '',
      skills: '',
      location: '',
      budget: 'Low',
      timeAvailable: 'Full-time for 3-6 months',
      constraints: '',
    },
    explorer: null,
    library: [],
    messages: [
      {
        id: 'welcome-1',
        role: 'assistant',
        content:
          `${welcomePrefix} I am Madam Shama, your career and exam coach. Ask me any subject doubt, study question, or share your target exam/goal below—or open **Path Explorer** to discover routes tailored to you.`,
      },
    ],
  };
}

export function createDemoStudent(uid: string, displayName?: string): StudentData {
  const today = new Date();
  const isoOffset = (daysAgo: number) => {
    const d = new Date(today.getTime() - daysAgo * 86400000);
    return d.toISOString().slice(0, 10);
  };
  const resolvedName = (displayName || '').trim() || 'Ananya Sharma';
  const firstName =
    resolvedName && !/^(student|guest|learner)$/i.test(resolvedName)
      ? resolvedName.replace(/\([^)]*\)/g, '').trim().split(/\s+/)[0]
      : '';
  const welcomeBackPrefix = firstName ? `Welcome back, ${firstName}!` : 'Welcome back!';
  return {
    uid,
    displayName: resolvedName,
    notice_ok: true,
    step: 'coach_mode',
    role: 'Junior Data Analyst',
    skills: 'B.Com final year student. Excel (pivot tables, VLOOKUP), basic Python loops, beginner SQL SELECT queries. Worried about technical interviews and statistics.',
    situation: 'Final-year B.Com student in Pune, India looking for practical career paths with modest budget.',
    roadmap_data: {
      summary:
        'Strong spreadsheet foundation from B.Com. Closing gaps in SQL joins/aggregations and applied statistics will unlock entry-level analyst roles and analytics apprenticeships.',
      exam_duration_minutes: 45,
      topics: ['SQL Queries & Joins', 'Descriptive Statistics', 'Excel Data Cleaning', 'Data Visualization', 'Business Case Framing'],
      gaps: [
        { skill: 'SQL Joins & Window Functions', why: 'Tested in almost every entry-level analyst screening.', priority: 'High' },
        { skill: 'Applied Statistics & Hypothesis Checks', why: 'Needed to justify conclusions during interviews.', priority: 'Medium' },
      ],
      roadmap: [
        {
          week: 1,
          focus: 'SQL Foundations & Joins',
          tasks: [
            'Practise INNER, LEFT, and GROUP BY queries on sample retail tables',
            'Complete 1 Rapid Quiz on SQL Queries & Joins',
            'Document 5 business questions answered with SQL',
          ],
        },
        {
          week: 2,
          focus: 'Excel Cleaning & Applied Statistics',
          tasks: [
            'Clean a messy CSV dataset using Power Query or Excel formulas',
            'Review mean vs. median, standard deviation, and correlation pitfalls',
            'Attempt 1 timed Mock Paper covering SQL and Statistics',
          ],
        },
        {
          week: 3,
          focus: 'Portfolio Project & Storytelling',
          tasks: [
            'Build a 1-page sales & cohort dashboard in Skill Builder',
            'Pass the 2-question project viva',
          ],
        },
        {
          week: 4,
          focus: 'Mock Interviews & Applications',
          tasks: [
            'Complete 2 Voice Interview sessions (HR + technical mix)',
            'Verify apprenticeship & junior analyst eligibility on official portals',
          ],
        },
      ],
      careers: [
        {
          title: 'Junior Data Analyst',
          why_fit: 'Directly leverages your commerce numeracy and Excel comfort while adding high-demand SQL skills.',
          skills_needed: ['SQL', 'Excel', 'Basic Statistics', 'Dashboarding'],
          next_steps: ['Complete Skills Check', 'Build 1 verifiable SQL + Excel project'],
        },
        {
          title: 'Business Operations & MIS Analyst',
          why_fit: 'Strong entry bridge for B.Com graduates who enjoy structured reporting and operational problem solving.',
          skills_needed: ['Advanced Excel', 'MIS Reporting', 'Communication'],
          next_steps: ['Practise case-based interview answers', 'Apply to structured graduate programs'],
        },
      ],
    },
    topics: ['SQL Queries & Joins', 'Descriptive Statistics', 'Excel Data Cleaning', 'Data Visualization', 'Business Case Framing'],
    exam_duration: 45,
    interview_scores: [5.5, 6.5, 7.5],
    interview_runs: [60, 72],
    quiz_scores: [40, 60, 80],
    mock_scores: [54, 68],
    topic_stats: {
      'SQL Queries & Joins': [2, 5],
      'Descriptive Statistics': [3, 5],
      'Excel Data Cleaning': [5, 5],
      'Data Visualization': [4, 5],
    },
    skill_projects_completed: 1,
    done: { 'w1-0': true, 'w1-1': true },
    activity: [isoOffset(3), isoOffset(2), isoOffset(1), isoOffset(0)],
    last_visit: isoOffset(0),
    level_name: 'Improving',
    micro_goals_completed: 3,
    unlocked_badges: ['first-path', 'quiz-ace', 'interview-3'],
    badge_unlock_dates: {
      'first-path': isoOffset(14),
      'quiz-ace': isoOffset(5),
      'interview-3': isoOffset(2),
    },
    active_exam: null,
    syllabi: [
      {
        subject: 'Core Data Analytics Foundations',
        exam: 'Junior Data Analyst Readiness Track',
        units: [
          { unit: 'SQL Queries & Joins', topics: ['SELECT & WHERE', 'INNER / LEFT JOIN', 'GROUP BY & HAVING', 'Subqueries'] },
          { unit: 'Descriptive Statistics', topics: ['Central tendency', 'Variance & spread', 'Distributions', 'A/B basics'] },
          { unit: 'Excel Data Cleaning', topics: ['XLOOKUP / VLOOKUP', 'Pivot tables', 'Data validation'] },
        ],
        books: 'Use official SQL documentation (PostgreSQL / SQLite tutorials) and open statistics textbooks such as OpenStax Introductory Statistics. Verify editions on official sites.',
        sources: [{ title: 'OpenStax Introductory Statistics', url: 'https://openstax.org/subjects/math' }],
        status: 'verified',
        note: 'Core units align with standard entry-level analytics screening.',
      },
    ],
    subject_papers: { 'Core Data Analytics Foundations': 1 },
    passes: { week: '', used: 0 },
    past_goals: [
      {
        goal: 'Banking Probationary Officer (IBPS PO)',
        until: isoOffset(21),
        mock_scores: [42, 48],
        quiz_scores: [50, 60],
        interview_scores: [5.0],
        projects: 0,
        level: 'Learner',
      },
    ],
    assessment: {
      claimed_readiness: 68,
      summary:
        'Based on what you shared, your Excel and commerce fundamentals are promising, while SQL joins and applied statistics still need verified proof before applying widely.',
      requirements: [
        { area: 'Excel & Spreadsheets', needed: 'Pivot tables, lookups, clean summaries', claimed: 'Pivot tables and VLOOKUP', status: 'meets', note: 'Matches entry-level expectation; verify with a quick test.' },
        { area: 'SQL Queries & Joins', needed: 'Multi-table joins, GROUP BY, filtering', claimed: 'Basic SELECT queries', status: 'partial', note: 'Below typical interview bar; prioritise joins and aggregations.' },
        { area: 'Applied Statistics', needed: 'Distributions, variance, basic hypothesis intuition', claimed: 'Not mentioned; worried about stats', status: 'gap', note: 'Key gap to close before mock interviews.' },
        { area: 'Data Visualization', needed: 'Clear charts tied to business questions', claimed: 'Not explicitly stated', status: 'unknown', note: 'Prove via a Skill Builder mini-project.' },
      ],
      prep_weeks: '6-10',
      missing_areas: ['Applied Statistics', 'Portfolio Dashboard Proof'],
      date: isoOffset(1),
    },
    skill_checks: [
      {
        date: isoOffset(1),
        overall: 58,
        areas: {
          'Excel & Spreadsheets': 85,
          'SQL Queries & Joins': 45,
          'Applied Statistics': 40,
          'Data Visualization': 62,
        },
        analysis:
          '**Verdict:** You are on track for entry-level analytics roles, with verified strength in Excel (85%) and clear room to raise SQL (45%) and Statistics (40%) before high-stakes interviews.\n\n**What to prepare first:** Focus the next 7 days on SQL LEFT/INNER JOINs and GROUP BY problems, followed by core summary statistics.\n\n**Honest limits:** A 10-question diagnostic is a useful baseline check, not an official employer certification.',
      },
    ],
    readiness_history: [
      { date: isoOffset(18), score: 38, verifiedScore: 34, label: 'Start' },
      { date: isoOffset(12), score: 45, verifiedScore: 43, label: 'Quiz 1' },
      { date: isoOffset(7), score: 52, verifiedScore: 50, label: 'Mock 1' },
      { date: isoOffset(3), score: 57, verifiedScore: 54, label: 'Skills Check' },
      { date: isoOffset(0), score: 61, verifiedScore: 57, label: 'Latest' },
    ],
    selected_path_id: 'demo-p1',
    compared_path_ids: ['demo-p1', 'demo-p2', 'demo-p3'],
    explorer_profile: {
      qualification: 'B.Com (Final Year)',
      interests: 'Working with numbers, finding patterns in business data, clear structured work',
      skills: 'Excel (pivot tables, VLOOKUP), basic Python, beginner SQL',
      location: 'Pune, Maharashtra, India',
      budget: 'Low',
      timeAvailable: 'Full-time for 3-6 months',
      constraints: 'Needs remote or Pune-based options; cannot afford expensive private bootcamps',
    },
    explorer: {
      date: isoOffset(0),
      paths: [
        {
          id: 'demo-p1',
          category: 'private jobs',
          title: 'Junior Data / MIS Analyst',
          why_fit: 'Directly combines your B.Com financial numeracy with your existing Excel strengths.',
          eligibility: 'Typical: Any graduate with spreadsheet and SQL basics; verify on employer postings.',
          cost: 'Low (free public datasets and open SQL practice tools)',
          timeline: '2 to 4 months of focused portfolio and SQL preparation',
          risks: 'Entry-level postings receive high application volumes without portfolio proof.',
          backup: 'Operations Coordinator or Financial Reporting Associate',
          first_step: 'Complete the SQL & Excel Skills Check and publish one clean sales analysis project this month.',
          readiness: 64,
          readiness_note: 'Strong Excel base; SQL joins and statistics need focused practice.',
          gaps: ['SQL Joins & Aggregations', 'Applied Statistics'],
          verify_where: 'Company career pages and official graduate hiring portals',
        },
        {
          id: 'demo-p2',
          category: 'government exams and jobs',
          title: 'SSC CGL / Statistical Investigator & Banking Clerical Exams',
          why_fit: 'Rewards disciplined quantitative aptitude and structured commerce background with low application fees.',
          eligibility: 'Typical: Recognized bachelor’s degree and age limits per notification; verify officially.',
          cost: 'Very low (exam fee + standard NCERT/reference books)',
          timeline: '6 to 12 months per exam cycle',
          risks: 'High competition and multi-stage timelines; avoid putting 100% of career plans on one exam cycle.',
          backup: 'State public sector clerical roles or private finance/MIS roles',
          first_step: 'Check the latest official SSC / IBPS calendar and syllabus before committing.',
          readiness: 48,
          readiness_note: 'Quantitative foundation helps, but timed speed across reasoning and GA needs structured drills.',
          gaps: ['Timed Quantitative Speed', 'General Awareness'],
          verify_where: 'ssc.gov.in and ibps.in official notifications',
        },
        {
          id: 'demo-p3',
          category: 'skill certificates and apprenticeships',
          title: 'NATS / NAPS Paid Data & Finance Apprenticeship',
          why_fit: 'Provides real workplace experience and stipend without paying bootcamp tuition.',
          eligibility: 'Typical: Recent graduates registered on national apprenticeship portals; verify officially.',
          cost: 'Free registration on official government portals',
          timeline: '1 to 3 months to apply and onboard for a 6–12 month placement',
          risks: 'Stipends vary widely and conversion to full-time depends on performance.',
          backup: 'Part-time bookkeeping or MIS internship with a local SME',
          first_step: 'Verify your degree eligibility and create a profile on the official NATS portal this month.',
          readiness: 72,
          readiness_note: 'Your Excel skills already meet many entry apprenticeship requirements.',
          gaps: ['Structured Resume', 'Interview Clarity'],
          verify_where: 'nats.education.gov.in (verify current portal URL via Google Search)',
        },
        {
          id: 'demo-p4',
          category: 'higher studies and scholarships',
          title: 'Public University M.Sc. Statistics / M.Com Analytics with Merit Scholarship',
          why_fit: 'Deepens quantitative credentials at public-university fees while opening academic and analytics tracks.',
          eligibility: 'Typical: Entrance test (e.g., CUET-PG) and minimum undergraduate marks; verify officially.',
          cost: 'Low to moderate at public universities; check state/central scholarship portals',
          timeline: '1 to 2 years full-time study',
          risks: 'Delays full-time earnings; check syllabus prerequisites for non-math graduates carefully.',
          backup: 'Online accredited diploma while working part-time',
          first_step: 'Verify CUET-PG eligibility rules for B.Com graduates on the official NTA site.',
          readiness: 42,
          readiness_note: 'Requires dedicated preparation in undergraduate mathematics and statistics.',
          gaps: ['Calculus & Probability Foundations', 'Entrance Exam Practice'],
          verify_where: 'Official NTA / CUET-PG and National Scholarship Portal',
        },
        {
          id: 'demo-p5',
          category: 'freelancing and entrepreneurship',
          title: 'Small-Business Spreadsheet & GST Reporting Freelancer',
          why_fit: 'Turns your current B.Com + Excel skills into immediate local income without relocation.',
          eligibility: 'No formal exam; relies on demonstrable sample templates and client trust.',
          cost: 'Very low (existing laptop and free spreadsheet tools)',
          timeline: '1 to 2 months to build 3 sample templates and pitch local businesses',
          risks: 'Irregular early income and client acquisition effort.',
          backup: 'Join a local chartered accountancy or bookkeeping firm',
          first_step: 'Create 2 anonymized inventory & cash-flow tracker templates for local retailers this month.',
          readiness: 74,
          readiness_note: 'Closest to your existing Excel and accounting knowledge.',
          gaps: ['Client Scoping', 'Template Documentation'],
          verify_where: 'Local business chambers and official GST compliance guides',
        },
        {
          id: 'demo-p6',
          category: 'transferable skill roles',
          title: 'Revenue Operations / Pricing Support Associate',
          why_fit: 'Uses your commercial awareness and spreadsheet logic in a less crowded hiring pool than generic "Data Analyst" listings.',
          eligibility: 'Typical: Graduate with strong spreadsheet hygiene and communication; verify on employer postings.',
          cost: 'Low',
          timeline: '2 to 3 months',
          risks: 'Role titles vary across companies (RevOps, Sales Ops, Commercial Analyst).',
          backup: 'Customer Success Operations or Finance Ops',
          first_step: 'Practise explaining a pricing or margin spreadsheet clearly in Voice Interview mode.',
          readiness: 68,
          readiness_note: 'Your commerce context is a real differentiator here.',
          gaps: ['CRM Data Basics', 'Stakeholder Communication'],
          verify_where: 'Official employer job boards',
        },
        {
          id: 'demo-p7',
          category: 'study or work abroad',
          title: 'Fully Funded Public Master’s in Europe (e.g., Germany DAAD Track)',
          why_fit: 'Public universities in several European countries charge low or zero tuition for strong applicants.',
          eligibility: 'Typical: Relevant bachelor credits (ECTS match), language proof, and blocked account/scholarship; verify officially.',
          cost: 'Moderate upfront (language test, visa, living-cost proof unless scholarship covers it)',
          timeline: '12 to 18 months planning horizon',
          risks: 'Credit-recognition rules for 3-year B.Com degrees can be strict; verify before paying test fees.',
          backup: 'Gain 1–2 years of domestic analytics experience first, then apply with a stronger profile',
          first_step: 'Check whether your 3-year B.Com meets ECTS prerequisites on the official DAAD database.',
          readiness: 30,
          readiness_note: 'Longer-term option that requires credit checks, language tests, and scholarship planning.',
          gaps: ['Degree Credit Verification', 'IELTS / Language Prep', 'Scholarship Deadlines'],
          verify_where: 'Official DAAD database and university admissions pages',
        },
      ],
    },
    library: [
      {
        id: 'lib-demo-1',
        name: 'SQL_Joins_Quick_Notes.txt',
        text: 'INNER JOIN returns only rows with matching keys in both tables. LEFT JOIN keeps all rows from the left table and fills unmatched right columns with NULL. Use WHERE before grouping and HAVING to filter aggregated groups.',
        added: isoOffset(1),
      },
    ],
    messages: [
      {
        id: 'demo-m1',
        role: 'assistant',
        content:
          `${welcomeBackPrefix} Your evidence-based readiness for **Junior Data Analyst** is currently tracked across your Skills Check, quizzes, mock papers, and interviews. Take a Rapid Quiz on **SQL Queries & Joins** or explore alternative routes in **Path Explorer**.`,
      },
    ],
  };
}
