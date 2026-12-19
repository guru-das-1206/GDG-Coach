import type { ExploredPath, SkillCheckQuestion, StudentData, SyllabusSubject } from '../types';

export interface OfflineSkillsCheckDeck {
  id: string;
  label: string;
  audience: string;
  areas: string[];
  questions: SkillCheckQuestion[];
}

export interface OfflineInterviewDeck {
  id: string;
  label: string;
  audience: string;
  description: string;
  questions: Array<{
    round: 'HR / behavioural' | 'subject / technical';
    question: string;
    keyPoints: string[];
    modelAnswer: string;
    coachTip: string;
  }>;
}

export interface WorkedDoubtExample {
  id: string;
  subject: string;
  level: string;
  question: string;
  hint: string;
  steps: string[];
  solution: string;
}

export interface OfflineSkillProject {
  id: string;
  skill: string;
  audience: string;
  title: string;
  why: string;
  tools: Array<{ name: string; how_to_use: string }>;
  steps: string[];
  deliverable: string;
  vivaQuestions: string[];
}

export interface MultiSubjectStarterSyllabus {
  id: string;
  label: string;
  audience: string;
  exam: string;
  subjects: SyllabusSubject[];
}

export interface StarterPathBlueprint {
  id: 'high_school' | 'college' | 'career_exam';
  label: string;
  subtitle: string;
  qualification: string;
  interests: string;
  skills: string;
  location: string;
  budget: string;
  timeAvailable: string;
  constraints: string;
  paths: ExploredPath[];
}

export const COACH_SUBJECT_STARTERS: Array<{
  subject: string;
  stage: 'High School' | 'All Stages';
  prompt: string;
}> = [
  {
    subject: 'Mathematics',
    stage: 'High School',
    prompt: 'I am a high school student struggling with quadratic equations and trigonometry identities. Explain the core idea simply and give me 2 quick practice problems.',
  },
  {
    subject: 'Physics',
    stage: 'High School',
    prompt: 'Explain Newton’s laws of motion and free-body diagrams step by step with an everyday example, then ask me 1 check question.',
  },
  {
    subject: 'Chemistry',
    stage: 'High School',
    prompt: 'Help me understand balancing chemical equations and mole concept calculations without memorizing blindly.',
  },
  {
    subject: 'Biology',
    stage: 'High School',
    prompt: 'Break down photosynthesis vs. cellular respiration clearly for high school exams and give me a quick memory check.',
  },
  {
    subject: 'Computer Science',
    stage: 'All Stages',
    prompt: 'Teach me loops, functions, and basic problem-solving patterns in Python starting from beginner level.',
  },
  {
    subject: 'Stream & Future Plan',
    stage: 'High School',
    prompt: 'I am in high school (Class 9–12) and confused between Science, Commerce, and Humanities/Diploma tracks. Help me compare options honestly.',
  },
];

export const DOUBT_SUBJECT_OPTIONS = [
  'Auto (Active Goal)',
  'Mathematics (High School / Foundation)',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science & Coding',
  'English & Writing',
  'Accountancy & Economics',
  'History & Social Studies',
  'Quantitative Aptitude & SQL',
] as const;

