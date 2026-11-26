import type { MockQuestion, QuizQuestion } from '../types';

export interface CampusPracticeTrack {
  id: string;
  label: string;
  keywords: string[];
  quizQuestions: QuizQuestion[];
  mockQuestions: MockQuestion[];
}

export const CAMPUS_PRACTICE_TRACKS: CampusPracticeTrack[] = [
  {
    id: 'data-analytics',
    label: 'Data Analytics & SQL',
    keywords: ['data', 'analyst', 'sql', 'excel', 'mis', 'bi', 'statistics', 'commerce', 'b.com', 'finance'],
    quizQuestions: [
      {
        topic: 'SQL Queries & Joins',
        question: 'Which SQL join returns all rows from the left table and NULLs for unmatched columns in the right table?',
        options: ['A) INNER JOIN', 'B) LEFT JOIN', 'C) CROSS JOIN', 'D) RIGHT JOIN'],
        answer: 'B',
        explanation: 'LEFT JOIN preserves every row from the left table and fills unmatched right-table columns with NULL.',
      },
      {
        topic: 'SQL Queries & Joins',
        question: 'Which clause filters grouped rows AFTER aggregate functions like COUNT() or SUM() are computed?',
        options: ['A) WHERE', 'B) ORDER BY', 'C) HAVING', 'D) DISTINCT'],
        answer: 'C',
        explanation: 'WHERE filters individual rows before grouping; HAVING filters groups created by GROUP BY.',
      },
      {
        topic: 'Descriptive Statistics',
        question: 'A salary dataset contains one extreme billionaire outlier. Which measure of central tendency is least distorted?',
        options: ['A) Arithmetic mean', 'B) Median', 'C) Range', 'D) Variance'],
        answer: 'B',
        explanation: 'The median depends only on the middle ordered position, making it resistant to extreme outliers.',
      },
      {
        topic: 'Excel Data Cleaning',
        question: 'Why should you avoid mixing text and numbers in a single spreadsheet column before building a Pivot Table?',
        options: [
          'A) Pivot Tables cannot display text labels',
          'B) Mixed types cause numeric aggregations like SUM to skip text-formatted numbers',
          'C) Spreadsheets delete text rows automatically',
          'D) Pivot Tables only accept 100 rows',
        ],
        answer: 'B',
        explanation: 'Text-formatted numbers are ignored by SUM/AVERAGE calculations, leading to silent reporting errors.',
      },
      {
        topic: 'SQL Queries & Joins',
        question: 'What does COUNT(column_name) return compared to COUNT(*) in standard SQL?',
        options: [
          'A) Both always return identical values',
          'B) COUNT(column_name) excludes rows where column_name is NULL',
          'C) COUNT(*) excludes duplicate rows automatically',
          'D) COUNT(column_name) counts only distinct values',
        ],
        answer: 'B',
        explanation: 'COUNT(*) counts every row including NULLs, whereas COUNT(column_name) counts only non-NULL values.',
      },
    ],
    mockQuestions: [
      {
        type: 'mcq',
        topic: 'SQL Queries & Joins',
        question: 'In a LEFT JOIN between Orders (left) and Customers (right), how do you find orders whose customer_id has no matching customer record?',
        options: [
          'A) WHERE Customers.id IS NULL',
          'B) WHERE Orders.customer_id = 0',
          'C) HAVING COUNT(*) = 0',
          'D) GROUP BY Orders.id',
        ],
        answer: 'A',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'SQL Queries & Joins',
        question: 'Which SQL keyword removes duplicate rows from the final result set?',
        options: ['A) UNIQUE', 'B) GROUP', 'C) DISTINCT', 'D) FILTER'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Descriptive Statistics',
        question: 'If two variables have a Pearson correlation coefficient of r = 0.85, what can you validly conclude?',
        options: [
          'A) Variable X directly causes Variable Y',
          'B) There is a strong positive linear association between X and Y',
          'C) 85% of observations are identical',
          'D) Both variables have the same mean',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Descriptive Statistics',
        question: 'What does a high standard deviation indicate about a dataset?',
        options: [
          'A) Most values cluster tightly around the mean',
          'B) Values are widely spread out from the mean',
          'C) The dataset has no missing values',
          'D) The mean must be negative',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Excel Data Cleaning',
        question: 'Which spreadsheet function removes extra leading and trailing spaces from messy text imports?',
        options: ['A) CLEANUP()', 'B) TRIM()', 'C) SPLIT()', 'D) ROUND()'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Data Visualization',
        question: 'Which chart type is most appropriate for showing monthly revenue trend across 18 consecutive months?',
        options: ['A) Pie chart', 'B) Line chart', 'C) 3D exploded donut chart', 'D) Radar chart'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'SQL Queries & Joins',
        question: 'Which clause executes FIRST logically when a database engine evaluates a SELECT query?',
        options: ['A) SELECT', 'B) ORDER BY', 'C) FROM', 'D) LIMIT'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'short',
        topic: 'SQL Queries & Joins',
        question: 'Explain the practical difference between WHERE and HAVING in SQL with a short example.',
        model_answer: 'WHERE filters individual rows before GROUP BY (e.g., WHERE status = "paid"). HAVING filters aggregated groups after GROUP BY (e.g., HAVING SUM(amount) > 10000).',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Descriptive Statistics',
        question: 'Why should an analyst inspect both the mean and the median when reporting customer order values?',
        model_answer: 'A few very large bulk orders can pull the mean upward. Comparing mean and median reveals skewness and prevents misleading averages for typical customers.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Excel Data Cleaning',
        question: 'List three concrete data-quality checks you would run on a raw CSV file before building a dashboard.',
        model_answer: 'Check for duplicate IDs/rows, standardize date and currency formats, handle missing/NULL values explicitly, and trim whitespace or inconsistent category spellings.',
        marks: 2,
      },
    ],
  },
  {
    id: 'cse-java-dsa',
    label: 'CS, Core Java, DSA & DBMS (B.Tech / GATE / Placements)',
    keywords: ['cse', 'b.tech', 'btech', 'java', 'software', 'developer', 'engineer', 'gate', 'dsa', 'backend', 'full stack', 'web', 'coding'],
    quizQuestions: [
      {
        topic: 'Data Structures & Algorithms',
        question: 'What is the worst-case time complexity of binary search on a sorted array of n elements?',
        options: ['A) O(1)', 'B) O(log n)', 'C) O(n)', 'D) O(n log n)'],
        answer: 'B',
        explanation: 'Each comparison halves the remaining search interval, requiring at most ceil(log2(n)) steps.',
      },
      {
        topic: 'Core Java',
        question: 'In Java, why is String immutable while StringBuilder is mutable?',
        options: [
          'A) String cannot hold more than 255 characters',
          'B) Immutability enables string-pool sharing, thread safety, and safe hashCode caching',
          'C) StringBuilder cannot be used inside loops',
          'D) Java does not allow concatenating String objects',
        ],
        answer: 'B',
        explanation: 'Immutable Strings are safely shared in the string pool, thread-safe, and reliable as HashMap keys.',
      },
      {
        topic: 'DBMS & Normalization',
        question: 'Which ACID property guarantees that a transaction executes completely or leaves the database unchanged on failure?',
        options: ['A) Atomicity', 'B) Consistency', 'C) Isolation', 'D) Durability'],
        answer: 'A',
        explanation: 'Atomicity ensures all operations in a transaction succeed together or roll back entirely.',
      },
      {
        topic: 'Core Java',
        question: 'What is the difference between == and .equals() for two distinct String objects with identical text in Java?',
        options: [
          'A) Both always return true',
          'B) == compares object references while .equals() compares character content',
          'C) .equals() compares memory addresses only',
          'D) == works only on integers',
        ],
        answer: 'B',
        explanation: '== checks whether two variables point to the exact same object in memory; .equals() checks value equality.',
      },
      {
        topic: 'Operating Systems',
        question: 'Which condition is NOT one of the four Coffman necessary conditions for a deadlock?',
        options: ['A) Mutual exclusion', 'B) Hold and wait', 'C) Preemption allowed', 'D) Circular wait'],
        answer: 'C',
        explanation: 'Deadlock requires NO preemption (alongside mutual exclusion, hold and wait, and circular wait).',
      },
    ],
    mockQuestions: [
      {
        type: 'mcq',
        topic: 'Data Structures & Algorithms',
        question: 'Which data structure is best suited for implementing Breadth-First Search (BFS) on a graph?',
        options: ['A) Stack', 'B) Queue', 'C) Min-Heap', 'D) Binary Search Tree'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Data Structures & Algorithms',
        question: 'What is the average-case lookup time complexity of a well-sized HashMap?',
        options: ['A) O(1)', 'B) O(log n)', 'C) O(n)', 'D) O(n^2)'],
        answer: 'A',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Core Java',
        question: 'Which Java keyword prevents a method from being overridden in a subclass?',
        options: ['A) static', 'B) final', 'C) abstract', 'D) transient'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Core Java',
        question: 'Which Java collection guarantees no duplicate elements and maintains insertion order?',
        options: ['A) ArrayList', 'B) HashSet', 'C) LinkedHashSet', 'D) PriorityQueue'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'DBMS & Normalization',
        question: 'Which normal form eliminates transitive dependencies of non-key attributes on the primary key?',
        options: ['A) 1NF', 'B) 2NF', 'C) 3NF', 'D) Unnormalized form'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Computer Networks',
        question: 'Which HTTP status code specifically indicates that a client has sent too many requests (rate limit exceeded)?',
        options: ['A) 401', 'B) 403', 'C) 404', 'D) 429'],
        answer: 'D',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Operating Systems',
        question: 'What problem does virtual memory paging primarily solve?',
        options: [
          'A) Eliminating CPU cache misses',
          'B) Allowing processes to run without requiring contiguous physical RAM allocation',
          'C) Encrypting network packets',
          'D) Replacing disk storage with registers',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'short',
        topic: 'Core Java',
        question: 'Explain why overriding equals() in Java requires overriding hashCode() as well.',
        model_answer: 'Hash-based collections like HashMap and HashSet locate buckets using hashCode() first. If two equal objects return different hash codes, lookups fail and duplicate entries can be stored.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Data Structures & Algorithms',
        question: 'Compare ArrayList and LinkedList in terms of random access and middle insertion trade-offs.',
        model_answer: 'ArrayList gives O(1) indexed random access and strong cache locality, but O(n) insertion/deletion in the middle due to shifting. LinkedList allows O(1) insertion once positioned at a node, but O(n) lookup and higher memory overhead.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'DBMS & Normalization',
        question: 'When does adding a database index speed up queries, and what write-side trade-off does it introduce?',
        model_answer: 'Indexes speed up SELECT lookups, WHERE filters, and JOINs by avoiding full table scans. The trade-off is extra storage space and slower INSERT, UPDATE, and DELETE operations because the index structure must be maintained.',
        marks: 2,
      },
    ],
  },
  {
    id: 'ai-python-builder',
    label: 'AI Engineering, Python & Problem Solving',
    keywords: ['ai', 'ml', 'machine learning', 'python', 'llm', 'genai', 'prompt', 'nlp', 'agent', 'solver'],
    quizQuestions: [
      {
        topic: 'Applied AI & Evaluation',
        question: 'Why should an AI application ground factual exam dates or eligibility rules using live search instead of relying only on model memory?',
        options: [
          'A) Search reduces font sizes on mobile screens',
          'B) Model weights have a knowledge cutoff and can hallucinate outdated dates or policies',
          'C) Search automatically guarantees 100% job placement',
          'D) Models cannot output English text without search',
        ],
        answer: 'B',
        explanation: 'Live search grounds answers in current official sources and reduces hallucinated dates or broken rules.',
      },
      {
        topic: 'Python Foundations',
        question: 'What is the time complexity of checking whether a key exists in a Python dict (`k in d`) on average?',
        options: ['A) O(1)', 'B) O(log n)', 'C) O(n)', 'D) O(n^2)'],
        answer: 'A',
        explanation: 'Python dicts are hash tables, providing average O(1) membership checks.',
      },
      {
        topic: 'Applied AI & Evaluation',
        question: 'What is prompt injection in an LLM-powered web app?',
        options: [
          'A) Compressing images before upload',
          'B) Untrusted user text attempting to override system instructions or leak secrets',
          'C) Caching repeated API responses',
          'D) Running unit tests on JSON parsers',
        ],
        answer: 'B',
        explanation: 'Prompt injection occurs when untrusted input tries to hijack model behavior; delimiting untrusted data and enforcing server checks helps mitigate it.',
      },
      {
        topic: 'Machine Learning Basics',
        question: 'A model achieves 99% accuracy on training data but only 58% accuracy on unseen test data. What is happening?',
        options: ['A) Underfitting', 'B) Overfitting', 'C) Perfect generalization', 'D) Data encryption'],
        answer: 'B',
        explanation: 'Overfitting occurs when a model memorizes noise in training data instead of learning generalizable patterns.',
      },
      {
        topic: 'Applied AI & Evaluation',
        question: 'Why should structured JSON outputs from an LLM specify an explicit response schema and server-side validation?',
        options: [
          'A) To prevent malformed shapes (e.g., object vs. array) from breaking the UI',
          'B) To eliminate the need for an API key',
          'C) To double the number of API requests',
          'D) To disable HTTPS',
        ],
        answer: 'A',
        explanation: 'Explicit schemas and deterministic validation ensure predictable payloads and protect the UI from silent failures.',
      },
    ],
    mockQuestions: [
      {
        type: 'mcq',
        topic: 'Applied AI & Evaluation',
        question: 'Which approach best reduces free-tier API quota usage when 50 campus students look up the same exam syllabus?',
        options: [
          'A) Call the model twice per user to double-check formatting',
          'B) Cache verified shared lookups on the server with a TTL',
          'C) Expose the API key in browser localStorage',
          'D) Disable error handling',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Machine Learning Basics',
        question: 'For an imbalanced medical screening dataset (only 1% positive cases), why is accuracy alone a misleading metric?',
        options: [
          'A) Predicting "negative" for everyone yields 99% accuracy while missing every positive case',
          'B) Accuracy cannot be computed on binary classification',
          'C) Precision and recall are always equal to accuracy',
          'D) Test sets cannot contain negative labels',
        ],
        answer: 'A',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Python Foundations',
        question: 'Why is using a mutable list as a default function argument (`def add(x, items=[]):`) a classic Python pitfall?',
        options: [
          'A) Lists cannot be passed to functions',
          'B) The same list object is shared and mutated across repeated calls',
          'C) Python raises a syntax error immediately',
          'D) Default arguments are converted to strings',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Applied AI & Evaluation',
        question: 'Where should third-party AI API keys be stored in a full-stack web application?',
        options: [
          'A) Hardcoded in React components',
          'B) In server-side environment variables accessed only by backend routes',
          'C) In public URL query parameters',
          'D) Inside index.html meta tags',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Machine Learning Basics',
        question: 'What is the main purpose of splitting a dataset into training, validation, and test sets?',
        options: [
          'A) To tune hyperparameters on validation data while keeping test data unbiased for final evaluation',
          'B) To triple the amount of available training data',
          'C) To remove all numerical features',
          'D) To speed up database backups',
        ],
        answer: 'A',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Python Foundations',
        question: 'Which Python data structure stores unique, unordered elements and supports fast set intersection?',
        options: ['A) list', 'B) tuple', 'C) set', 'D) str'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Applied AI & Evaluation',
        question: 'What is the most honest behavior when an AI assistant cannot confirm a statistic or deadline?',
        options: [
          'A) Estimate a plausible number confidently',
          'B) State clearly that it cannot confirm and advise verifying on the official source',
          'C) Invent a URL that looks official',
          'D) Return an empty blank screen',
        ],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'short',
        topic: 'Applied AI & Evaluation',
        question: 'Explain two practical ways to test whether an AI study coach gives reliable answers before launching it to students.',
        model_answer: 'Create a benchmark test suite of real student prompts checking factual accuracy, refusal of unsafe requests, and valid JSON formatting; run human mentor/counsellor audits on sample outputs.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Machine Learning Basics',
        question: 'Explain the trade-off between precision and recall using a spam filter or fraud detector example.',
        model_answer: 'High precision minimizes false positives (important emails wrongly marked spam), while high recall minimizes false negatives (spam/fraud slipping through). Raising the threshold usually increases precision at the cost of lower recall.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Python Foundations',
        question: 'How would you handle transient HTTP 429 rate-limit errors cleanly in a backend API proxy?',
        model_answer: 'Respect retry-after delays, apply bounded exponential backoff or fallback to a lighter model, cache repeated queries, and return a clear human-readable message to the client without exposing raw secrets or JSON dumps.',
        marks: 2,
      },
    ],
  },
  {
    id: 'aptitude-govt-placements',
    label: 'Quantitative Aptitude, Reasoning & General Exams (SSC / Banking / Placements)',
    keywords: ['ssc', 'upsc', 'ibps', 'bank', 'govt', 'government', 'aptitude', 'cat', 'cuet', 'placement'],
    quizQuestions: [
      {
        topic: 'Quantitative Aptitude',
        question: 'If a laptop price increases by 20% and is then discounted by 20%, what is the net percentage change?',
        options: ['A) 0% (no change)', 'B) 4% decrease', 'C) 4% increase', 'D) 2% decrease'],
        answer: 'B',
        explanation: '100 -> 120 (+20%) -> 120 × 0.80 = 96, which is a net 4% decrease.',
      },
      {
        topic: 'Quantitative Aptitude',
        question: 'A train 180 meters long passes a stationary pole in 9 seconds. What is its speed in km/h?',
        options: ['A) 54 km/h', 'B) 60 km/h', 'C) 72 km/h', 'D) 80 km/h'],
        answer: 'C',
        explanation: 'Speed = 180 / 9 = 20 m/s. Multiplying by 18/5 gives 72 km/h.',
      },
      {
        topic: 'Logical Reasoning',
        question: 'All engineers are problem solvers. Some problem solvers are teachers. Which conclusion necessarily follows?',
        options: [
          'A) All teachers are engineers',
          'B) Some engineers are definitely teachers',
          'C) Every engineer belongs to the group of problem solvers',
          'D) No teacher is an engineer',
        ],
        answer: 'C',
        explanation: 'Only statement C is guaranteed; the overlap between engineers and teachers is not determined.',
      },
      {
        topic: 'Quantitative Aptitude',
        question: 'A and B together complete a task in 6 days. A alone takes 10 days. How many days does B alone take?',
        options: ['A) 12 days', 'B) 15 days', 'C) 16 days', 'D) 18 days'],
        answer: 'B',
        explanation: 'B’s 1-day rate = 1/6 - 1/10 = (5 - 3)/30 = 2/30 = 1/15, so B takes 15 days.',
      },
      {
        topic: 'Data Interpretation',
        question: 'If revenue grew from 80 lakh to 100 lakh, what is the percentage increase?',
        options: ['A) 20%', 'B) 22.5%', 'C) 25%', 'D) 30%'],
        answer: 'C',
        explanation: 'Increase = 20 on a base of 80: (20 / 80) × 100 = 25%.',
      },
    ],
    mockQuestions: [
      {
        type: 'mcq',
        topic: 'Quantitative Aptitude',
        question: 'The average of 5 consecutive integers is 24. What is the largest of these 5 integers?',
        options: ['A) 25', 'B) 26', 'C) 27', 'D) 28'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Quantitative Aptitude',
        question: 'Simple interest on Rs. 5,000 at 8% per annum for 3 years is:',
        options: ['A) Rs. 1,000', 'B) Rs. 1,200', 'C) Rs. 1,250', 'D) Rs. 1,400'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Quantitative Aptitude',
        question: 'A shopkeeper buys an item for Rs. 400 and sells it for Rs. 460. What is the profit percentage?',
        options: ['A) 12%', 'B) 15%', 'C) 18%', 'D) 20%'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Logical Reasoning',
        question: 'Find the next number in the series: 3, 7, 15, 31, 63, ?',
        options: ['A) 95', 'B) 125', 'C) 127', 'D) 129'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Logical Reasoning',
        question: 'If MONDAY is coded as NPOEBZ, how is STUDY coded in the same pattern?',
        options: ['A) TUVEZ', 'B) RUXEZ', 'C) TUVDZ', 'D) SUVEZ'],
        answer: 'A',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Data Interpretation',
        question: 'In a class of 60 students, 45% opted for Python and 35% opted for Java (no overlap). How many opted for neither?',
        options: ['A) 10', 'B) 12', 'C) 15', 'D) 18'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Communication & Verbal',
        question: 'Choose the clearest, grammatically correct sentence for a formal email:',
        options: [
          'A) I am writing to request confirmation of the interview schedule.',
          'B) I writing for asking confirm interview timing.',
          'C) Please to confirm me interview date fastly.',
          'D) Myself requesting you the interview confirmation.',
        ],
        answer: 'A',
        marks: 1,
      },
      {
        type: 'short',
        topic: 'Quantitative Aptitude',
        question: 'A student solves 18 out of 25 questions correctly (+2 for correct, -0.5 for wrong, 0 for unattempted) and leaves 3 unattempted. Show the step-by-step score.',
        model_answer: 'Attempted = 22, Correct = 18, Wrong = 4. Score = (18 × 2) - (4 × 0.5) = 36 - 2 = 34 out of 50.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Communication & Verbal',
        question: 'Write a concise 2-sentence self-introduction for an entry-level campus placement interview highlighting one strength and one real project.',
        model_answer: 'State your degree/year and core technical or analytical focus, then cite one specific project outcome and the strength you bring to a team.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Logical Reasoning',
        question: 'Explain why verifying official exam notifications and negative-marking rules before a timed test improves your final score.',
        model_answer: 'Knowing negative-marking penalties and sectional cut-offs prevents blind guessing, helps allocate minutes per section, and avoids surprises on exam day.',
        marks: 2,
      },
    ],
  },
  {
    id: 'high-school-stem',
    label: 'High School Class 10–12 (Physics, Chemistry & Maths)',
    keywords: ['high school', 'class 10', 'class 11', 'class 12', 'board', 'physics', 'chemistry', 'maths', 'math', 'jee', 'neet', 'science', 'student', 'iiser', 'olympiad'],
    quizQuestions: [
      {
        topic: 'Physics — Laws of Motion',
        question: 'A 5 kg object accelerates at 4 m/s^2 on a frictionless surface. What net force acts on it?',
        options: ['A) 1.25 N', 'B) 9 N', 'C) 20 N', 'D) 80 N'],
        answer: 'C',
        explanation: 'By Newton’s second law, F = m × a = 5 kg × 4 m/s^2 = 20 N.',
      },
      {
        topic: 'Mathematics — Quadratics',
        question: 'What are the roots of the quadratic equation x^2 - 5x + 6 = 0?',
        options: ['A) x = 1 and x = 6', 'B) x = 2 and x = 3', 'C) x = -2 and x = -3', 'D) x = 5 and x = 1'],
        answer: 'B',
        explanation: 'Factoring gives (x - 2)(x - 3) = 0, so the roots are x = 2 and x = 3.',
      },
      {
        topic: 'Chemistry — Mole Concept',
        question: 'What is the molar mass of carbon dioxide (CO2)? (Atomic masses: C = 12 g/mol, O = 16 g/mol)',
        options: ['A) 28 g/mol', 'B) 32 g/mol', 'C) 44 g/mol', 'D) 60 g/mol'],
        answer: 'C',
        explanation: 'Molar mass of CO2 = 12 + (2 × 16) = 44 g/mol.',
      },
      {
        topic: 'Physics — Electricity',
        question: 'Two 6-ohm resistors are connected in parallel. What is their equivalent resistance?',
        options: ['A) 12 ohms', 'B) 6 ohms', 'C) 3 ohms', 'D) 1.5 ohms'],
        answer: 'C',
        explanation: 'For parallel resistors: 1/Req = 1/6 + 1/6 = 2/6 = 1/3, so Req = 3 ohms.',
      },
      {
        topic: 'Mathematics — Trigonometry',
        question: 'For any acute angle θ, what is the value of sin^2(θ) + cos^2(θ)?',
        options: ['A) 0', 'B) 1', 'C) tan(θ)', 'D) 2'],
        answer: 'B',
        explanation: 'By the Pythagorean trigonometric identity, sin^2(θ) + cos^2(θ) = 1 for every angle θ.',
      },
    ],
    mockQuestions: [
      {
        type: 'mcq',
        topic: 'Physics — Kinematics',
        question: 'A car starting from rest reaches 24 m/s in 6 seconds under uniform acceleration. What is its acceleration?',
        options: ['A) 2 m/s^2', 'B) 4 m/s^2', 'C) 6 m/s^2', 'D) 18 m/s^2'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Physics — Optics',
        question: 'Which mirror always forms a virtual, erect, and diminished image regardless of object distance?',
        options: ['A) Concave mirror', 'B) Convex mirror', 'C) Plane mirror', 'D) Parabolic concave mirror'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Chemistry — Acids & Bases',
        question: 'What is the pH of a neutral aqueous solution at 25°C?',
        options: ['A) 0', 'B) 5', 'C) 7', 'D) 14'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Chemistry — Atomic Structure',
        question: 'Isotopes of the same element always have the same number of:',
        options: ['A) Neutrons', 'B) Protons', 'C) Mass numbers', 'D) Nucleons'],
        answer: 'B',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Mathematics — Algebra',
        question: 'If the 1st term of an arithmetic progression is 4 and the common difference is 3, what is the 5th term?',
        options: ['A) 12', 'B) 15', 'C) 16', 'D) 19'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Mathematics — Probability',
        question: 'A fair 6-sided die is rolled once. What is the probability of rolling an even number?',
        options: ['A) 1/6', 'B) 1/3', 'C) 1/2', 'D) 2/3'],
        answer: 'C',
        marks: 1,
      },
      {
        type: 'mcq',
        topic: 'Physics — Work & Energy',
        question: 'A 2 kg book is lifted vertically by 5 meters (take g = 10 m/s^2). How much gravitational potential energy does it gain?',
        options: ['A) 10 J', 'B) 25 J', 'C) 50 J', 'D) 100 J'],
        answer: 'D',
        marks: 1,
      },
      {
        type: 'short',
        topic: 'Physics — Laws of Motion',
        question: 'State Newton’s third law of motion and explain briefly why action and reaction forces do not cancel each other out.',
        model_answer: 'For every action force there is an equal and opposite reaction force. They do not cancel because they act on two different bodies rather than the same object.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Chemistry — Balancing Equations',
        question: 'Balance the chemical equation: Fe + O2 -> Fe2O3 and state why chemical equations must be balanced.',
        model_answer: '4Fe + 3O2 -> 2Fe2O3. Equations must be balanced to satisfy the law of conservation of mass so the number of atoms of each element is equal on both sides.',
        marks: 2,
      },
      {
        type: 'short',
        topic: 'Mathematics — Quadratics',
        question: 'Find the discriminant of 2x^2 - 4x + 2 = 0 and explain what it indicates about the nature of its roots.',
        model_answer: 'Discriminant D = b^2 - 4ac = (-4)^2 - 4(2)(2) = 16 - 16 = 0. Since D = 0, the quadratic equation has two equal (one repeated) real roots at x = 1.',
        marks: 2,
      },
    ],
  },
];

/**
 * Selects the closest built-in offline campus practice track based on the student's role/skills/topics.
 */
export function selectCampusPracticeTrack(role: string, topics: string[] = [], skills = ''): CampusPracticeTrack {
  const haystack = `${role} ${topics.join(' ')} ${skills}`.toLowerCase();
  let best = CAMPUS_PRACTICE_TRACKS[1]; // Default to CS / Java / DSA for college engineering cohorts
  let bestScore = -1;

  for (const track of CAMPUS_PRACTICE_TRACKS) {
    const score = track.keywords.reduce((acc, kw) => (haystack.includes(kw) ? acc + 1 : acc), 0);
    if (score > bestScore) {
      bestScore = score;
      best = track;
    }
  }
  return best;
}

/**
 * Deterministic local rubric grader used ONLY as a transparent fallback if the student
 * finishes a timed paper while Gemini's free tier is temporarily rate-limited.
 */
export function gradeShortAnswerLocally(
  studentAnswer: string,
  modelAnswer: string,
  maxMarks: number
): { awarded: number; feedback: string } {
  const cleaned = studentAnswer.trim();
  if (cleaned.length < 12) {
    return {
      awarded: 0,
      feedback: 'Answer is too brief. Compare carefully with the model answer below.',
    };
  }
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'what', 'which', 'your', 'have', 'are', 'was',
    'will', 'only', 'also', 'more', 'than', 'each', 'both', 'used', 'using', 'such', 'about', 'after', 'before', 'can',
    'not', 'but', 'all', 'its', 'one', 'two', 'how', 'why', 'you', 'they', 'their', 'there', 'them', 'then',
  ]);
  const extractTerms = (s: string) =>
    Array.from(
      new Set(
        s
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !stopWords.has(w))
      )
    );

  const modelTerms = extractTerms(modelAnswer);
  const studentTerms = new Set(extractTerms(cleaned));
  if (modelTerms.length === 0) {
    return {
      awarded: Math.min(maxMarks, Math.max(1, Math.round(maxMarks * 0.5))),
      feedback: 'Self-check against the model answer (local keyword check while AI quota cools down).',
    };
  }
  const hits = modelTerms.filter((t) => studentTerms.has(t)).length;
  const ratio = hits / Math.min(modelTerms.length, 8);
  const awarded = ratio >= 0.5 ? maxMarks : ratio >= 0.2 ? Math.max(1, Math.round(maxMarks * 0.5)) : 0;
  return {
    awarded,
    feedback:
      awarded === maxMarks
        ? 'Covers the key concepts in the model answer (local rubric check).'
        : awarded > 0
          ? 'Partially matches key points; review the model answer for missing details (local rubric check).'
          : 'Key concepts from the model answer were not detected; review the explanation carefully (local rubric check).',
  };
}