export const OFFLINE_SKILLS_CHECKS: OfflineSkillsCheckDeck[] = [
  {
    id: 'hs-stem-foundation',
    label: 'High School Foundation (Maths, Physics, Chemistry & Logic)',
    audience: 'Grades 9–12 / Junior Students',
    areas: ['Algebra & Functions', 'Physics Mechanics', 'Chemistry Basics', 'Scientific Reasoning'],
    questions: [
      {
        area: 'Algebra & Functions',
        difficulty: 'easy',
        question: 'If 3x - 7 = 11, what is the value of x?',
        options: ['A) 4', 'B) 6', 'C) 8', 'D) 18'],
        answer: 'B',
        explanation: 'Add 7 to both sides to get 3x = 18, then divide by 3 to get x = 6.',
      },
      {
        area: 'Algebra & Functions',
        difficulty: 'medium',
        question: 'What is the discriminant (b^2 - 4ac) of x^2 - 6x + 9 = 0, and what does it tell you about its roots?',
        options: [
          'A) 0 — one repeated real root',
          'B) 36 — two distinct real roots',
          'C) -36 — no real roots',
          'D) 9 — two irrational roots',
        ],
        answer: 'A',
        explanation: '(-6)^2 - 4(1)(9) = 36 - 36 = 0, which means the quadratic has one repeated real root (x = 3).',
      },
      {
        area: 'Physics Mechanics',
        difficulty: 'easy',
        question: 'A 4 kg box accelerates at 3 m/s^2 across a frictionless surface. What net force acts on it?',
        options: ['A) 1.33 N', 'B) 7 N', 'C) 12 N', 'D) 36 N'],
        answer: 'C',
        explanation: 'By Newton’s second law, F = m × a = 4 kg × 3 m/s^2 = 12 N.',
      },
      {
        area: 'Physics Mechanics',
        difficulty: 'hard',
        question: 'A ball is thrown straight upward at 20 m/s (take g = 10 m/s^2). How long does it take to reach maximum height?',
        options: ['A) 1 s', 'B) 2 s', 'C) 4 s', 'D) 20 s'],
        answer: 'B',
        explanation: 'At maximum height v = 0. Using v = u - g t gives 0 = 20 - 10t, so t = 2 seconds.',
      },
      {
        area: 'Chemistry Basics',
        difficulty: 'easy',
        question: 'Which subatomic particle determines the atomic number (identity) of an element?',
        options: ['A) Neutron', 'B) Proton', 'C) Valence electron', 'D) Photon'],
        answer: 'B',
        explanation: 'The number of protons in the nucleus defines the atomic number and identity of an element.',
      },
      {
        area: 'Chemistry Basics',
        difficulty: 'medium',
        question: 'When an aqueous solution has a pH of 3, how does its acidity compare to pure water (pH 7)?',
        options: [
          'A) It is basic rather than acidic',
          'B) It is strongly acidic with much higher H+ ion concentration',
          'C) It has equal H+ and OH- concentrations',
          'D) It is only 4 times more acidic',
        ],
        answer: 'B',
        explanation: 'pH is logarithmic: pH 3 has 10^4 (10,000) times higher H+ concentration than neutral water at pH 7.',
      },
      {
        area: 'Scientific Reasoning',
        difficulty: 'medium',
        question: 'In a fair school lab experiment testing how light affects plant growth, what should you keep constant?',
        options: [
          'A) Only the plant species',
          'B) Water, soil type, temperature, and plant species (changing only light)',
          'C) Nothing — change light and water together to save time',
          'D) Only the final ruler measurement',
        ],
        answer: 'B',
        explanation: 'Controlled experiments change one independent variable (light) while holding other factors constant.',
      },
      {
        area: 'Scientific Reasoning',
        difficulty: 'hard',
        question: 'If a study shows ice-cream sales and sunburns rise together in July, what is the strongest scientific conclusion?',
        options: [
          'A) Ice cream causes sunburns',
          'B) Sunburns cause people to buy ice cream',
          'C) A third variable (warm sunny weather) likely drives both',
          'D) Both measurements are invalid',
        ],
        answer: 'C',
        explanation: 'Correlation does not prove causation; a confounding variable (summer heat/sunshine) explains both trends.',
      },
    ],
  },
  {
    id: 'data-analytics-check',
    label: 'Data Analytics & SQL Diagnostic',
    audience: 'College / Junior Analysts',
    areas: ['SQL Queries & Joins', 'Descriptive Statistics', 'Excel & Spreadsheets', 'Data Visualization'],
    questions: [
      {
        area: 'SQL Queries & Joins',
        difficulty: 'easy',
        question: 'Which clause filters individual rows BEFORE aggregation happens in SQL?',
        options: ['A) HAVING', 'B) WHERE', 'C) ORDER BY', 'D) LIMIT'],
        answer: 'B',
        explanation: 'WHERE filters raw rows before GROUP BY; HAVING filters aggregated groups afterward.',
      },
      {
        area: 'SQL Queries & Joins',
        difficulty: 'hard',
        question: 'What happens if you place a filter `right_table.status = "active"` in the WHERE clause of a LEFT JOIN?',
        options: [
          'A) It keeps unmatched left rows as NULL',
          'B) It silently turns the LEFT JOIN into an INNER JOIN by dropping NULL rows',
          'C) It duplicates all rows',
          'D) SQL throws a syntax error',
        ],
        answer: 'B',
        explanation: 'Filtering a right-table column in WHERE eliminates rows where the right table is NULL; move it to the ON clause to preserve unmatched left rows.',
      },
      {
        area: 'Descriptive Statistics',
        difficulty: 'easy',
        question: 'Which metric is least distorted by a single extreme outlier in house prices?',
        options: ['A) Mean', 'B) Median', 'C) Range', 'D) Variance'],
        answer: 'B',
        explanation: 'Median uses the middle rank rather than summing extreme values.',
      },
      {
        area: 'Descriptive Statistics',
        difficulty: 'medium',
        question: 'If a dataset has mean 50 and standard deviation 0, what must be true?',
        options: [
          'A) Every value in the dataset is exactly 50',
          'B) Half the values are 0 and half are 100',
          'C) The dataset is skewed right',
          'D) The median must be 0',
        ],
        answer: 'A',
        explanation: 'Zero spread means zero deviation from the mean — all observations equal 50.',
      },
      {
        area: 'Excel & Spreadsheets',
        difficulty: 'easy',
        question: 'Which spreadsheet tool summarizes thousands of transaction rows by region and month without writing formulas?',
        options: ['A) Text to Columns', 'B) Pivot Table', 'C) Goal Seek', 'D) Freeze Panes'],
        answer: 'B',
        explanation: 'Pivot Tables group, sum, and cross-tabulate large tables dynamically.',
      },
      {
        area: 'Excel & Spreadsheets',
        difficulty: 'medium',
        question: 'Why does `VLOOKUP(A2, $D$2:$F$100, 3, FALSE)` use `FALSE` as the fourth argument?',
        options: [
          'A) To sort the table automatically',
          'B) To require an exact match instead of an approximate match',
          'C) To return errors as zero',
          'D) To search right-to-left',
        ],
        answer: 'B',
        explanation: 'FALSE (or 0) enforces exact match lookup so unsorted IDs do not match wrong neighbors.',
      },
      {
        area: 'Data Visualization',
        difficulty: 'medium',
        question: 'Which chart best compares monthly revenue trends across 18 consecutive months?',
        options: ['A) 18-slice pie chart', 'B) Line chart', 'C) Single KPI card', 'D) Radar chart'],
        answer: 'B',
        explanation: 'Line charts clearly highlight continuous time-series direction, seasonality, and inflection points.',
      },
      {
        area: 'Data Visualization',
        difficulty: 'hard',
        question: 'Why is starting a bar chart y-axis at 95 instead of 0 usually misleading?',
        options: [
          'A) Bar lengths encode magnitude relative to zero, so truncation exaggerates tiny differences',
          'B) Spreadsheets cannot draw bars starting at 95',
          'C) It hides the x-axis labels',
          'D) Only pie charts need a zero baseline',
        ],
        answer: 'A',
        explanation: 'Readers compare bar heights visually; a non-zero baseline distorts the perceived ratio between values.',
      },
    ],
  },
  {
    id: 'cse-coding-check',
    label: 'Computer Science & Problem Solving Diagnostic',
    audience: 'High School CS / Engineering Students',
    areas: ['Algorithms & Complexity', 'Data Structures', 'Databases & Web', 'Operating Systems'],
    questions: [
      {
        area: 'Algorithms & Complexity',
        difficulty: 'easy',
        question: 'What is the time complexity of binary search on a sorted array of n elements?',
        options: ['A) O(1)', 'B) O(log n)', 'C) O(n)', 'D) O(n^2)'],
        answer: 'B',
        explanation: 'Binary search halves the remaining search space at every step, giving O(log n) worst-case time.',
      },
      {
        area: 'Algorithms & Complexity',
        difficulty: 'hard',
        question: 'Which sorting algorithm guarantees O(n log n) worst-case time complexity without depending on pivot luck?',
        options: ['A) Insertion Sort', 'B) Bubble Sort', 'C) Merge Sort', 'D) Standard Quicksort'],
        answer: 'C',
        explanation: 'Merge Sort always splits evenly and merges in linear time, guaranteeing O(n log n) worst-case performance.',
      },
      {
        area: 'Data Structures',
        difficulty: 'easy',
        question: 'Which data structure follows Last-In, First-Out (LIFO) order and powers function call frames?',
        options: ['A) Queue', 'B) Stack', 'C) Hash Table', 'D) Min-Heap'],
        answer: 'B',
        explanation: 'A stack pushes and pops from the same top end (LIFO).',
      },
      {
        area: 'Data Structures',
        difficulty: 'medium',
        question: 'What is the average-case lookup time of a well-sized hash table?',
        options: ['A) O(1)', 'B) O(log n)', 'C) O(n)', 'D) O(n log n)'],
        answer: 'A',
        explanation: 'Hashing maps keys directly to buckets in O(1) expected time.',
      },
      {
        area: 'Databases & Web',
        difficulty: 'medium',
        question: 'Which HTTP status code indicates a resource could not be found at the requested endpoint?',
        options: ['A) 200', 'B) 301', 'C) 404', 'D) 500'],
        answer: 'C',
        explanation: '404 Not Found means the server reached no matching route or resource.',
      },
      {
        area: 'Databases & Web',
        difficulty: 'medium',
        question: 'Why should backend queries use parameterized statements instead of string concatenation with user input?',
        options: [
          'A) To prevent SQL injection attacks',
          'B) To eliminate database indexes',
          'C) To avoid needing primary keys',
          'D) To make JSON responses larger',
        ],
        answer: 'A',
        explanation: 'Parameterized queries separate SQL syntax from untrusted data values, blocking SQL injection.',
      },
      {
        area: 'Operating Systems',
        difficulty: 'easy',
        question: 'What is a deadlock in concurrent computing?',
        options: [
          'A) A syntax error at compile time',
          'B) Two or more processes waiting forever for resources held by each other',
          'C) Running out of disk space',
          'D) A finished thread returning 0',
        ],
        answer: 'B',
        explanation: 'Circular waiting for exclusive locks leaves all involved processes unable to proceed.',
      },
      {
        area: 'Operating Systems',
        difficulty: 'hard',
        question: 'What is the key difference between a process and a thread?',
        options: [
          'A) Threads within the same process share address space; separate processes have isolated memory',
          'B) Processes cannot run on multi-core CPUs',
          'C) Threads each have a separate operating system kernel',
          'D) Processes do not have a call stack',
        ],
        answer: 'A',
        explanation: 'Threads share heap/code within their parent process while keeping independent stacks and registers.',
      },
    ],
  },
];

export const OFFLINE_INTERVIEW_DECKS: OfflineInterviewDeck[] = [
  {
    id: 'hs-scholarship-admissions',
    label: 'High School Admissions & Scholarship Interview',
    audience: 'High School (Grades 9–12)',
    description: 'Practise introducing yourself, explaining your favourite school subject, and talking honestly about academic goals.',
    questions: [
      {
        round: 'HR / behavioural',
        question: 'Tell me about yourself, which school subjects you enjoy most, and what future path you are curious about exploring.',
        keyPoints: ['current grade & school interests', 'one favourite subject with a specific reason', 'one realistic goal or curiosity'],
        modelAnswer: 'I am a Class 11 student focusing on Physics and Mathematics. I enjoy solving mechanics problems because they connect formulas to real motion. Over the next two years, I want to build strong fundamentals for engineering or applied science scholarships.',
        coachTip: 'Keep your introduction to 45–60 seconds: grade, favourite subject + why, and one clear goal.',
      },
      {
        round: 'subject / technical',
        question: 'Pick one challenging topic you struggled with in school recently. How did you work through it step by step?',
        keyPoints: ['specific topic named', 'concrete study strategy used', 'measurable improvement or lesson learned'],
        modelAnswer: 'I initially lost marks in trigonometry identities because I tried to memorize every formula. I switched to deriving them from sin^2 + cos^2 = 1 and solving five mixed problems daily, which lifted my chapter test score from 55% to 82%.',
        coachTip: 'Admissions panels love honest learning stories—show the exact method you changed, not just "I studied harder."',
      },
      {
        round: 'HR / behavioural',
        question: 'How do you balance school exams, homework, and preparing for competitive entrance tests or personal projects?',
        keyPoints: ['daily schedule or weekly routine', 'prioritizing weak chapters', 'rest or consistency habit'],
        modelAnswer: 'I align entrance-test practice with the same chapters taught in school each week, spend 30 focused minutes revising my mistake notebook after dinner, and reserve Sundays for timed practice papers.',
        coachTip: 'Mention a repeatable weekly system rather than extreme 14-hour study claims.',
      },
      {
        round: 'subject / technical',
        question: 'If you had one weekend to build a small project or presentation in your favourite subject, what would you create and why?',
        keyPoints: ['concrete mini-project idea', 'free tools or textbook data used', 'what someone would learn from it'],
        modelAnswer: 'I would build a clean spreadsheet and visual lab guide comparing projectile motion angles using school physics equations so junior students can see why 45 degrees maximizes range without air resistance.',
        coachTip: 'Pick a project small enough to finish in 48 hours and explain who benefits from it.',
      },
    ],
  },
  {
    id: 'junior-tech-analytics',
    label: 'Junior Tech & Data Analyst Interview',
    audience: 'College & Entry-Level Roles',
    description: 'Alternates HR framing and practical SQL, statistics, and debugging questions with instant rubric feedback.',
    questions: [
      {
        round: 'HR / behavioural',
        question: 'Walk me through one project or assignment where you used data or code to solve a real problem.',
        keyPoints: ['clear problem statement', 'specific tool or technique', 'concrete outcome or insight'],
        modelAnswer: 'In my college analytics project, I cleaned 12,000 retail rows in Excel and wrote SQL GROUP BY queries to spot high-return SKUs. Presenting the top five loss-making categories helped our team propose a clear packaging fix.',
        coachTip: 'Follow Situation → Action → Measurable Result in under 90 seconds.',
      },
      {
        round: 'subject / technical',
        question: 'Explain the difference between INNER JOIN and LEFT JOIN, and give a real case where choosing the wrong one breaks a report.',
        keyPoints: ['INNER keeps only matched keys', 'LEFT keeps all left rows with NULLs on right', 'concrete example of dropped records'],
        modelAnswer: 'INNER JOIN returns only rows matching in both tables, while LEFT JOIN keeps every row from the left table and fills unmatched right columns with NULL. If you INNER JOIN Customers with Orders to find inactive customers, you accidentally drop every customer with zero orders.',
        coachTip: 'Always pair a definition with one real failure scenario—interviewers remember concrete examples.',
      },
      {
        round: 'HR / behavioural',
        question: 'Tell me about a time you discovered a mistake in your own analysis or code before submitting it.',
        keyPoints: ['how you spotted the mistake', 'no blaming others', 'verification habit added afterward'],
        modelAnswer: 'While reconciling monthly sales totals, my pivot table was 18% lower than the ledger because some amounts were stored as text. I fixed the type conversion and added a row-count and sum reconciliation check to every sheet I build.',
        coachTip: 'Owning a bug and describing the checklist you added shows real maturity.',
      },
      {
        round: 'subject / technical',
        question: 'A stakeholder says average customer spending jumped 30% this month. What two quick checks would you run before agreeing?',
        keyPoints: ['check for outliers / compare median vs mean', 'check sample size / duplicates / refunds'],
        modelAnswer: 'First, I would compare the median against the mean to see if one or two unusually large orders skewed the average. Second, I would check for duplicate transaction rows, seasonal promotions, or missing refund deductions.',
        coachTip: 'Great analysts pause to verify data quality and distribution before accepting a headline average.',
      },
    ],
  },
  {
    id: 'core-hr-behavioural',
    label: 'Core HR & Campus Placement Round',
    audience: 'All Students & Freshers',
    description: 'High-frequency campus placement and apprenticeship HR questions you can dictate and refine at zero AI quota.',
    questions: [
      {
        round: 'HR / behavioural',
        question: 'Why are you interested in this field, and what concrete proof shows you have started preparing for it?',
        keyPoints: ['specific motivation', 'evidence like projects, scores, or coursework', 'realistic next step'],
        modelAnswer: 'I enjoy structured problem solving and have spent the last two months verifying my core concepts through timed mock papers, daily quizzes, and a small portfolio project I can walk through step by step.',
        coachTip: 'Back every enthusiasm claim with one verifiable artifact (project, mock score, or lab work).',
      },
      {
        round: 'HR / behavioural',
        question: 'What is one honest skill gap you are actively working on right now?',
        keyPoints: ['genuine non-cliche gap', 'concrete weekly practice action', 'early progress'],
        modelAnswer: 'I used to rush through timed numerical problems and make sign errors. I now keep a mistake log after every practice paper and reserve the last three minutes strictly for re-checking calculations.',
        coachTip: 'Avoid fake weaknesses like "I work too hard." Name a real, fixable skill and your exact practice habit.',
      },
      {
        round: 'HR / behavioural',
        question: 'Describe a time a teammate disagreed with your approach on a group project. How did you resolve it?',
        keyPoints: ['listened to their view', 'tested or compared objectively', 'shared outcome'],
        modelAnswer: 'My teammate preferred a faster visual layout while I wanted more detailed tables. We sketched both for two classmates to test clarity, combined the clean summary visual with an appendix table, and finished a day early.',
        coachTip: 'Show that you resolve disagreements with evidence and user testing rather than ego.',
      },
      {
        round: 'HR / behavioural',
        question: 'Where do you see yourself in the next 12 to 18 months if you keep building steadily?',
        keyPoints: ['grounded near-term milestone', 'continuous skill depth', 'openness to mentorship'],
        modelAnswer: 'Within 12 to 18 months, I aim to master the core fundamentals of my target track, contribute reliably on real team deliverables, and keep building measurable portfolio proof with mentor feedback.',
        coachTip: 'Focus on competence and contribution in the next 1–2 years rather than vague 10-year titles.',
      },
    ],
  },
];

export const WORKED_DOUBT_EXAMPLES: WorkedDoubtExample[] = [
  {
    id: 'doubt-hs-quadratic',
    subject: 'Mathematics (High School)',
    level: 'Grades 9–12',
    question: 'Solve 2x^2 - 7x + 3 = 0 by factoring (splitting the middle term) and verify both roots.',
    hint: 'Multiply a × c (2 × 3 = 6), then look for two numbers whose product is +6 and whose sum is -7.',
    steps: [
      'Identify a = 2, b = -7, c = 3. Compute a × c = 6.',
      'Find two integers multiplying to +6 and adding to -7: they are -6 and -1.',
      'Rewrite the equation: 2x^2 - 6x - x + 3 = 0.',
      'Factor by grouping: 2x(x - 3) - 1(x - 3) = 0 → (2x - 1)(x - 3) = 0.',
    ],
    solution: 'Setting each factor to 0 gives x = 1/2 or x = 3. Check: 2(3)^2 - 7(3) + 3 = 18 - 21 + 3 = 0; 2(1/4) - 7/2 + 3 = 0.5 - 3.5 + 3 = 0.',
  },
  {
    id: 'doubt-hs-physics-kinematics',
    subject: 'Physics (High School)',
    level: 'Grades 9–12',
    question: 'A cyclist starts from rest and accelerates uniformly at 2 m/s^2 for 6 seconds. Find the final velocity and total distance covered.',
    hint: 'List known variables first: u = 0 m/s, a = 2 m/s^2, t = 6 s. Pick v = u + at and s = ut + (1/2)at^2.',
    steps: [
      'Write known values with units: initial velocity u = 0 m/s, acceleration a = 2 m/s^2, time t = 6 s.',
      'Final velocity: v = u + at = 0 + (2)(6) = 12 m/s.',
      'Distance: s = ut + (1/2)at^2 = 0 + 0.5 × 2 × (6)^2 = 36 m.',
    ],
    solution: 'Final velocity v = 12 m/s and total distance s = 36 meters. Sanity check: average velocity is (0 + 12)/2 = 6 m/s, and 6 m/s × 6 s = 36 m.',
  },
  {
    id: 'doubt-hs-chemistry-moles',
    subject: 'Chemistry (High School)',
    level: 'Grades 9–12',
    question: 'How many moles are in 36 grams of water (H2O)? (Atomic masses: H = 1 g/mol, O = 16 g/mol)',
    hint: 'First compute the molar mass of one mole of H2O, then divide given mass by molar mass.',
    steps: [
      'Molar mass of H2O = (2 × 1) + 16 = 18 g/mol.',
      'Use moles = mass / molar mass = 36 g / 18 g/mol.',
      'Result = 2.0 moles of H2O.',
    ],
    solution: '36 g of H2O equals exactly 2 moles (which contains approximately 2 × 6.022 × 10^23 water molecules).',
  },
  {
    id: 'doubt-sql-having',
    subject: 'SQL & Data Analytics',
    level: 'College / Junior',
    question: 'Why does `SELECT dept, COUNT(*) FROM employees WHERE COUNT(*) > 5 GROUP BY dept` throw an error?',
    hint: 'Think about the SQL execution order: does WHERE run before or after GROUP BY?',
    steps: [
      'SQL evaluates FROM → WHERE → GROUP BY → HAVING → SELECT.',
      'WHERE filters individual rows BEFORE groups exist, so aggregate functions like COUNT(*) cannot appear inside WHERE.',
      'Move the aggregate condition into HAVING after GROUP BY.',
    ],
    solution: 'Correct query: `SELECT dept, COUNT(*) AS emp_count FROM employees GROUP BY dept HAVING COUNT(*) > 5;`',
  },
  {
    id: 'doubt-hs-biology-mitosis',
    subject: 'Biology (High School)',
    level: 'Grades 9–12',
    question: 'What is the easiest way to remember the difference between Mitosis and Meiosis for board exams?',
    hint: 'Compare (1) number of daughter cells, (2) chromosome number, and (3) where each happens in the body.',
    steps: [
      'Mitosis ("My-toe-sis" → body/somatic cells like your toe): 1 division → 2 genetically identical diploid (2n) cells for growth and repair.',
      'Meiosis (gametes/sex cells): 2 divisions → 4 genetically unique haploid (n) cells with half the chromosomes for reproduction.',
      'Crossing over (genetic variation) occurs in Prophase I of Meiosis, not Mitosis.',
    ],
    solution: 'Mitosis = 2 identical 2n cells (growth/repair). Meiosis = 4 unique n gametes (sexual reproduction + genetic diversity).',
  },
  {
    id: 'doubt-quant-percent',
    subject: 'Quantitative Aptitude',
    level: 'All Stages',
    question: 'A jacket price rises by 20% and then drops by 20%. Why is the final price NOT back to the original price?',
    hint: 'Test with an easy starting price like 100 and watch which base number each 20% applies to.',
    steps: [
      'Start with price = 100.',
      'After +20% increase: 100 + 20 = 120.',
      'The 20% decrease applies to the NEW base (120): 20% of 120 = 24.',
      'Final price = 120 - 24 = 96 (a net 4% decrease).',
    ],
    solution: 'Final price is 96% of original (net -4%). Successive +x% and -x% always produce a net loss of (x^2 / 100)%.',
  },
];

export const OFFLINE_SKILL_PROJECTS: OfflineSkillProject[] = [
  {
    id: 'proj-hs-study-tracker',
    skill: 'High School Concept Mastery & Visual Notes',
    audience: 'High School (Grades 9–12)',
    title: 'One-Page Exam Formula & Mistake-Log Workbook',
    why: 'High school top scorers convert chapter mistakes into a reusable diagnostic sheet instead of re-reading textbooks passively.',
    tools: [
      { name: 'Google Sheets or LibreOffice Calc (Free)', how_to_use: 'Create columns: Subject, Chapter, Mistake Type (Concept / Formula / Silly), Correct Method, Re-test Score.' },
      { name: 'Notebook or Clean Markdown Doc', how_to_use: 'Write a 1-page derivation sheet for your 2 hardest chapters without copying verbatim.' },
    ],
    steps: [
      'Pick 2 subjects from your syllabus (e.g., Physics & Maths) and collect 10 questions you missed or hesitated on recently.',
      'Classify each mistake into Concept Gap, Formula Slip, or Time Pressure, and write the 2-line fix beside it.',
      'Re-solve all 10 problems blind 24 hours later and record your new accuracy percentage.',
    ],
    deliverable: 'A summary of your 10 logged mistakes, the #1 recurring error pattern you discovered, and your re-test score.',
    vivaQuestions: [
      'Which single mistake category (concept, formula, or careless arithmetic) caused most of your lost marks, and what rule will prevent it in your next exam?',
      'Pick one problem you fixed and explain the core concept behind it in 2–3 plain sentences without looking at notes.',
    ],
  },
  {
    id: 'proj-sql-retail',
    skill: 'SQL Queries & Joins',
    audience: 'College / Junior Analysts',
    title: 'Small-Store Orders & Customer Retention SQL Audit',
    why: 'Entry-level analyst interviews test whether you can write clean JOIN and GROUP BY queries on messy business questions.',
    tools: [
      { name: 'SQLite Online / DB Fiddle (Free browser SQL)', how_to_use: 'Create two tiny tables: customers(id, name, city) and orders(id, customer_id, amount, order_date).' },
    ],
    steps: [
      'Insert 8 sample customers (including 2 with zero orders) and 15 sample orders across 3 cities.',
      'Write 3 queries: (a) total revenue per city, (b) customers with ZERO orders using LEFT JOIN + IS NULL, (c) top 3 customers by spend.',
      'Double-check totals by comparing SUM(orders.amount) against your grouped city sums.',
    ],
    deliverable: 'Paste your 3 SQL queries and a 3-bullet summary of the insights and reconciliation check.',
    vivaQuestions: [
      'Why did you use LEFT JOIN instead of INNER JOIN to find customers with zero orders?',
      'If a customer placed 3 orders, how would you find only customers whose total spend exceeds 5,000 — WHERE or HAVING, and why?',
    ],
  },
  {
    id: 'proj-web-portfolio',
    skill: 'HTML, CSS & Responsive Layout',
    audience: 'High School CS / Web Learners',
    title: 'Accessible 1-Page Student Project Showcase',
    why: 'Having one live, clean, accessible page beats listing "HTML/CSS" as an unverified claim on a resume or scholarship application.',
    tools: [
      { name: 'CodePen or VS Code (Free)', how_to_use: 'Build a semantic HTML page with <header>, <main>, <section>, and responsive CSS Flexbox/Grid.' },
    ],
    steps: [
      'Create a clean 1-page profile showing your name, learning goal, 2 school/college projects, and a contact section.',
      'Test responsive layout at both mobile (390px) and desktop (1280px) widths with zero horizontal overflow.',
      'Verify keyboard tab navigation and descriptive alt text on every visual element.',
    ],
    deliverable: 'Describe your semantic HTML sections, how you made the layout responsive, and one accessibility fix you made.',
    vivaQuestions: [
      'Why is using a native <button> or <a href> better than a clickable <div> for keyboard and screen-reader users?',
      'Which CSS layout tool (Flexbox or Grid) did you use for your project cards and why?',
    ],
  },
  {
    id: 'proj-python-cli',
    skill: 'Python Problem Solving',
    audience: 'High School & College CS',
    title: 'Subject Marks & Study-Hour Analyzer Script',
    why: 'Writing a clean script that parses real numbers and avoids edge-case crashes proves genuine coding fundamentals.',
    tools: [
      { name: 'Python 3 / Replit / Programiz Online (Free)', how_to_use: 'Write a 40-line script using dictionaries, functions, and clean input validation.' },
    ],
    steps: [
      'Store a dictionary of 4–5 subjects with recent test scores and weekly study hours.',
      'Write functions to compute overall average, detect subjects below 70%, and suggest the top priority subject.',
      'Add input checks so empty lists or out-of-range marks (negative or >100) do not crash the program.',
    ],
    deliverable: 'Share your function structure, sample output, and the edge cases you guarded against.',
    vivaQuestions: [
      'How does your script behave if a subject has 0 recorded test scores (preventing ZeroDivisionError)?',
      'Why did you break the logic into separate functions instead of putting everything in one loop?',
    ],
  },
];

export const STARTER_MULTI_SUBJECT_SYLLABI: MultiSubjectStarterSyllabus[] = [
  {
    id: 'hs-pcm-boards',
    label: 'High School Science (Physics + Chemistry + Maths)',
    audience: 'Grades 10–12 Boards / STEM',
    exam: 'High School Science Multi-Subject Track (Class 10–12)',
    subjects: [
      {
        subject: 'Physics',
        exam: 'High School Science Track',
        units: [
          { unit: 'Kinematics & Laws of Motion', topics: ['Equations of motion', 'Newton’s laws', 'Friction & circular motion'] },
          { unit: 'Work, Energy & Electricity', topics: ['Work-energy theorem', 'Ohm’s law', 'Series & parallel circuits'] },
          { unit: 'Optics & Waves', topics: ['Reflection & refraction', 'Lens formula', 'Sound waves'] },
        ],
        books: 'NCERT / Standard State Board Physics Textbooks & Exemplar Problems (verify latest board syllabus).',
        sources: [],
        status: 'verified',
        note: 'Starter multi-subject High School Physics outline (0 AI quota).',
      },
      {
        subject: 'Chemistry',
        exam: 'High School Science Track',
        units: [
          { unit: 'Atomic Structure & Mole Concept', topics: ['Atomic models', 'Molar mass', 'Stoichiometry'] },
          { unit: 'Chemical Bonding & Acids/Bases', topics: ['Ionic vs covalent bonds', 'pH scale', 'Neutralization reactions'] },
          { unit: 'Organic Chemistry Foundations', topics: ['Hydrocarbons', 'Functional groups', 'IUPAC naming'] },
        ],
        books: 'NCERT / Standard Board Chemistry Textbooks (verify latest board syllabus).',
        sources: [],
        status: 'verified',
        note: 'Starter multi-subject High School Chemistry outline (0 AI quota).',
      },
      {
        subject: 'Mathematics',
        exam: 'High School Science Track',
        units: [
          { unit: 'Algebra & Quadratic Equations', topics: ['Polynomials', 'Discriminant & roots', 'Arithmetic progressions'] },
          { unit: 'Trigonometry & Coordinate Geometry', topics: ['Trig identities', 'Heights & distances', 'Straight lines'] },
          { unit: 'Probability & Calculus Intro', topics: ['Basic probability', 'Limits & derivatives overview'] },
        ],
        books: 'NCERT / Standard Board Mathematics Textbooks & Exemplar (verify latest board syllabus).',
        sources: [],
        status: 'verified',
        note: 'Starter multi-subject High School Mathematics outline (0 AI quota).',
      },
    ],
  },
  {
    id: 'hs-commerce-boards',
    label: 'High School Commerce (Accountancy + Economics + Business)',
    audience: 'Grades 11–12 Commerce',
    exam: 'High School Commerce Multi-Subject Track',
    subjects: [
      {
        subject: 'Accountancy',
        exam: 'High School Commerce Track',
        units: [
          { unit: 'Accounting Equation & Journal Entries', topics: ['Double-entry rules', 'Ledger posting', 'Trial balance'] },
          { unit: 'Financial Statements', topics: ['Trading & P&L account', 'Balance sheet', 'Depreciation basics'] },
        ],
        books: 'Standard Board Accountancy Textbook (verify latest board syllabus).',
        sources: [],
        status: 'verified',
        note: 'Starter High School Accountancy outline (0 AI quota).',
      },
      {
        subject: 'Economics',
        exam: 'High School Commerce Track',
        units: [
          { unit: 'Microeconomics Foundations', topics: ['Demand & supply', 'Elasticity', 'Market structures'] },
          { unit: 'Macroeconomics & Statistics', topics: ['National income (GDP)', 'Money & banking', 'Mean, median & index numbers'] },
        ],
        books: 'Standard Board Economics Textbook (verify latest board syllabus).',
        sources: [],
        status: 'verified',
        note: 'Starter High School Economics outline (0 AI quota).',
      },
      {
        subject: 'Business Studies',
        exam: 'High School Commerce Track',
        units: [
          { unit: 'Management Principles & Planning', topics: ['Functions of management', 'Business environment', 'Organising'] },
          { unit: 'Marketing & Financial Basics', topics: ['4Ps of marketing', 'Consumer protection', 'Working capital'] },
        ],
        books: 'Standard Board Business Studies Textbook (verify latest board syllabus).',
        sources: [],
        status: 'verified',
        note: 'Starter High School Business Studies outline (0 AI quota).',
      },
    ],
  },
  {
    id: 'analytics-multi-subject',
    label: 'Data Analytics Track (SQL + Statistics + Excel)',
    audience: 'College / Junior Analysts',
    exam: 'Junior Data Analyst Multi-Subject Track',
    subjects: [
      {
        subject: 'SQL & Relational Databases',
        exam: 'Junior Data Analyst Track',
        units: [
          { unit: 'Core Queries & Filtering', topics: ['SELECT, WHERE, ORDER BY', 'GROUP BY & HAVING', 'NULL handling'] },
          { unit: 'Joins & Subqueries', topics: ['INNER / LEFT JOIN', 'Self joins', 'CTEs & window functions'] },
        ],
        books: 'Official PostgreSQL / SQLite tutorials (free online).',
        sources: [],
        status: 'verified',
        note: 'Multi-subject Data Analytics SQL module (0 AI quota).',
      },
      {
        subject: 'Applied Statistics',
        exam: 'Junior Data Analyst Track',
        units: [
          { unit: 'Descriptive Statistics', topics: ['Mean vs median', 'Variance & standard deviation', 'Percentiles'] },
          { unit: 'Correlation & Experiment Basics', topics: ['Correlation vs causation', 'Sampling bias', 'A/B testing intuition'] },
        ],
        books: 'OpenStax Introductory Statistics (free open textbook).',
        sources: [],
        status: 'verified',
        note: 'Multi-subject Data Analytics Statistics module (0 AI quota).',
      },
      {
        subject: 'Excel & Business Reporting',
        exam: 'Junior Data Analyst Track',
        units: [
          { unit: 'Data Cleaning & Lookups', topics: ['TRIM & data types', 'XLOOKUP / VLOOKUP', 'Conditional logic'] },
          { unit: 'Pivot Tables & Charts', topics: ['Cross-tab summaries', 'Trend charts', 'KPI storytelling'] },
        ],
        books: 'Official Microsoft Excel / Google Sheets documentation.',
        sources: [],
        status: 'verified',
        note: 'Multi-subject Data Analytics Excel module (0 AI quota).',
      },
    ],
  },
];

export const STARTER_PATH_BLUEPRINTS: StarterPathBlueprint[] = [
  {
    id: 'high_school',
    label: 'High School (Grades 9–12)',
    subtitle: 'Streams, board mastery, scholarships, entrance foundations & diplomas',
    qualification: 'High School Student (Class 11 Science / Maths)',
    interests: 'Solving math and science puzzles, building small tech or lab projects, keeping future college options open',
    skills: 'High school Algebra, basic Physics & Chemistry, beginner Python/spreadsheets, curious learner',
    location: 'India (or adaptable globally)',
    budget: 'Low',
    timeAvailable: '2–3 hours daily alongside school',
    constraints: 'Balancing school board exams with long-term career discovery',
    paths: [
      {
        id: 'hs-p1',
        category: 'higher studies and scholarships',
        title: 'Engineering & Computer Science Degree Track (JEE / State CET / CUET)',
        why_fit: 'Rewards strong high school Physics and Mathematics while keeping both public-university and scholarship doors open.',
        eligibility: 'Typical: Class 12 with Physics, Chemistry, and Mathematics; verify exact board percentages officially.',
        cost: 'Low at public institutes; check state/central merit scholarships',
        timeline: '1 to 2 years alongside Class 11–12 board exams',
        risks: 'Over-focusing on one ultra-competitive exam can hurt board marks if not balanced.',
        backup: 'B.Sc. Computer Science / Data Science via CUET or State Universities',
        first_step: 'Load the High School Science multi-subject syllabus and take the zero-quota STEM Skills Check today.',
        readiness: 56,
        readiness_note: 'Good curiosity and algebra base; consistent daily physics & timed practice will lift readiness.',
        gaps: ['Timed Mechanics Problems', 'Trigonometry & Calculus Basics'],
        verify_where: 'Official NTA (nta.ac.in), State CET portal, and National Scholarship Portal',
      },
      {
        id: 'hs-p2',
        category: 'higher studies and scholarships',
        title: 'Pure Science & Research Fellowships (IISER / NISER / Olympiad Track)',
        why_fit: 'Ideal if you love understanding why formulas work rather than only chasing corporate engineering placements.',
        eligibility: 'Typical: Class 12 Science + IISER Aptitude Test (IAT) or NEST; verify officially.',
        cost: 'Low at public science institutes with INSPIRE / merit fellowships',
        timeline: '1 to 2 years of conceptual NCERT + Olympiad-style practice',
        risks: 'Requires deeper conceptual clarity across 3–4 science subjects.',
        backup: 'Honours B.Sc. in Physics, Chemistry, Biology, or Mathematics',
        first_step: 'Practise conceptual "why" questions in Doubt Solver using Step-by-Step mode.',
        readiness: 50,
        readiness_note: 'Conceptual curiosity is a strong fit; strengthen multi-subject reasoning.',
        gaps: ['Experimental Design & Reasoning', 'Multi-Subject Concept Synthesis'],
        verify_where: 'Official IISER Admissions (iiseradmission.in) and HBCSE Olympiad portals',
      },
      {
        id: 'hs-p3',
        category: 'skill certificates and apprenticeships',
        title: 'Polytechnic Diploma / Early Applied Tech & Coding Track',
        why_fit: 'Offers hands-on engineering, software, or design skills immediately after Class 10 or 12 without expensive tuition.',
        eligibility: 'Typical: Class 10 or Class 12 pass + state polytechnic entrance; verify officially.',
        cost: 'Very low at government polytechnics',
        timeline: '2 to 3 years diploma with lateral entry option into B.Tech',
        risks: 'Verify institute accreditation and lab quality before enrolling.',
        backup: 'Vocational IT / Electronics certification + open university degree',
        first_step: 'Build one small Python or Web showcase project in Skill Builder this week.',
        readiness: 64,
        readiness_note: 'Practical hands-on projects make you stand out quickly.',
        gaps: ['Portfolio Project Proof', 'Structured Technical Communication'],
        verify_where: 'State Technical Education Board and Skill India / AICTE portals',
      },
      {
        id: 'hs-p4',
        category: 'transferable skill roles',
        title: 'Commerce, Economics & Quantitative Finance Pathway (CUET / CA / IPM)',
        why_fit: 'Combines math comfort with real-world economics, business strategy, and high-growth analytics careers.',
        eligibility: 'Typical: Class 12 from any stream (Maths helps for Economics Honours & IPM); verify officially.',
        cost: 'Low to moderate depending on public university vs. professional exams',
        timeline: '6 to 18 months alongside board exams',
        risks: 'Professional exams (CA/Actuarial) require sustained multi-year discipline.',
        backup: 'B.Com Honours / BBA Analytics with SQL & Excel portfolio',
        first_step: 'Compare this track side-by-side with Engineering in the Compare Goals tab.',
        readiness: 60,
        readiness_note: 'Strong numeracy transfers smoothly into economics and finance.',
        gaps: ['Financial Literacy Basics', 'Quantitative Speed'],
        verify_where: 'Official CUET (NTA), ICAI, and university admission bulletins',
      },
      {
        id: 'hs-p5',
        category: 'study or work abroad',
        title: 'Undergraduate Scholarships & Public Universities Abroad (Early Prep)',
        why_fit: 'Starting in Grades 9–11 gives you enough time to build strong school grades, projects, and fee-waiver/scholarship applications.',
        eligibility: 'Typical: Strong high school transcripts, SAT/IELTS if required, and documented projects; verify per university.',
        cost: 'High without scholarship; focus strictly on need-based / merit-funded programs',
        timeline: '18 to 30 months early planning horizon',
        risks: 'Visa, living expenses, and competitive scholarship pools require a solid domestic backup.',
        backup: 'Top domestic public university followed by a funded Master’s abroad',
        first_step: 'Start documenting 2 school STEM/community projects and maintain steady Class 10–12 marks.',
        readiness: 44,
        readiness_note: 'Early start is your biggest advantage; build verifiable projects and writing clarity.',
        gaps: ['Academic Essay Clarity', 'Documented Independent Projects'],
        verify_where: 'Official university financial aid pages and DAAD / EducationUSA portals',
      },
    ],
  },
  {
    id: 'college',
    label: 'College / Undergrad',
    subtitle: 'Placements, internships, apprenticeships, PG entrances & freelancing',
    qualification: 'Undergraduate Student (B.Tech / B.Sc / B.Com / BA)',
    interests: 'Building practical job-ready skills, internships, and comparing placements vs. higher studies',
    skills: 'Core college coursework, spreadsheets or basic coding, seeking verified project proof',
    location: 'India',
    budget: 'Low',
    timeAvailable: 'Part-time alongside college semesters',
    constraints: 'Needs zero-cost or affordable verified preparation',
    paths: [
      {
        id: 'col-p1',
        category: 'private jobs',
        title: 'Junior Software / Data Analyst Entry Track',
        why_fit: 'Direct skill-based hiring where verified SQL/coding tests and 2 solid projects matter more than expensive coaching.',
        eligibility: 'Typical: Any relevant graduate with verified coding/analytics skills; verify on company career pages.',
        cost: 'Low (free open documentation and practice sets)',
        timeline: '3 to 5 months focused preparation',
        risks: 'Generic resumes without verifiable projects get filtered out early.',
        backup: 'Technical Support, QA Automation, or MIS Operations roles',
        first_step: 'Run the offline Data Analytics or CSE Skills Check to expose real gaps.',
        readiness: 58,
        readiness_note: 'Focus on verifiable hands-on projects and mock interviews.',
        gaps: ['Timed Problem Solving', 'Portfolio Proof'],
        verify_where: 'Official employer campus portals and NATS apprenticeship site',
      },
      {
        id: 'col-p2',
        category: 'skill certificates and apprenticeships',
        title: 'Paid Graduate Apprenticeship (NATS / NAPS)',
        why_fit: 'Earns real workplace experience and stipend straight out of college without paying bootcamp fees.',
        eligibility: 'Typical: Recent diploma or degree graduates registered on official portals; verify officially.',
        cost: 'Free registration',
        timeline: '1 to 3 months to apply for a 6–12 month placement',
        risks: 'Stipend and conversion rates vary by employer.',
        backup: 'Local SME internship + freelance templates',
        first_step: 'Prepare your 4-question HR & Technical interview deck today.',
        readiness: 68,
        readiness_note: 'High accessibility if your resume and basics are crisp.',
        gaps: ['Interview Clarity', 'Practical Project Walkthrough'],
        verify_where: 'Official NATS / NAPS government portals',
      },
      {
        id: 'col-p3',
        category: 'government exams and jobs',
        title: 'GATE / SSC CGL / Banking Officer Track',
        why_fit: 'Structured syllabus-driven exams with transparent selection stages and low application fees.',
        eligibility: 'Typical: Final-year or completed graduate degree; check official notification for age/stream rules.',
        cost: 'Low (exam fees + standard textbooks)',
        timeline: '6 to 12 months structured rotation across subjects',
        risks: 'Long exam cycles require a parallel skill backup.',
        backup: 'Private sector technical/analytics role using the same quantitative base',
        first_step: 'Upload your multi-subject exam syllabus so Madam Shama rotates papers automatically.',
        readiness: 50,
        readiness_note: 'Requires disciplined multi-subject timed mock papers.',
        gaps: ['Speed Under Timer', 'Multi-Subject Consistency'],
        verify_where: 'Official GATE, SSC, and IBPS portals',
      },
    ],
  },
  {
    id: 'career_exam',
    label: 'Exam & Career Switcher',
    subtitle: 'Transferable skills, multi-subject exams & low-cost upskilling',
    qualification: 'Graduate / Working Learner planning an exam or career pivot',
    interests: 'Stable growth, honest timelines, and realistic backup options',
    skills: 'Domain communication, spreadsheets, transferable problem solving',
    location: 'India',
    budget: 'Low',
    timeAvailable: '1–2 hours daily',
    constraints: 'Limited study hours; cannot risk unverified shortcuts',
    paths: [
      {
        id: 'sw-p1',
        category: 'transferable skill roles',
        title: 'Operations, Business Analysis & MIS Specialist',
        why_fit: 'Bridges prior academic or work experience into analytical roles without starting from scratch.',
        eligibility: 'Typical: Graduate with strong spreadsheet, SQL basics, and domain communication.',
        cost: 'Low',
        timeline: '2 to 4 months part-time',
        risks: 'Job titles vary across companies — search by skills, not one narrow title.',
        backup: 'Project Coordinator or Customer Operations Analyst',
        first_step: 'Complete the SQL & Excel zero-quota project in Skill Builder.',
        readiness: 64,
        readiness_note: 'Transferable communication + structured spreadsheets create a strong bridge.',
        gaps: ['SQL Aggregations', 'Case-Based Interviewing'],
        verify_where: 'Official employer job boards and industry skill frameworks',
      },
      {
        id: 'sw-p2',
        category: 'freelancing and entrepreneurship',
        title: 'Independent Reporting, Tutoring & Template Consulting',
        why_fit: 'Builds flexible income and portfolio proof while preparing for long-term exams or roles.',
        eligibility: 'No formal entrance exam; relies on clean sample work and reliability.',
        cost: 'Very low',
        timeline: '1 to 2 months to publish 3 proof samples',
        risks: 'Income fluctuates early on; keep fixed costs minimal.',
        backup: 'Part-time local SME analyst or teaching assistant role',
        first_step: 'Build 2 anonymized sample dashboards or study guides as proof.',
        readiness: 70,
        readiness_note: 'Fastest path to test real-world demand.',
        gaps: ['Portfolio Packaging', 'Client Scoping'],
        verify_where: 'Local business associations and official tax/compliance portals',
      },
    ],
  },
];

/**
 * Creates a rich, pre-populated High School Student starter profile so junior learners
 * (Grades 9–12) can immediately chat with AI Coach on school subjects, test multi-subject
 * rotation, try zero-quota STEM diagnostics, and explore future pathways.
 */
export function createHighSchoolStarterStudent(uid: string, displayName?: string): StudentData {
  const today = new Date();
  const isoOffset = (daysAgo: number) => new Date(today.getTime() - daysAgo * 86400000).toISOString().slice(0, 10);
  const hsBlueprint = STARTER_PATH_BLUEPRINTS[0];
  const hsSyllabus = STARTER_MULTI_SUBJECT_SYLLABI[0];
  const resolvedName = (displayName || '').trim() || 'High School Student';
  const greetingName = resolvedName.replace(/\([^)]*\)/g, '').trim().split(/\s+/)[0];
  const welcomePrefix =
    greetingName && !/^(student|high)$/i.test(greetingName) ? `Welcome, ${greetingName}!` : 'Welcome!';

  return {
    uid,
    displayName: resolvedName,
    notice_ok: true,
    step: 'coach_mode',
    role: 'High School Science (Class 11–12) & Engineering/Science Foundation',
    skills:
      'Class 11 Science (PCM) student. Comfortable with Algebra and basic Python; wants to improve Physics numericals, Chemistry mole concept, and plan college/scholarship options.',
    situation: 'High school junior (Class 11) balancing board subjects while exploring future STEM and scholarship paths.',
    roadmap_data: {
      summary:
        'Strong curiosity and math foundation. Focusing on Physics free-body diagrams, Chemistry stoichiometry, and steady multi-subject mock rotation will lift both board marks and entrance readiness.',
      exam_duration_minutes: 40,
      topics: ['Kinematics & Laws of Motion', 'Quadratic Equations & Trigonometry', 'Atomic Structure & Mole Concept', 'Electricity & Circuits', 'Scientific Reasoning'],
      gaps: [
        { skill: 'Physics Numericals & Free-Body Diagrams', why: 'High weightage in both Class 11–12 boards and STEM entrances.', priority: 'High' },
        { skill: 'Chemistry Stoichiometry & Mole Concept', why: 'Foundation for physical chemistry chapters.', priority: 'Medium' },
      ],
      roadmap: [
        {
          week: 1,
          focus: 'Physics Motion & Algebra Foundations',
          tasks: [
            'Ask AI Coach to break down Newton’s laws with 2 practice problems',
            'Complete the High School STEM zero-quota Skills Check',
            'Log 5 tricky numericals in your mistake sheet',
          ],
        },
        {
          week: 2,
          focus: 'Chemistry Mole Concept & Timed Practice',
          tasks: [
            'Practise 1 Rapid Quiz on High School STEM fundamentals',
            'Use Doubt Solver (Step-by-Step mode) on 2 tough textbook questions',
            'Sit 1 Timed Mock Paper on Physics or Chemistry',
          ],
        },
        {
          week: 3,
          focus: 'Hands-on Mini Project & Stream Clarity',
          tasks: [
            'Compare Engineering, Pure Science, and Commerce/Tech paths in Path Explorer',
            'Complete 1 Skill Builder mini-project with viva check',
          ],
        },
        {
          week: 4,
          focus: 'Combined Multi-Subject Revision',
          tasks: [
            'Take an All-Subjects Mock Paper rotating Physics, Chemistry, and Maths',
            'Practise 1 High School Scholarship Interview round',
          ],
        },
      ],
      careers: [
        {
          title: 'Engineering & Computer Science Track',
          why_fit: 'Matches your Physics, Maths, and beginner Python curiosity.',
          skills_needed: ['Physics Mechanics', 'Algebra & Calculus', 'Problem Solving'],
          next_steps: ['Master board chapters first', 'Build 1 small coding/science project'],
        },
      ],
    },
    topics: ['Kinematics & Laws of Motion', 'Quadratic Equations & Trigonometry', 'Atomic Structure & Mole Concept', 'Electricity & Circuits'],
    exam_duration: 40,
    interview_scores: [6.5],
    interview_runs: [65],
    quiz_scores: [60, 80],
    mock_scores: [64],
    topic_stats: {
      'Kinematics & Laws of Motion': [2, 4],
      'Algebra & Functions': [4, 5],
      'Chemistry Basics': [3, 4],
    },
    skill_projects_completed: 0,
    done: { 'w1-0': true },
    activity: [isoOffset(2), isoOffset(1), isoOffset(0)],
    last_visit: isoOffset(0),
    level_name: 'Improving',
    micro_goals_completed: 2,
    unlocked_badges: ['first-path', 'quiz-ace'],
    badge_unlock_dates: { 'first-path': isoOffset(4), 'quiz-ace': isoOffset(1) },
    active_exam: null,
    syllabi: hsSyllabus.subjects,
    subject_papers: { Physics: 1 },
    passes: { week: '', used: 0 },
    past_goals: [],
    assessment: {
      claimed_readiness: 62,
      summary: 'Solid high school algebra foundation; Physics numericals and Chemistry stoichiometry need steady weekly practice.',
      requirements: [
        { area: 'Algebra & Functions', needed: 'Quadratics, trig identities, clean algebra steps', claimed: 'Comfortable with algebra', status: 'meets', note: 'Verify with the High School STEM Skills Check.' },
        { area: 'Physics Mechanics', needed: 'Free-body diagrams & kinematics numericals', claimed: 'Sometimes stuck on word problems', status: 'partial', note: 'Top priority for weekly practice.' },
        { area: 'Chemistry Basics', needed: 'Mole concept, balancing equations, pH', claimed: 'Needs stronger conceptual clarity', status: 'gap', note: 'Use Step-by-Step Doubt Solver.' },
      ],
      prep_weeks: '8-12',
      missing_areas: ['Physics Mechanics', 'Chemistry Mole Concept'],
      date: isoOffset(1),
    },
    skill_checks: [
      {
        date: isoOffset(1),
        overall: 62,
        areas: {
          'Algebra & Functions': 80,
          'Physics Mechanics': 50,
          'Chemistry Basics': 55,
          'Scientific Reasoning': 65,
        },
        analysis: 'Strong algebra base (80%); focus next on Physics Mechanics (50%) and Chemistry Basics (55%) using step-by-step practice.',
      },
    ],
    readiness_history: [
      { date: isoOffset(7), score: 44, verifiedScore: 42, label: 'Start' },
      { date: isoOffset(3), score: 54, verifiedScore: 52, label: 'Quiz 1' },
      { date: isoOffset(0), score: 60, verifiedScore: 58, label: 'Latest' },
    ],
    selected_path_id: hsBlueprint.paths[0].id,
    compared_path_ids: hsBlueprint.paths.slice(0, 3).map((p) => p.id),
    explorer_profile: {
      qualification: hsBlueprint.qualification,
      interests: hsBlueprint.interests,
      skills: hsBlueprint.skills,
      location: hsBlueprint.location,
      budget: hsBlueprint.budget,
      timeAvailable: hsBlueprint.timeAvailable,
      constraints: hsBlueprint.constraints,
    },
    explorer: { date: isoOffset(0), paths: hsBlueprint.paths },
    library: [
      {
        id: 'lib-hs-1',
        name: 'Physics_Kinematics_Formulas.txt',
        text: 'Uniform acceleration equations: v = u + at, s = ut + 0.5at^2, v^2 = u^2 + 2as. Newton Second Law: F_net = m * a. Always draw a free-body diagram and pick a positive direction before writing equations.',
        added: isoOffset(1),
      },
    ],
    messages: [
      {
        id: 'hs-m1',
        role: 'assistant',
        content:
          `${welcomePrefix} I am Madam Shama, your High School & Future Coach. I see your **Physics, Chemistry, and Mathematics** syllabus is loaded—ask me any subject doubt below, pick a quick subject starter, or explore your future streams and scholarship tracks in **Path Explorer**.`,
      },
    ],
  };
}
