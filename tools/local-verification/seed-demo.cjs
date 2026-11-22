/* eslint-disable */
/**
 * EDUsphere local verification seed.
 *
 * Idempotent: deletes every row it owns (by fixed id / workspace scope) and re-inserts.
 * Safe to re-run. Keeps the pre-existing smoke-seed accounts (AD-DEMO1, PR-DEMO1,
 * TR-DEMO1, ST-DEMO1) and the WS-DEMO1 workspace row.
 *
 * Run with:
 *   source .../scratchpad/localenv.sh && node .../scratchpad/localdb/seed-demo.cjs
 *
 * Every date is computed from the wall clock at run time, so the "live now" exam is
 * genuinely open whenever this runs.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const BE = 'C:/Users/dino/Downloads/PROJECTS/examshala/backend/node_modules';
const { Client } = require(path.join(BE, 'pg'));
const bcrypt = require(path.join(BE, 'bcryptjs'));

const UPLOADS_DIR =
  process.env.UPLOADS_DIR ||
  'C:/Users/dino/AppData/Local/Temp/claude/648ee88866c081b6/8559a0b7-250e-4a65-961a-d1015fcfda7d/scratchpad/uploads';

const PASSWORD = 'Demo1234';

// ---------------------------------------------------------------------------
// This scratch database was created with encoding WIN1252 (the production Neon
// database is UTF8). Anything outside WIN1252 cannot be stored, so every string
// going into the database is folded down to characters WIN1252 can represent.
// ---------------------------------------------------------------------------
const WIN1252_HIGH = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160,
  0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);
const FOLD = { 'Δ': 'delta ', '∆': 'delta ', '≤': '<=', '≥': '>=', '→': '->' };
function win1252(value) {
  if (typeof value !== 'string') return value;
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code <= 0xff || WIN1252_HIGH.has(code)) out += ch;
    else out += FOLD[ch] !== undefined ? FOLD[ch] : '';
  }
  return out;
}

// ---------------------------------------------------------------------------
// time helpers (server local time == Asia/Calcutta, same process TZ the API uses)
// ---------------------------------------------------------------------------
const NOW = new Date();
const minutes = (n) => n * 60 * 1000;
const hours = (n) => n * 60 * minutes(1);
const days = (n) => n * 24 * hours(1);
const shift = (ms) => new Date(NOW.getTime() + ms);
/** local calendar day offset from today, at hh:mm */
function atDay(offsetDays, hh = 0, mm = 0) {
  const d = new Date(NOW);
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hh, mm, 0, 0);
  return d;
}
/** local midnight of a Date — exactly what school.controller stores for Attendance */
function dayStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
/** last N school days (Mon-Sat, Sundays skipped), oldest first, today included */
function lastSchoolDays(n) {
  const out = [];
  let cursor = new Date(NOW);
  while (out.length < n) {
    if (cursor.getDay() !== 0) out.push(dayStart(cursor));
    cursor = new Date(cursor.getTime() - days(1));
  }
  return out.reverse();
}

// ---------------------------------------------------------------------------
// ids
// ---------------------------------------------------------------------------
const WS = 'WS-DEMO1';
const WS_RIVER = 'WS-RIVER';
const WS_PENDING = 'ES-PNDG1';
const ALL_WS = [WS, WS_RIVER, WS_PENDING];

const AD = 'AD-DEMO1';
const PR = 'PR-DEMO1';
const T1 = 'TR-DEMO1'; // Kavya Iyer    - Mathematics, class teacher 11-B
const T2 = 'TR-DEMO2'; // Vikram Rao    - Physics + Chemistry, 11-B
const T3 = 'TR-DEMO3'; // Anjali Nair   - Biology, class teacher 11-A
const T4 = 'TR-DEMO4'; // Suresh Patel  - English + History, 11-A
const PR2 = 'PR-DEMO2'; // Riverside principal
const PARENT = 'US-PRNT1';
const APPL1 = 'ST-APPL1';
const APPL2 = 'ST-APPL2';
const REQST = 'ST-RQST1';
const S1 = 'ST-DEMO1'; // Aarav Sharma

const DEP_SCI = 'DEP-SCI01';
const DEP_HUM = 'DEP-HUM01';
const CLS_A = 'CLS-11A01';
const CLS_B = 'CLS-11B01';

const SUB = {
  math: 'SUB-MAT11',
  phy: 'SUB-PHY11',
  chem: 'SUB-CHE11',
  bio: 'SUB-BIO11',
  eng: 'SUB-ENG11',
  hist: 'SUB-HIS11',
};

const EXAM_DRAFT = 'EXM-DRAFT1';
const EXAM_SCHED = 'EXM-SCHED1';
const EXAM_LIVE = 'EXM-LIVE01';
const EXAM_DONE = 'EXM-DONE01';

const ASG1 = 'ASG-PHY001';
const ASG2 = 'ASG-MAT001';

// legacy assessment mirror (the student dashboard + principal ongoing-assessments read these)
const TEST_SCHED = 'TST-SCHED1';
const TEST_LIVE = 'TST-LIVE01';
const TEST_DONE = 'TST-DONE01';
const AA_SCHED = 'AAS-SCHED1';
const AA_LIVE = 'AAS-LIVE01';
const AA_DONE = 'AAS-DONE01';

// ---------------------------------------------------------------------------
// people
// ---------------------------------------------------------------------------
const TEACHERS = [
  { id: T2, name: 'Vikram Rao', email: 'vikram.rao@demo.local' },
  { id: T3, name: 'Anjali Nair', email: 'anjali.nair@demo.local' },
  { id: T4, name: 'Suresh Patel', email: 'suresh.patel@demo.local' },
];

const CLASS_A_NAMES = [
  'Ananya Iyer', 'Rohit Deshmukh', 'Sneha Reddy', 'Karthik Menon',
  'Priya Nair', 'Arjun Bhatt', 'Diya Chaudhary', 'Manav Joshi',
  'Ritika Saxena', 'Yash Agarwal', 'Nandini Pillai', 'Siddharth Kulkarni',
];
// Aarav Sharma (ST-DEMO1) is the first member of Class 11 - B
const CLASS_B_NAMES = [
  'Isha Kapoor', 'Vivaan Malhotra', 'Tanvi Rao', 'Kabir Singh',
  'Meera Bhattacharya', 'Aditya Verma', 'Shreya Mishra', 'Rehan Khan',
  'Pooja Sinha', 'Harsh Vardhan', 'Lavanya Subramanian',
];

const emailFor = (name) => name.toLowerCase().replace(/[^a-z ]/g, '').split(/\s+/).join('.') + '@demo.local';

const students = [];
let seq = 0;
for (const name of CLASS_A_NAMES) {
  seq += 1;
  students.push({ id: `ST-DM${String(seq).padStart(3, '0')}`, name, email: emailFor(name), classId: CLS_A });
}
students.push({ id: S1, name: 'Aarav Sharma', email: 'student@demo.local', classId: CLS_B, existing: true });
for (const name of CLASS_B_NAMES) {
  seq += 1;
  students.push({ id: `ST-DM${String(seq).padStart(3, '0')}`, name, email: emailFor(name), classId: CLS_B });
}
const studentsA = students.filter((s) => s.classId === CLS_A);
const studentsB = students.filter((s) => s.classId === CLS_B);

const NEW_USER_IDS = [
  ...TEACHERS.map((t) => t.id),
  ...students.filter((s) => !s.existing).map((s) => s.id),
  PR2, PARENT, APPL1, APPL2, REQST,
];
const ALL_USER_IDS = [AD, PR, T1, S1, ...NEW_USER_IDS];

// ---------------------------------------------------------------------------
// question bank (exam-engine format: options = JSON array of strings,
// correctAnswer = JSON equal to the exact option text; the attempt runner sends
// the option text back verbatim and submitAttempt compares JSON.stringify)
// ---------------------------------------------------------------------------
const Q = [];
const q = (id, subject, type, difficulty, chapter, topic, bloom, questionText, options, correctAnswer, explanation, reviewStatus, tags) =>
  Q.push({ id, subject, type, difficulty, chapter, topic, bloom, questionText, options, correctAnswer, explanation, reviewStatus: reviewStatus || 'approved', tags: tags || [], createdBy: subjectOwner(subject) });

function subjectOwner(subject) {
  switch (subject) {
    case 'Physics': case 'Chemistry': return T2;
    case 'Mathematics': return T1;
    case 'Biology': return T3;
    default: return T4;
  }
}

// Physics - 10, all approved (used by the live + completed exams)
q('QBK-PHY01', 'Physics', 'mcq', 'easy', 'Laws of Motion', 'Newton second law', 'Apply',
  'A body of mass 5 kg is acted upon by a net force of 10 N. What is its acceleration?',
  ['1 m/s²', '2 m/s²', '5 m/s²', '50 m/s²'], '2 m/s²', 'a = F/m = 10/5 = 2 m/s².', 'approved', ['mechanics', 'class-11']);
q('QBK-PHY02', 'Physics', 'mcq', 'easy', 'Laws of Motion', 'Newton first law', 'Remember',
  "Newton's first law of motion is also known as the law of:",
  ['Inertia', 'Acceleration', 'Action and reaction', 'Conservation of energy'], 'Inertia',
  'A body stays at rest or in uniform motion unless acted on by an external force.', 'approved', ['mechanics']);
q('QBK-PHY03', 'Physics', 'mcq', 'easy', 'Laws of Motion', 'Impulse', 'Remember',
  'The SI unit of impulse is:', ['N s', 'N/s', 'J s', 'kg/s'], 'N s',
  'Impulse = force x time, so its unit is the newton-second.', 'approved', ['units']);
q('QBK-PHY04', 'Physics', 'true_false', 'medium', 'Laws of Motion', 'Newton third law', 'Understand',
  'Action and reaction forces act on the same body.', ['True', 'False'], 'False',
  'They are equal and opposite but act on two different bodies.', 'approved', ['mechanics']);
q('QBK-PHY05', 'Physics', 'mcq', 'medium', 'Laws of Motion', 'Impulse-momentum', 'Apply',
  'A ball of mass 0.2 kg moving at 10 m/s is brought to rest in 0.1 s. The average force on it is:',
  ['2 N', '20 N', '200 N', '0.2 N'], '20 N',
  'F = (change in momentum)/(time taken) = (0.2 x 10)/0.1 = 20 N.', 'approved', ['mechanics']);
q('QBK-PHY06', 'Physics', 'numerical', 'medium', 'Laws of Motion', 'Friction', 'Apply',
  'A 2 kg block slides on a horizontal surface with coefficient of kinetic friction 0.25. Find the frictional force in newtons. (g = 10 m/s²)',
  null, '5', 'f = μmg = 0.25 x 2 x 10 = 5 N.', 'approved', ['friction']);
q('QBK-PHY07', 'Physics', 'mcq', 'easy', 'Laws of Motion', 'Inertia', 'Remember',
  'Which quantity is a measure of the inertia of a body?', ['Mass', 'Weight', 'Velocity', 'Momentum'], 'Mass',
  'Inertia is directly proportional to mass.', 'approved', ['mechanics']);
q('QBK-PHY08', 'Physics', 'mcq', 'medium', 'Laws of Motion', 'Newton third law', 'Understand',
  'The forward thrust on a rocket is explained by:',
  ["Newton's third law", "Newton's first law", "Hooke's law", "Archimedes' principle"], "Newton's third law",
  'Exhaust gases are pushed backwards; the reaction pushes the rocket forwards.', 'approved', ['mechanics']);
q('QBK-PHY09', 'Physics', 'mcq', 'hard', 'Laws of Motion', 'Apparent weight', 'Apply',
  'A lift accelerates upward at 2 m/s². The apparent weight of a 50 kg person inside is (g = 10 m/s²):',
  ['400 N', '500 N', '600 N', '100 N'], '600 N', 'N = m(g + a) = 50 x 12 = 600 N.', 'approved', ['mechanics']);
q('QBK-PHY10', 'Physics', 'mcq', 'medium', 'Laws of Motion', 'Conservation of momentum', 'Understand',
  'Linear momentum of a system is conserved when:',
  ['No external force acts on the system', 'Kinetic energy is conserved', 'The collision is elastic', 'The masses are equal'],
  'No external force acts on the system', 'Momentum conservation follows from zero net external force.', 'approved', ['mechanics']);

// Chemistry - 6 (5 approved + 1 pending)
q('QBK-CHE01', 'Chemistry', 'mcq', 'easy', 'Chemical Bonding', 'Ionic bond', 'Remember',
  'A bond formed by the complete transfer of electrons from one atom to another is called:',
  ['Ionic bond', 'Covalent bond', 'Hydrogen bond', 'Metallic bond'], 'Ionic bond',
  'Electron transfer produces oppositely charged ions held by electrostatic attraction.', 'approved', ['bonding']);
q('QBK-CHE02', 'Chemistry', 'mcq', 'easy', 'Chemical Bonding', 'VSEPR', 'Understand',
  'The shape of a methane (CH4) molecule is:',
  ['Tetrahedral', 'Linear', 'Trigonal planar', 'Octahedral'], 'Tetrahedral',
  'Four bond pairs around sp3 carbon give a tetrahedral geometry.', 'approved', ['bonding']);
q('QBK-CHE03', 'Chemistry', 'mcq', 'medium', 'Chemical Bonding', 'Dipole moment', 'Analyse',
  'Which of the following molecules has a non-zero dipole moment?',
  ['H2O', 'CO2', 'CH4', 'BF3'], 'H2O', 'Water is bent, so the bond dipoles do not cancel.', 'approved', ['bonding']);
q('QBK-CHE04', 'Chemistry', 'true_false', 'medium', 'Chemical Bonding', 'Sigma and pi bonds', 'Understand',
  'A sigma bond is stronger than a pi bond.', ['True', 'False'], 'True',
  'Axial (head-on) overlap in a sigma bond is more effective than sideways overlap.', 'approved', ['bonding']);
q('QBK-CHE05', 'Chemistry', 'mcq', 'medium', 'Chemical Bonding', 'Hybridisation', 'Apply',
  'The hybridisation of each carbon atom in ethene (C2H4) is:',
  ['sp2', 'sp', 'sp3', 'sp3d'], 'sp2', 'Each carbon forms three sigma bonds and one pi bond.', 'approved', ['bonding']);
q('QBK-CHE06', 'Chemistry', 'short_answer', 'hard', 'Chemical Bonding', 'Octet rule', 'Evaluate',
  'State the octet rule and give one exception to it with reasoning.', null, null,
  null, 'pending', ['bonding', 'needs-review']);

// Mathematics - 6 (5 approved + 1 pending)
q('QBK-MAT01', 'Mathematics', 'mcq', 'easy', 'Sequences and Series', 'Arithmetic progression', 'Apply',
  'The 10th term of the arithmetic progression 3, 7, 11, … is:',
  ['39', '43', '37', '41'], '39', 'a + 9d = 3 + 9(4) = 39.', 'approved', ['ap']);
q('QBK-MAT02', 'Mathematics', 'mcq', 'easy', 'Sequences and Series', 'Sum of n terms', 'Apply',
  'The sum of the first 20 natural numbers is:', ['210', '200', '190', '420'], '210',
  'n(n+1)/2 = 20 x 21 / 2 = 210.', 'approved', ['ap']);
q('QBK-MAT03', 'Mathematics', 'mcq', 'easy', 'Sequences and Series', 'Geometric progression', 'Remember',
  'For the geometric progression 2, 6, 18, …, the common ratio is:', ['3', '2', '6', '1/3'], '3',
  'r = 6/2 = 3.', 'approved', ['gp']);
q('QBK-MAT04', 'Mathematics', 'numerical', 'medium', 'Sequences and Series', 'Infinite GP', 'Apply',
  'Find the sum of the infinite geometric series 1 + 1/2 + 1/4 + 1/8 + …', null, '2',
  'S = a/(1 - r) = 1/(1 - 0.5) = 2.', 'approved', ['gp']);
q('QBK-MAT05', 'Mathematics', 'mcq', 'easy', 'Sequences and Series', 'Arithmetic mean', 'Remember',
  'The arithmetic mean of 12 and 20 is:', ['16', '15', '18', '14'], '16', '(12 + 20)/2 = 16.', 'approved', ['ap']);
q('QBK-MAT06', 'Mathematics', 'long_answer', 'hard', 'Sequences and Series', 'Sum of an AP', 'Create',
  'Prove that the sum of the first n terms of an arithmetic progression is n/2 [2a + (n - 1)d].',
  null, null, null, 'pending', ['proof', 'needs-review']);

// Biology - 3 (2 approved + 1 pending)
q('QBK-BIO01', 'Biology', 'mcq', 'easy', 'Cell: The Unit of Life', 'Mitochondria', 'Remember',
  'Which organelle is known as the powerhouse of the cell?',
  ['Mitochondrion', 'Ribosome', 'Golgi body', 'Lysosome'], 'Mitochondrion',
  'Mitochondria generate most of the cell\u2019s ATP.', 'approved', ['cell']);
q('QBK-BIO02', 'Biology', 'mcq', 'medium', 'Photosynthesis', 'Pigments', 'Understand',
  'Which pigment is essential for the light reaction of photosynthesis?',
  ['Chlorophyll a', 'Carotene', 'Xanthophyll', 'Anthocyanin'], 'Chlorophyll a',
  'Chlorophyll a is the reaction-centre pigment; the rest are accessory pigments.', 'approved', ['photosynthesis']);
q('QBK-BIO03', 'Biology', 'short_answer', 'medium', 'Cell Cycle', 'Mitosis vs meiosis', 'Analyse',
  'Differentiate between mitosis and meiosis, giving two points of difference.', null, null,
  null, 'pending', ['cell-cycle', 'needs-review']);

// English - 3 (2 approved + 1 pending)
q('QBK-ENG01', 'English', 'mcq', 'easy', 'Vocabulary', 'Synonyms', 'Remember',
  "Choose the correct synonym of the word 'benevolent':",
  ['Kind', 'Hostile', 'Greedy', 'Timid'], 'Kind', 'Benevolent means well-meaning and kindly.', 'approved', ['vocabulary']);
q('QBK-ENG02', 'English', 'mcq', 'medium', 'Literary Devices', 'Figures of speech', 'Analyse',
  "Identify the figure of speech: 'The wind whispered through the trees.'",
  ['Personification', 'Simile', 'Hyperbole', 'Metaphor'], 'Personification',
  'A human action (whispering) is given to a non-human thing.', 'approved', ['literature']);
q('QBK-ENG03', 'English', 'long_answer', 'medium', 'Writing Skills', 'Paragraph writing', 'Create',
  'Write a paragraph of about 120 words on the importance of reading habits among teenagers.',
  null, null, null, 'pending', ['writing', 'needs-review']);

// History - 2 (1 approved + 1 pending)
q('QBK-HIS01', 'History', 'mcq', 'easy', 'Nationalism in India', 'Indian National Congress', 'Remember',
  'The Indian National Congress was founded in the year:', ['1885', '1875', '1905', '1920'], '1885',
  'It was founded in Bombay in December 1885.', 'approved', ['freedom-movement']);
q('QBK-HIS02', 'History', 'mcq', 'easy', 'Nationalism in India', 'Civil disobedience', 'Remember',
  'The Dandi March of 1930 was led by:',
  ['Mahatma Gandhi', 'Jawaharlal Nehru', 'Subhas Chandra Bose', 'Sardar Patel'], 'Mahatma Gandhi',
  'The march from Sabarmati to Dandi launched the Civil Disobedience Movement.', 'pending', ['freedom-movement', 'needs-review']);

const QBY = Object.fromEntries(Q.map((x) => [x.id, x]));

// ---------------------------------------------------------------------------
// timetable grid
// ---------------------------------------------------------------------------
const PERIODS = [
  ['09:00', '09:45'], ['09:45', '10:30'], ['10:45', '11:30'],
  ['11:30', '12:15'], ['13:00', '13:45'], ['13:45', '14:30'],
];
const SUBJECT_ROTA = [
  { id: SUB.math, teacher: T1 },
  { id: SUB.phy, teacher: T2 },
  { id: SUB.chem, teacher: T2 },
  { id: SUB.bio, teacher: T3 },
  { id: SUB.eng, teacher: T4 },
  { id: SUB.hist, teacher: T4 },
];

// ---------------------------------------------------------------------------
// completed-exam performance
// ---------------------------------------------------------------------------
// 10 of the 12 Class 11 - B students sat the mid-term; 10 questions x 10 marks.
const DONE_SCORES = [
  { sid: S1, correct: 9, violations: 0, minutes: 41 },               // Aarav Sharma - 90%
  { sid: studentsB[1].id, correct: 8, violations: 0, minutes: 44 },  // Isha Kapoor
  { sid: studentsB[2].id, correct: 7, violations: 1, minutes: 45 },  // Vivaan Malhotra
  { sid: studentsB[3].id, correct: 10, violations: 0, minutes: 36 }, // Tanvi Rao
  { sid: studentsB[4].id, correct: 6, violations: 0, minutes: 43 },  // Kabir Singh
  { sid: studentsB[5].id, correct: 8, violations: 0, minutes: 39 },  // Meera Bhattacharya
  { sid: studentsB[6].id, correct: 5, violations: 2, minutes: 45 },  // Aditya Verma
  { sid: studentsB[7].id, correct: 9, violations: 0, minutes: 38 },  // Shreya Mishra
  { sid: studentsB[8].id, correct: 4, violations: 1, minutes: 45 },  // Rehan Khan
  { sid: studentsB[9].id, correct: 7, violations: 0, minutes: 42 },  // Pooja Sinha
];
const DONE_QIDS = ['QBK-PHY01', 'QBK-PHY02', 'QBK-PHY03', 'QBK-PHY04', 'QBK-PHY05',
  'QBK-PHY06', 'QBK-PHY07', 'QBK-PHY08', 'QBK-PHY09', 'QBK-PHY10'];
const LIVE_QIDS = DONE_QIDS.slice(0, 8);
const SCHED_QIDS = ['QBK-MAT01', 'QBK-MAT02', 'QBK-MAT03', 'QBK-MAT04', 'QBK-MAT05'];
const DRAFT_QIDS = ['QBK-CHE01', 'QBK-CHE02', 'QBK-CHE03', 'QBK-CHE04', 'QBK-CHE05'];

function gradeOf(pct) {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
}
function wrongAnswerFor(question) {
  if (Array.isArray(question.options) && question.options.length) {
    const wrong = question.options.find((o) => o !== question.correctAnswer);
    return wrong != null ? wrong : question.options[0];
  }
  return '0';
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const dbName = (await c.query('select current_database() db, inet_server_port() port')).rows[0];
  if (dbName.db !== 'edusphere' || String(dbName.port) !== '54329') {
    throw new Error(`Refusing to run: expected scratch db edusphere@54329, got ${dbName.db}@${dbName.port}`);
  }

  const hash = await bcrypt.hash(PASSWORD, 10);
  const counts = {};
  const bump = (t, n) => { counts[t] = (counts[t] || 0) + n; };

  // Every DateTime column here is `timestamp without time zone`. Prisma (which the
  // backend reads through) treats those literals as UTC, but node-postgres writes a
  // JS Date out as a LOCAL wall-clock literal — which would land every date 5h30m
  // ahead of where the API thinks it is (a live exam reads as "not opened yet").
  // Sending the ISO string instead stores the UTC literal Prisma expects.
  const param = (v) => {
    if (v instanceof Date) return v.toISOString();
    if (Array.isArray(v)) return v.map(param);
    return win1252(v);
  };

  /** parameterised multi-row insert */
  async function insert(table, cols, rows) {
    if (!rows.length) return;
    const CHUNK = 200;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      const params = [];
      const tuples = slice.map((r) => {
        const ph = r.map((v) => { params.push(param(v)); return `$${params.length}`; });
        return `(${ph.join(',')})`;
      });
      await c.query(
        `INSERT INTO "${table}" (${cols.map((x) => `"${x}"`).join(',')}) VALUES ${tuples.join(',')} ON CONFLICT DO NOTHING`,
        params
      );
    }
    bump(table, rows.length);
  }

  // =========================================================================
  // 1. clean out everything this script owns
  // =========================================================================
  const D = async (sql, params) => c.query(sql, params);
  await D(`DELETE FROM "Result" WHERE "workspaceId" = ANY($1) OR "studentId" = ANY($2)`, [ALL_WS, ALL_USER_IDS]);
  await D(`DELETE FROM "AssessmentAttempt" WHERE "studentId" = ANY($1) OR "assignmentId" IN (SELECT id FROM "AssessmentAssignment" WHERE "workspaceId" = ANY($2))`, [ALL_USER_IDS, ALL_WS]);
  await D(`DELETE FROM "AssessmentAssignment" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "Test" WHERE id = ANY($1)`, [[TEST_SCHED, TEST_LIVE, TEST_DONE]]);
  await D(`DELETE FROM "Exam" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);          // cascades questions/attempts/answers
  await D(`DELETE FROM "Question" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "Material" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "UploadedFile" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "Attendance" WHERE "studentId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "Class" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);          // cascades roster/assignments/timetable
  await D(`DELETE FROM "TeacherSubject" WHERE "teacherId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "Subject" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "Department" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "Conversation" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);   // cascades participants/messages
  await D(`DELETE FROM "Notification" WHERE "workspaceId" = ANY($1) OR "userId" = ANY($2)`, [ALL_WS, ALL_USER_IDS]);
  await D(`DELETE FROM "CalendarEvent" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "LeaveRequest" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "SchoolLog" WHERE "userId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "AuditLog" WHERE "userId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "Log" WHERE "userId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "Invite" WHERE "workspaceId" = ANY($1) OR email LIKE '%@demo.local'`, [ALL_WS]);
  await D(`DELETE FROM "ParentStudentLink" WHERE "studentId" = ANY($1) OR "parentUserId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "StudentWorkspaceProfile" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "Student" WHERE "userId" = ANY($1)`, [ALL_USER_IDS]);
  await D(`DELETE FROM "WorkspaceMembership" WHERE "workspaceId" = ANY($1)`, [ALL_WS]);
  await D(`DELETE FROM "User" WHERE id = ANY($1)`, [NEW_USER_IDS]);
  await D(`DELETE FROM "Workspace" WHERE id = ANY($1)`, [[WS_RIVER, WS_PENDING]]);

  // =========================================================================
  // 2. workspaces
  // =========================================================================
  // An approved workspace keeps its original request payload in createdBy as
  // "JSON_REQ:<json>" — that is also where the join code lives (see
  // frontend/src/app/api/principal/join-request/route.ts).
  const wsMeta = {
    requesterId: PR, requesterName: 'Rohan Mehta', institutionType: 'School',
    description: 'CBSE senior secondary school in Pune with science and humanities streams.',
    contactName: 'Rohan Mehta', phone: '+91 98220 41122', altPhone: '',
    email: 'principal@demo.local', studentsCount: '501-1000', teachersCount: '51-100',
    academicType: 'Offline', country: 'India', state: 'Maharashtra', city: 'Pune',
    address: '14 Shivaji Nagar, Pune 411005', website: 'https://greenfield.example.in',
    socialLinks: {}, rejectionReason: '', code: 'EXM-GPS-2026', approvedAt: atDay(-240, 11, 0),
  };
  await c.query(
    `UPDATE "Workspace" SET name=$2, status='ACTIVE', "createdBy"=$3, "principalId"=$4,
       "institutionType"=$5, address=$6, "contactNumber"=$7, "contactEmail"=$8,
       "academicYear"=$9, term=$10, semester=$11 WHERE id=$1`,
    [WS, 'Greenfield Public School', `JSON_REQ:${JSON.stringify(wsMeta)}`, PR, 'School',
      '14 Shivaji Nagar, Pune 411005', '+91 20 2553 1100', 'office@greenfield.example.in',
      '2026-27', 'Term 2', 'Semester 1']
  );

  const riverMeta = {
    requesterId: PR2, requesterName: 'Lakshmi Menon', institutionType: 'College',
    description: 'Junior college offering science and commerce streams.',
    contactName: 'Lakshmi Menon', phone: '+91 98450 77231', altPhone: '',
    email: 'riverside.principal@demo.local', studentsCount: '201-500', teachersCount: '11-50',
    academicType: 'Hybrid', country: 'India', state: 'Karnataka', city: 'Bengaluru',
    address: '7 Riverside Road, Bengaluru 560001', website: '', socialLinks: {},
    rejectionReason: '', code: 'EXM-RJC-4418', approvedAt: atDay(-45, 10, 30),
  };
  const pendingMeta = {
    requesterId: REQST, requesterName: 'Rajesh Gupta', institutionType: 'Tuition Center',
    description: 'NEET and JEE coaching centre looking to move its tests online.',
    contactName: 'Rajesh Gupta', phone: '+91 99710 55204', altPhone: '+91 11 4455 2210',
    email: 'rajesh.gupta@demo.local', studentsCount: '51-200', teachersCount: '1-10',
    academicType: 'Offline', country: 'India', state: 'Delhi', city: 'New Delhi',
    address: '22 Karol Bagh, New Delhi 110005', website: 'https://sunrisecoaching.example.in',
    socialLinks: { instagram: 'https://instagram.com/sunrisecoaching' }, rejectionReason: '',
  };
  await insert('Workspace',
    ['id', 'name', 'createdBy', 'principalId', 'status', 'institutionType', 'address', 'contactNumber', 'contactEmail', 'academicYear', 'term', 'createdAt'],
    [
      [WS_RIVER, 'Riverside Junior College', `JSON_REQ:${JSON.stringify(riverMeta)}`, PR2, 'ACTIVE', 'College',
        '7 Riverside Road, Bengaluru 560001', '+91 80 4123 7788', 'office@riverside.example.in', '2026-27', 'Term 2', atDay(-45, 10, 30)],
      [WS_PENDING, 'Sunrise Coaching Institute', `JSON_REQ:${JSON.stringify(pendingMeta)}`, null, 'PENDING', null,
        null, null, null, null, null, atDay(-3, 16, 45)],
    ]);

  // =========================================================================
  // 3. users
  // =========================================================================
  const userRows = [];
  const pushUser = (id, name, email, role, workspaceId, mode, createdAt) =>
    userRows.push([id, name, email, hash, role, true, 'ACTIVE', workspaceId, mode, false, createdAt]);

  for (const t of TEACHERS) pushUser(t.id, t.name, t.email, 'teacher', WS, 'teacher', atDay(-200, 9, 0));
  students.filter((s) => !s.existing).forEach((s, i) =>
    pushUser(s.id, s.name, s.email, 'student', WS, 'student', atDay(-180 + i, 9, 30)));
  pushUser(PR2, 'Lakshmi Menon', 'riverside.principal@demo.local', 'principal', WS_RIVER, 'principal', atDay(-45, 10, 30));
  pushUser(PARENT, 'Sunita Sharma', 'sunita.sharma@demo.local', 'parent', WS, null, atDay(-150, 18, 0));
  pushUser(APPL1, 'Deepak Verma', 'deepak.verma@demo.local', 'student', null, null, atDay(-5, 20, 10));
  pushUser(APPL2, 'Ishita Banerjee', 'ishita.banerjee@demo.local', 'student', null, null, atDay(-2, 19, 25));
  pushUser(REQST, 'Rajesh Gupta', 'rajesh.gupta@demo.local', 'student', null, null, atDay(-3, 16, 40));

  await insert('User',
    ['id', 'name', 'email', 'passwordHash', 'role', 'isActive', 'status', 'workspaceId', 'mode', 'firstLogin', 'createdAt'],
    userRows);

  // keep the pre-existing four in a known-good state
  await c.query(`UPDATE "User" SET "passwordHash"=$1, "isActive"=true, status='ACTIVE', "firstLogin"=false WHERE id = ANY($2)`,
    [hash, [AD, PR, T1, S1]]);
  await c.query(`UPDATE "User" SET mode='teacher' WHERE id=$1`, [T1]);

  // memberships
  const memberRows = [
    [crypto.randomUUID(), PR, WS, 'principal'],
    [crypto.randomUUID(), T1, WS, 'teacher'],
    ...TEACHERS.map((t) => [crypto.randomUUID(), t.id, WS, 'teacher']),
    ...students.map((s) => [crypto.randomUUID(), s.id, WS, 'student']),
    [crypto.randomUUID(), PARENT, WS, 'parent'],
    [crypto.randomUUID(), PR2, WS_RIVER, 'principal'],
  ];
  await insert('WorkspaceMembership', ['id', 'userId', 'workspaceId', 'role'], memberRows);

  // student workspace profiles (metadata shape read by studentProfile.service)
  await insert('StudentWorkspaceProfile', ['id', 'userId', 'workspaceId', 'metadata'],
    students.map((s, i) => [crypto.randomUUID(), s.id, WS, JSON.stringify({
      rollNumber: `${s.classId === CLS_A ? '11A' : '11B'}-${String((i % 12) + 1).padStart(2, '0')}`,
      className: s.classId === CLS_A ? 'Class 11 – A' : 'Class 11 – B',
      section: s.classId === CLS_A ? 'A' : 'B',
      academicYear: '2026-27',
      mobileNumber: `+91 9${String(80000000 + i * 1237).slice(0, 9)}`,
      parentName: s.id === S1 ? 'Sunita Sharma' : `${s.name.split(' ').slice(-1)[0]} (guardian)`,
      parentMobile: `+91 9${String(70000000 + i * 977).slice(0, 9)}`,
      profilePhoto: '',
      assessmentNotifications: true,
      assignmentNotifications: true,
      announcementNotifications: true,
    })]));

  // legacy Student profile rows (frontend/src/lib/results-service.ts needs one or it 404s)
  await insert('Student', ['id', 'userId', 'createdAt'],
    students.map((s) => [`stu_${s.id.toLowerCase().replace(/-/g, '')}`, s.id, atDay(-180, 9, 30)]));

  // =========================================================================
  // 4. departments, subjects, classes
  // =========================================================================
  await insert('Department', ['id', 'name', 'workspaceId', 'createdAt'], [
    [DEP_SCI, 'Science', WS, atDay(-210, 10, 0)],
    [DEP_HUM, 'Humanities', WS, atDay(-210, 10, 5)],
  ]);
  await insert('Subject', ['id', 'name', 'code', 'workspaceId', 'departmentId', 'createdAt'], [
    [SUB.math, 'Mathematics', 'MAT11', WS, DEP_SCI, atDay(-209, 10, 0)],
    [SUB.phy, 'Physics', 'PHY11', WS, DEP_SCI, atDay(-209, 10, 2)],
    [SUB.chem, 'Chemistry', 'CHE11', WS, DEP_SCI, atDay(-209, 10, 4)],
    [SUB.bio, 'Biology', 'BIO11', WS, DEP_SCI, atDay(-209, 10, 6)],
    [SUB.eng, 'English Core', 'ENG11', WS, DEP_HUM, atDay(-209, 10, 8)],
    [SUB.hist, 'History', 'HIS11', WS, DEP_HUM, atDay(-209, 10, 10)],
  ]);
  await insert('TeacherSubject', ['id', 'teacherId', 'subjectId', 'createdAt'], [
    [crypto.randomUUID(), T1, SUB.math, atDay(-208, 10, 0)],
    [crypto.randomUUID(), T2, SUB.phy, atDay(-208, 10, 1)],
    [crypto.randomUUID(), T2, SUB.chem, atDay(-208, 10, 2)],
    [crypto.randomUUID(), T3, SUB.bio, atDay(-208, 10, 3)],
    [crypto.randomUUID(), T3, SUB.chem, atDay(-208, 10, 4)],
    [crypto.randomUUID(), T4, SUB.eng, atDay(-208, 10, 5)],
    [crypto.randomUUID(), T4, SUB.hist, atDay(-208, 10, 6)],
  ]);
  await insert('Class', ['id', 'name', 'workspaceId', 'departmentId', 'createdAt'], [
    [CLS_A, 'Class 11 – A', WS, DEP_SCI, atDay(-205, 9, 0)],
    [CLS_B, 'Class 11 – B', WS, DEP_SCI, atDay(-205, 9, 5)],
  ]);
  await insert('ClassTeacher', ['id', 'classId', 'teacherId', 'createdAt'], [
    [crypto.randomUUID(), CLS_A, T3, atDay(-205, 9, 10)],
    [crypto.randomUUID(), CLS_A, T4, atDay(-205, 9, 11)],
    [crypto.randomUUID(), CLS_B, T1, atDay(-205, 9, 12)],
    [crypto.randomUUID(), CLS_B, T2, atDay(-205, 9, 13)],
  ]);
  await insert('ClassStudent', ['id', 'classId', 'studentId', 'createdAt'],
    students.map((s, i) => [crypto.randomUUID(), s.classId, s.id, atDay(-204, 9, i % 60)]));

  // =========================================================================
  // 5. timetable (dayOfWeek 0=Sun..6=Sat, "HH:mm" strings; Sat is a half day)
  // =========================================================================
  const slots = [];
  for (const [classId, offset, room] of [[CLS_A, 0, 'Room 201'], [CLS_B, 3, 'Room 204']]) {
    for (let day = 1; day <= 6; day++) {
      const periodCount = day === 6 ? 3 : PERIODS.length;
      for (let p = 0; p < periodCount; p++) {
        const subject = SUBJECT_ROTA[(p + day + offset) % SUBJECT_ROTA.length];
        slots.push([crypto.randomUUID(), WS, classId, subject.id, subject.teacher, day,
          PERIODS[p][0], PERIODS[p][1], room, null, PR, atDay(-200, 12, 0)]);
      }
    }
  }
  await insert('TimetableSlot',
    ['id', 'workspaceId', 'classId', 'subjectId', 'teacherId', 'dayOfWeek', 'startTime', 'endTime', 'room', 'meetingUrl', 'createdByUserId', 'createdAt'],
    slots);

  // =========================================================================
  // 6. attendance - last 15 school days, stored at local midnight
  // =========================================================================
  const schoolDays = lastSchoolDays(15);
  const attendance = [];
  // Aarav: 13 present, 1 late, 1 absent  -> 86.7% counting 'present' only,
  // 93.3% on screens that count 'late' as present.
  const aaravPlan = schoolDays.map((_, i) => (i === 4 ? 'absent' : i === 9 ? 'late' : 'present'));
  students.forEach((s, si) => {
    const marker = s.classId === CLS_A ? T3 : T1;
    schoolDays.forEach((d, di) => {
      let status = 'present';
      if (s.id === S1) status = aaravPlan[di];
      else {
        const roll = (si * 7 + di * 13) % 23;
        if (roll === 0) status = 'absent';
        else if (roll === 5) status = 'late';
        else if (roll === 11) status = 'leave';
      }
      const isToday = d.getTime() === dayStart(NOW).getTime();
      attendance.push([crypto.randomUUID(), s.classId, s.id, d, status, marker, marker, !isToday, d]);
    });
  });
  await insert('Attendance',
    ['id', 'classId', 'studentId', 'date', 'status', 'markedByUserId', 'lastUpdatedBy', 'isLocked', 'createdAt'],
    attendance);

  // =========================================================================
  // 7. question bank
  // =========================================================================
  await insert('Question',
    ['id', 'workspaceId', 'createdByUserId', 'type', 'difficulty', 'subject', 'chapter', 'topic',
      'learningOutcome', 'bloomLevel', 'tags', 'questionText', 'options', 'correctAnswer',
      'explanation', 'version', 'isArchived', 'reviewStatus', 'reviewNote', 'createdAt', 'updatedAt'],
    Q.map((x, i) => [x.id, WS, x.createdBy, x.type, x.difficulty, x.subject, x.chapter, x.topic,
      `Able to ${(x.bloom || 'Understand').toLowerCase()} ${x.topic}`, x.bloom,
      x.tags, x.questionText,
      x.options ? JSON.stringify(x.options) : null,
      x.correctAnswer != null ? JSON.stringify(x.correctAnswer) : null,
      x.explanation, 1, false, x.reviewStatus,
      x.reviewStatus === 'pending' ? 'Awaiting principal review.' : null,
      atDay(-60 + i, 15, 0), atDay(-60 + i, 15, 0)]));

  // =========================================================================
  // 8. exams
  // =========================================================================
  const liveStart = shift(-minutes(5));
  const liveEnd = shift(hours(3));
  const schedStart = atDay(2, 10, 0);
  const schedEnd = atDay(2, 11, 0);
  const doneStart = atDay(-7, 10, 0);
  const doneEnd = atDay(-7, 11, 30);

  await insert('Exam',
    ['id', 'workspaceId', 'classId', 'createdByUserId', 'title', 'description', 'examType', 'subject',
      'durationMinutes', 'passingPercentage', 'shuffleQuestions', 'shuffleOptions', 'status',
      'reviewStatus', 'reviewNote', 'scheduledStart', 'scheduledEnd', 'createdAt', 'updatedAt'],
    [
      [EXAM_DRAFT, WS, CLS_B, T2, 'Chemistry Unit Test 2 – Chemical Bonding',
        'Covers ionic and covalent bonding, VSEPR shapes and hybridisation. Draft – not yet sent for approval.',
        'unit_test', 'Chemistry', 30, 35, false, false, 'draft', 'pending',
        'Submitted to the principal for review.', null, null, atDay(-2, 17, 20), atDay(-1, 9, 15)],
      [EXAM_SCHED, WS, CLS_B, T1, 'Mathematics Class Test – Sequences and Series',
        'Arithmetic and geometric progressions. Bring a non-programmable calculator.',
        'class_test', 'Mathematics', 40, 40, false, false, 'published', 'approved', null,
        schedStart, schedEnd, atDay(-4, 16, 0), atDay(-4, 16, 30)],
      [EXAM_LIVE, WS, CLS_B, T2, 'Physics Class Test – Laws of Motion',
        'Eight questions on Newton\u2019s laws, friction and momentum. 30 minutes once you begin.',
        'class_test', 'Physics', 30, 40, false, false, 'published', 'approved', null,
        liveStart, liveEnd, atDay(-3, 11, 0), shift(-hours(1))],
      [EXAM_DONE, WS, CLS_B, T2, 'Physics Mid-Term Examination',
        'Mid-term assessment on mechanics. Results published.',
        'unit_test', 'Physics', 45, 40, false, false, 'published', 'approved', null,
        doneStart, doneEnd, atDay(-21, 10, 0), atDay(-7, 12, 0)],
    ]);

  const examQuestions = [];
  const addEQ = (examId, qids, marks) => qids.forEach((qid, i) =>
    examQuestions.push([crypto.randomUUID(), examId, qid, i, marks, 0]));
  addEQ(EXAM_DRAFT, DRAFT_QIDS, 5);
  addEQ(EXAM_SCHED, SCHED_QIDS, 4);
  addEQ(EXAM_LIVE, LIVE_QIDS, 5);
  addEQ(EXAM_DONE, DONE_QIDS, 10);
  await insert('ExamQuestion', ['id', 'examId', 'questionId', 'order', 'marks', 'negativeMarks'], examQuestions);

  // attempts + answers for the completed exam
  const attempts = [];
  const answers = [];
  const resultRows = [];
  const ranked = [...DONE_SCORES].sort((a, b) => b.correct - a.correct || (a.sid === S1 ? -1 : 1));
  const rankBySid = Object.fromEntries(ranked.map((r, i) => [r.sid, i + 1]));
  const FEEDBACK = {
    10: 'Flawless paper. Excellent command of mechanics.',
    9: 'Very strong performance — only a small slip in the numerical section.',
    8: 'Good grasp of the laws of motion; revise impulse–momentum problems.',
    7: 'Solid attempt. Practise apparent-weight and friction numericals.',
    6: 'Fair attempt. Revise the third law and conservation of momentum.',
    5: 'Needs work on numericals; attend the Thursday remedial session.',
    4: 'Below expectation. Please meet the subject teacher this week.',
  };

  DONE_SCORES.forEach((row, si) => {
    const attemptId = `ATT-DONE-${String(si + 1).padStart(2, '0')}`;
    const startedAt = new Date(doneStart.getTime() + minutes(si % 4));
    const submittedAt = new Date(startedAt.getTime() + minutes(row.minutes));
    const score = row.correct * 10;
    const pct = score; // 10 questions x 10 marks = 100
    attempts.push([attemptId, EXAM_DONE, row.sid, startedAt, submittedAt, 'evaluated',
      score, 100, pct, row.violations, 0, startedAt]);

    DONE_QIDS.forEach((qid, j) => {
      const question = QBY[qid];
      const correct = ((j + si) % 10) < row.correct;
      const selected = correct ? question.correctAnswer : wrongAnswerFor(question);
      answers.push([crypto.randomUUID(), attemptId, qid, JSON.stringify(selected),
        correct, correct ? 10 : 0, j === 5 && si % 3 === 0, submittedAt]);
    });

    resultRows.push([`res_${attemptId.toLowerCase().replace(/-/g, '')}`, WS, row.sid, EXAM_DONE, 'Physics',
      score, 100, pct, gradeOf(pct), rankBySid[row.sid], pct >= 40 ? 'Passed' : 'Failed',
      FEEDBACK[row.correct] || 'Keep practising.', row.minutes, submittedAt]);
  });

  await insert('ExamAttempt',
    ['id', 'examId', 'studentId', 'startedAt', 'submittedAt', 'status', 'score', 'totalMarks',
      'percentage', 'violationCount', 'timeRemainingSeconds', 'createdAt'], attempts);
  await insert('ExamAnswer',
    ['id', 'attemptId', 'questionId', 'selectedAnswer', 'isCorrect', 'marksAwarded', 'markedForReview', 'updatedAt'],
    answers);
  await insert('Result',
    ['id', 'workspaceId', 'studentId', 'examId', 'subject', 'score', 'totalMarks', 'percentage',
      'grade', 'rank', 'status', 'feedback', 'timeTaken', 'createdAt'], resultRows);

  // =========================================================================
  // 9. legacy assessment mirror
  //    (the student dashboard, its upcoming-exams list and the principal
  //     ongoing-assessments screen read Test/AssessmentAssignment/AssessmentAttempt,
  //     not the Exam engine tables)
  // =========================================================================
  await insert('Test', ['id', 'title', 'duration', 'instructions', 'createdBy', 'createdAt'], [
    [TEST_SCHED, 'Mathematics Class Test – Sequences and Series', 40,
      '1. Five questions, four marks each.\n2. Non-programmable calculators allowed.\n3. No negative marking.', T1, atDay(-4, 16, 0)],
    [TEST_LIVE, 'Physics Class Test – Laws of Motion', 30,
      '1. Eight questions, five marks each.\n2. The timer starts when you open the paper.\n3. Tab switches are recorded.', T2, atDay(-3, 11, 0)],
    [TEST_DONE, 'Physics Mid-Term Examination', 45,
      '1. Ten questions, ten marks each.\n2. Show your working on the rough sheet.', T2, atDay(-21, 10, 0)],
  ]);
  await insert('AssessmentAssignment',
    ['id', 'testId', 'workspaceId', 'assignedByType', 'assignedByUserId', 'assignedByName',
      'assignedAt', 'tutorInstructions', 'scheduleWindowStart', 'scheduleWindowEnd', 'isReady'],
    [
      [AA_SCHED, TEST_SCHED, WS, 'tutor', T1, 'Kavya Iyer', atDay(-4, 16, 5),
        'Revise the worked examples from chapter 9 before the test.', schedStart, schedEnd, true],
      [AA_LIVE, TEST_LIVE, WS, 'tutor', T2, 'Vikram Rao', atDay(-3, 11, 5),
        'Keep a rough sheet ready. The window closes in three hours.', liveStart, liveEnd, true],
      [AA_DONE, TEST_DONE, WS, 'tutor', T2, 'Vikram Rao', atDay(-21, 10, 5),
        'Mid-term paper for Class 11 – B.', doneStart, doneEnd, true],
    ]);

  const legacyAttempts = [];
  const legacyResults = [];
  DONE_SCORES.forEach((row, si) => {
    const id = `AAT-DONE-${String(si + 1).padStart(2, '0')}`;
    const startedAt = new Date(doneStart.getTime() + minutes(si % 4));
    const submittedAt = new Date(startedAt.getTime() + minutes(row.minutes));
    legacyAttempts.push([id, row.sid, AA_DONE, row.violations, startedAt, submittedAt, 'evaluated',
      `stu_${row.sid.toLowerCase().replace(/-/g, '')}`, row.correct * 10, 100, row.correct * 10,
      rankBySid[row.sid], startedAt]);
    legacyResults.push([crypto.randomUUID(), id, row.correct * 10, 100, submittedAt,
      FEEDBACK[row.correct] || 'Keep practising.']);
  });
  await insert('AssessmentAttempt',
    ['id', 'studentId', 'assignmentId', 'focusLoss', 'startedAt', 'submittedAt', 'status',
      'profileStudentId', 'obtainedMarks', 'totalMarks', 'percentage', 'rank', 'createdAt'],
    legacyAttempts);
  await insert('AssessmentResult', ['id', 'attemptId', 'score', 'maxScore', 'evaluatedAt', 'feedback'], legacyResults);

  // =========================================================================
  // 10. assignments, rubrics, submissions
  // =========================================================================
  await insert('Assignment',
    ['id', 'title', 'description', 'dueDate', 'classId', 'createdByUserId', 'createdRole',
      'createdAt', 'subject', 'attachments', 'status', 'marks', 'teacherId'],
    [
      [ASG1, 'Physics Lab Report – Verification of Newton\u2019s Second Law',
        'Write up the trolley-and-pulley experiment: aim, apparatus, observations table, graph of acceleration against force, sources of error and conclusion. Submit as a single PDF.',
        atDay(-3, 23, 59), CLS_B, T2, 'teacher', atDay(-12, 15, 0), 'Physics', [], 'PUBLISHED', 25, T2],
      [ASG2, 'Mathematics Worksheet – Sequences and Series',
        'Solve all twenty problems from worksheet 9B. Show every step; answers alone will not be marked.',
        atDay(5, 23, 59), CLS_B, T1, 'teacher', atDay(-2, 14, 30), 'Mathematics', [], 'PUBLISHED', 20, T1],
    ]);

  const RUB1 = 'RUB-PHY001';
  const RUB2 = 'RUB-MAT001';
  await insert('Rubric', ['id', 'assignmentId', 'title', 'createdByUserId', 'createdAt'], [
    [RUB1, ASG1, 'Lab report rubric', T2, atDay(-12, 15, 10)],
    [RUB2, ASG2, 'Worksheet rubric', T1, atDay(-2, 14, 40)],
  ]);
  const criteria1 = [
    ['RBC-P1', 'Aim, apparatus and procedure', 5, 0],
    ['RBC-P2', 'Observation table and readings', 7, 1],
    ['RBC-P3', 'Graph and calculation of acceleration', 8, 2],
    ['RBC-P4', 'Sources of error and conclusion', 5, 3],
  ];
  const criteria2 = [
    ['RBC-M1', 'Correctness of answers', 10, 0],
    ['RBC-M2', 'Method and steps shown', 6, 1],
    ['RBC-M3', 'Presentation and neatness', 4, 2],
  ];
  await insert('RubricCriterion', ['id', 'rubricId', 'title', 'maxPoints', 'order'],
    [...criteria1.map((x) => [x[0], RUB1, x[1], x[2], x[3]]),
    ...criteria2.map((x) => [x[0], RUB2, x[1], x[2], x[3]])]);

  // 8 submissions on the physics lab report: 5 graded (incl. Aarav), 1 late, 1 plagiarism-flagged
  const subPlan = [
    { sid: S1, sub: -4, status: 'reviewed', marks: 22, scores: [5, 6, 7, 4], plagiarism: 'checked', pscore: 4.2, fb: 'Clear report and an accurate graph. Mention instrument least count next time.' },
    { sid: studentsB[1].id, sub: -4, status: 'reviewed', marks: 24, scores: [5, 7, 8, 4], plagiarism: 'checked', pscore: 2.8, fb: 'Excellent write-up, well presented.' },
    { sid: studentsB[3].id, sub: -5, status: 'reviewed', marks: 23, scores: [5, 6, 8, 4], plagiarism: 'checked', pscore: 3.1, fb: 'Very good. Graph scaling could be improved.' },
    { sid: studentsB[5].id, sub: -4, status: 'reviewed', marks: 19, scores: [4, 5, 6, 4], plagiarism: 'not_checked', pscore: null, fb: 'Good effort; the error analysis is thin.' },
    { sid: studentsB[7].id, sub: -3, status: 'reviewed', marks: 21, scores: [4, 6, 7, 4], plagiarism: 'checked', pscore: 5.6, fb: 'Neat report. Double-check the units in the table.' },
    { sid: studentsB[2].id, sub: -3, status: 'submitted', marks: null, scores: null, plagiarism: 'pending', pscore: null, fb: null },
    { sid: studentsB[6].id, sub: -1, status: 'late', marks: null, scores: null, plagiarism: 'not_checked', pscore: null, fb: null },
    { sid: studentsB[8].id, sub: -4, status: 'submitted', marks: null, scores: null, plagiarism: 'flagged', pscore: 68.4, fb: null },
  ];
  const submissions = [];
  const rubricScores = [];
  subPlan.forEach((p, i) => {
    const id = `SUB-PHY-${String(i + 1).padStart(2, '0')}`;
    const submittedAt = atDay(p.sub, 20, 10 + i * 7);
    submissions.push([id, ASG1, p.sid, `/uploads/lab-report-${p.sid.toLowerCase()}.pdf`, submittedAt, submittedAt,
      'Lab report attached. Experiment performed on the inclined track in Physics Lab 2.', [],
      p.marks, p.status, p.fb, p.status === 'reviewed' ? T2 : null,
      p.status === 'reviewed' ? atDay(p.sub + 2, 11, 0) : null,
      p.plagiarism, p.pscore,
      p.plagiarism === 'flagged' ? 'https://plagiarism.example.com/report/SUB-PHY-08' : null,
      p.plagiarism === 'not_checked' ? null : atDay(p.sub + 1, 9, 0)]);
    if (p.scores) {
      criteria1.forEach((crit, ci) => rubricScores.push([crypto.randomUUID(), id, crit[0], p.scores[ci],
        ci === 2 ? 'Graph drawn to scale with the slope worked out.' : null, atDay(p.sub + 2, 11, 0)]));
    }
  });
  // two un-graded submissions on the maths worksheet
  [studentsB[1].id, studentsB[3].id].forEach((sid, i) => {
    const id = `SUB-MAT-${String(i + 1).padStart(2, '0')}`;
    const submittedAt = atDay(-1, 21, 15 + i * 11);
    submissions.push([id, ASG2, sid, `/uploads/worksheet-9b-${sid.toLowerCase()}.pdf`, submittedAt, submittedAt,
      'Worksheet 9B completed — all twenty problems.', [], null, 'submitted', null, null, null,
      'not_checked', null, null, null]);
  });
  await insert('AssignmentSubmission',
    ['id', 'assignmentId', 'studentId', 'fileUrl', 'submittedAt', 'updatedAt', 'textSubmission',
      'uploadedFiles', 'marksObtained', 'status', 'feedbackComment', 'reviewedByUserId', 'reviewedAt',
      'plagiarismStatus', 'plagiarismScore', 'plagiarismReportUrl', 'plagiarismCheckedAt'],
    submissions);
  await insert('RubricScore', ['id', 'submissionId', 'criterionId', 'points', 'comment', 'updatedAt'], rubricScores);

  await insert('AssignmentFeedback', ['id', 'assignmentId', 'comment', 'createdByUserId', 'createdAt'], [
    [crypto.randomUUID(), ASG1,
      'Good rubric design. Please make sure the flagged submission is discussed with the student before marks are entered.',
      PR, atDay(-2, 12, 30)],
  ]);

  // =========================================================================
  // 11. materials (real files on disk under UPLOADS_DIR, storage key = uuid+ext)
  // =========================================================================
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const files = [
    {
      id: 'UPF-PHY001', key: `${crypto.randomUUID()}.txt`, name: 'laws-of-motion-notes.txt', mime: 'text/plain',
      body: [
        'GREENFIELD PUBLIC SCHOOL — CLASS 11 PHYSICS',
        'Chapter 5: Laws of Motion — revision notes',
        '',
        '1. First law (inertia): a body continues at rest or in uniform motion unless',
        '   an external unbalanced force acts on it.',
        '2. Second law: F = dp/dt = ma for constant mass. SI unit newton (N).',
        '3. Third law: action and reaction are equal, opposite, and act on different bodies.',
        '4. Impulse J = F.dt = change in momentum. SI unit N s.',
        '5. Friction: f(static) <= uN, f(kinetic) = uN.',
        '6. Momentum is conserved when the net external force on the system is zero.',
        '',
        'Worked example: a 5 kg body under a 10 N net force accelerates at 2 m/s^2.',
      ].join('\n'),
      title: 'Laws of Motion – revision notes', type: 'NOTES', subject: 'Physics',
      chapter: 'Laws of Motion', topic: 'Revision', views: 37, downloads: 12,
    },
    {
      id: 'UPF-MAT001', key: `${crypto.randomUUID()}.txt`, name: 'sequences-worksheet-9b.txt', mime: 'text/plain',
      body: [
        'GREENFIELD PUBLIC SCHOOL — CLASS 11 MATHEMATICS',
        'Worksheet 9B: Sequences and Series',
        '',
        '1. Find the 10th term of the AP 3, 7, 11, ...',
        '2. Find the sum of the first 20 natural numbers.',
        '3. The GP 2, 6, 18, ... — find the common ratio and the 7th term.',
        '4. Sum the infinite GP 1 + 1/2 + 1/4 + ...',
        '5. Insert three arithmetic means between 4 and 20.',
        '',
        'Show all steps. Answers without working will not be marked.',
      ].join('\n'),
      title: 'Worksheet 9B – Sequences and Series', type: 'NOTES', subject: 'Mathematics',
      chapter: 'Sequences and Series', topic: 'Practice', views: 21, downloads: 18,
    },
  ];
  for (const f of files) fs.writeFileSync(path.join(UPLOADS_DIR, f.key), f.body, 'utf8');

  await insert('UploadedFile',
    ['id', 'workspaceId', 'uploadedByUserId', 'originalName', 'mimeType', 'sizeBytes', 'storageKey', 'createdAt'],
    files.map((f, i) => [f.id, WS, i === 0 ? T2 : T1, f.name, f.mime, Buffer.byteLength(f.body), f.key, atDay(-14 + i, 16, 0)]));

  await insert('Material',
    ['id', 'title', 'type', 'fileUrl', 'uploadedFileId', 'subject', 'chapter', 'topic', 'workspaceId',
      'classId', 'uploadedByUserId', 'visibility', 'scheduledAt', 'viewCount', 'downloadCount', 'uploadDate'],
    [
      ['MAT-PHY001', files[0].title, files[0].type, `/api/materials/file/${files[0].id}`, files[0].id,
        files[0].subject, files[0].chapter, files[0].topic, WS, CLS_B, T2, 'published', null,
        files[0].views, files[0].downloads, atDay(-14, 16, 5)],
      ['MAT-MAT001', files[1].title, files[1].type, `/api/materials/file/${files[1].id}`, files[1].id,
        files[1].subject, files[1].chapter, files[1].topic, WS, CLS_B, T1, 'published', null,
        files[1].views, files[1].downloads, atDay(-13, 16, 5)],
      ['MAT-LNK001', 'NCERT Physics Part 1 – Chapter 5 (official PDF)', 'LINK',
        'https://ncert.nic.in/textbook/pdf/keph105.pdf', null, 'Physics', 'Laws of Motion',
        'Reference text', WS, CLS_B, T2, 'published', null, 54, 0, atDay(-10, 9, 30)],
    ]);

  // =========================================================================
  // 12. calendar events
  // =========================================================================
  await insert('CalendarEvent',
    ['id', 'workspaceId', 'title', 'description', 'eventType', 'startDate', 'endDate', 'createdByUserId', 'createdAt'],
    [
      ['CAL-HOL001', WS, 'Guru Nanak Jayanti – school closed', 'The school and the library remain closed for the day.',
        'holiday', atDay(10, 0, 0), atDay(10, 23, 59), PR, atDay(-30, 11, 0)],
      ['CAL-PTM001', WS, 'Parent–Teacher Meeting – Class 11',
        'Mid-term report cards will be handed over. Slots of 10 minutes per parent, 09:30 to 13:00.',
        'ptm', atDay(6, 9, 30), atDay(6, 13, 0), PR, atDay(-15, 10, 0)],
      ['CAL-EXM001', WS, 'Physics Class Test – Class 11 – B', 'Online test, window open for three hours.',
        'other', liveStart, liveEnd, PR, atDay(-3, 11, 10)],
      ['CAL-EXM002', WS, 'Mathematics Class Test – Class 11 – B', 'Sequences and series, 40 minutes.',
        'other', schedStart, schedEnd, PR, atDay(-4, 16, 10)],
      ['CAL-MTG001', WS, 'Staff meeting – mid-term review', 'All teaching staff. Staff room, 15:30.',
        'meeting', atDay(3, 15, 30), atDay(3, 16, 30), PR, atDay(-5, 12, 0)],
      ['CAL-WRK001', WS, 'Science exhibition briefing', 'Workshop for Class 11 project groups.',
        'workshop', atDay(-6, 14, 0), atDay(-6, 16, 0), PR, atDay(-20, 10, 0)],
    ]);

  // =========================================================================
  // 13. announcements (Notification rows: type='announcement', actionUrl = author,
  //     isRead=false means Published, true means Archived) + audience copies
  // =========================================================================
  const announcements = [
    ['NTF-ANN001', 'Mid-term report cards and PTM schedule',
      'Mid-term report cards for Class 11 will be handed over at the Parent–Teacher Meeting. Parents are requested to book a slot with the class teacher by Friday.',
      false, atDay(-1, 9, 15)],
    ['NTF-ANN002', 'Annual science exhibition – entries open',
      'Entries for the annual science exhibition are open until the end of the month. Teams of up to four students may register with their subject teacher.',
      false, atDay(-4, 12, 0)],
    ['NTF-ANN003', 'Library timings revised for examination month',
      'The library will stay open until 18:00 on all working days during the examination month. Reference books may not be taken out.',
      true, atDay(-12, 16, 45)],
  ];
  const notifications = announcements.map((a) =>
    [a[0], PR, WS, 'announcement', a[1], a[2], a[3], 'Rohan Mehta', a[4]]);

  // audience copies, as the announcements route writes them
  const audience = [...students.map((s) => s.id), T1, ...TEACHERS.map((t) => t.id)];
  announcements.filter((a) => !a[3]).forEach((a, ai) => {
    audience.forEach((uid, ui) => notifications.push([crypto.randomUUID(), uid, WS, 'system_alert',
      `Announcement: ${a[1]}`, a[2], ui % 5 === 0, null, a[4]]));
  });

  // exam_assigned — the student dashboard groups unread notifications by type and
  // links to actionUrl.split('/').pop(), which must resolve as an assessment id.
  studentsB.forEach((s) => {
    notifications.push([crypto.randomUUID(), s.id, WS, 'exam_assigned', 'New exam assigned',
      'Physics Class Test – Laws of Motion is open now. You have 30 minutes once you begin.',
      false, `/studentdashboard/exams/${AA_LIVE}`, shift(-hours(1))]);
    notifications.push([crypto.randomUUID(), s.id, WS, 'exam_assigned', 'Upcoming exam scheduled',
      'Mathematics Class Test – Sequences and Series opens in two days.',
      false, `/studentdashboard/exams/${AA_SCHED}`, atDay(-4, 16, 10)]);
  });
  // result_published for everyone who sat the mid-term
  DONE_SCORES.forEach((row) => {
    notifications.push([crypto.randomUUID(), row.sid, WS, 'result_published', 'Result published',
      `Your result for "Physics Mid-Term Examination" is available: ${row.correct * 10}%.`,
      row.sid === S1, '/studentdashboard/results', atDay(-6, 17, 0)]);
  });
  // teacher + principal side notifications
  notifications.push([crypto.randomUUID(), T2, WS, 'exam_completed', 'Exam completed',
    'Tanvi Rao completed "Physics Mid-Term Examination"', false, '/exams', atDay(-7, 10, 40)]);
  notifications.push([crypto.randomUUID(), T2, WS, 'exam_completed', 'Exam completed',
    'Aarav Sharma completed "Physics Mid-Term Examination"', true, '/exams', atDay(-7, 10, 42)]);
  notifications.push([crypto.randomUUID(), PR, WS, 'join_request_submitted', 'New Join Request',
    'Tutor wishes to join your workspace.', false, null, atDay(-5, 20, 15)]);
  notifications.push([crypto.randomUUID(), PR, WS, 'join_request_submitted', 'New Join Request',
    'Student wishes to join your workspace.', false, null, atDay(-2, 19, 30)]);
  notifications.push([crypto.randomUUID(), AD, null, 'workspace_request_submitted', 'New Workspace Request',
    'Institution "Sunrise Coaching Institute" has requested access. Pending review.', false, null, atDay(-3, 16, 46)]);
  notifications.push([crypto.randomUUID(), PR2, WS_RIVER, 'workspace_approved', 'Workspace Request Approved!',
    'Congratulations! Institution "Riverside Junior College" has been approved. Generate join codes: EXM-RJC-4418.',
    true, null, atDay(-45, 10, 35)]);

  await insert('Notification',
    ['id', 'userId', 'workspaceId', 'type', 'title', 'message', 'isRead', 'actionUrl', 'createdAt'],
    notifications);

  // =========================================================================
  // 14. leave requests
  // =========================================================================
  await insert('LeaveRequest',
    ['id', 'workspaceId', 'requesterId', 'requesterRole', 'startDate', 'endDate', 'reason',
      'status', 'reviewedByUserId', 'reviewNote', 'reviewedAt', 'createdAt'],
    [
      ['LVR-PEND01', WS, T3, 'teacher', atDay(6, 0, 0), atDay(7, 23, 59),
        'Attending the CBSE Biology curriculum workshop in Pune. Substitution arranged with Mr. Patel.',
        'pending', null, null, null, atDay(-1, 10, 20)],
      ['LVR-APPR01', WS, T4, 'teacher', atDay(-10, 0, 0), atDay(-9, 23, 59),
        'Family function out of station.', 'approved', PR,
        'Approved. Please share the English period plan with the substitute.', atDay(-11, 15, 0), atDay(-12, 9, 45)],
    ]);

  // =========================================================================
  // 15. invites — join requests (PENDING_APPROVAL) + a platform invitation (PENDING)
  // =========================================================================
  await insert('Invite', ['id', 'email', 'role', 'workspaceId', 'status', 'createdAt'], [
    ['INV-JOIN001', 'deepak.verma@demo.local', 'Tutor', WS, 'PENDING_APPROVAL', atDay(-5, 20, 12)],
    ['INV-JOIN002', 'ishita.banerjee@demo.local', 'Student', WS, 'PENDING_APPROVAL', atDay(-2, 19, 28)],
    ['INV-PLAT001', 'new.principal@demo.local', 'principal', WS_RIVER, 'PENDING', atDay(-2, 11, 0)],
  ]);

  // =========================================================================
  // 16. parent links
  // =========================================================================
  await insert('ParentStudentLink',
    ['id', 'studentId', 'parentUserId', 'pendingParentEmail', 'relation', 'status', 'requestedBy',
      'linkedAt', 'removalRequestedBy', 'approvalMetadata'],
    [
      ['PSL-ACT001', S1, PARENT, null, 'mother', 'active', 'student', atDay(-150, 18, 10), null,
        JSON.stringify({ approvedBy: PR, approvedAt: atDay(-150, 18, 10), channel: 'principal_review' })],
      ['PSL-PEN001', S1, null, 'rajiv.sharma@demo.local', 'father', 'pending', 'student', null, null, null],
    ]);

  // =========================================================================
  // 17. conversations
  // =========================================================================
  const CNV1 = 'CNV-TS0001';
  const CNV2 = 'CNV-PT0001';
  await insert('Conversation', ['id', 'workspaceId', 'lastMessageAt', 'createdAt'], [
    [CNV1, WS, shift(-hours(2)), atDay(-6, 18, 0)],
    [CNV2, WS, shift(-hours(20)), atDay(-9, 11, 0)],
  ]);
  await insert('ConversationParticipant', ['id', 'conversationId', 'userId', 'lastReadAt'], [
    [crypto.randomUUID(), CNV1, T1, shift(-hours(2))],
    [crypto.randomUUID(), CNV1, S1, shift(-hours(3))],
    [crypto.randomUUID(), CNV2, PR, shift(-hours(20))],
    [crypto.randomUUID(), CNV2, T1, shift(-hours(22))],
  ]);
  await insert('Message', ['id', 'conversationId', 'senderId', 'body', 'attachmentUrl', 'createdAt'], [
    [crypto.randomUUID(), CNV1, S1, 'Good evening ma\u2019am. I could not follow the sum on infinite GP from today\u2019s class. Could you explain it once more?', null, atDay(-6, 18, 2)],
    [crypto.randomUUID(), CNV1, T1, 'Of course, Aarav. For |r| < 1 the sum is a/(1 - r). For 1 + 1/2 + 1/4 + ... that gives 1/(1 - 0.5) = 2.', null, atDay(-6, 18, 20)],
    [crypto.randomUUID(), CNV1, S1, 'Understood, thank you. Worksheet 9B is uploaded in materials, right?', null, atDay(-5, 9, 5)],
    [crypto.randomUUID(), CNV1, T1, 'Yes, it is under Materials for Class 11 – B. Due on the 5th; attempt all twenty problems.', null, shift(-hours(2))],
    [crypto.randomUUID(), CNV2, PR, 'Kavya, please share the Class 11 – B mid-term analysis before the PTM.', null, atDay(-9, 11, 5)],
    [crypto.randomUUID(), CNV2, T1, 'Will do. Average is 74% for Physics, with two students below 50 who need remedial sessions.', null, atDay(-9, 12, 40)],
    [crypto.randomUUID(), CNV2, PR, 'Good. Add the remedial plan to the PTM pack as well.', null, shift(-hours(20))],
  ]);

  // =========================================================================
  // 18. school activity logs + audit logs + platform logs
  // =========================================================================
  const schoolLogs = [
    ['attendance_marked', T1, 'teacher', CLS_B, shift(-hours(5))],
    ['attendance_marked', T3, 'teacher', CLS_A, shift(-hours(5) - minutes(20))],
    ['attendance_updated', PR, 'principal', CLS_B, shift(-hours(26))],
    ['assignment_created', T1, 'teacher', ASG2, atDay(-2, 14, 30)],
    ['assignment_created', T2, 'teacher', ASG1, atDay(-12, 15, 0)],
    ['submission_reviewed', T2, 'teacher', 'SUB-PHY-01', atDay(-2, 11, 0)],
    ['submission_reviewed', T2, 'teacher', 'SUB-PHY-02', atDay(-2, 11, 5)],
    ['feedback_added', PR, 'principal', ASG1, atDay(-2, 12, 30)],
    ['announcement_created', PR, 'principal', 'NTF-ANN001', atDay(-1, 9, 15)],
    ['announcement_published', PR, 'principal', 'NTF-ANN002', atDay(-4, 12, 0)],
    ['student_created', PR, 'principal', students[students.length - 1].id, atDay(-180, 9, 40)],
    ['teacher_created', PR, 'principal', T3, atDay(-200, 9, 10)],
    ['class_created', PR, 'principal', CLS_B, atDay(-205, 9, 5)],
    ['class_assignments_updated', PR, 'principal', CLS_B, atDay(-204, 9, 30)],
    ['material_uploaded', T2, 'teacher', 'MAT-PHY001', atDay(-14, 16, 5)],
    ['workspace_updated', PR, 'principal', WS, atDay(-20, 10, 0)],
    ['join_request_submitted', APPL1, 'student', 'INV-JOIN001', atDay(-5, 20, 12)],
    ['join_request_submitted', APPL2, 'student', 'INV-JOIN002', atDay(-2, 19, 28)],
    ['workspace_request_submitted', REQST, 'student', WS_PENDING, atDay(-3, 16, 45)],
  ];
  await insert('SchoolLog', ['id', 'actionType', 'userId', 'role', 'entityId', 'timestamp'],
    schoolLogs.map((l) => [crypto.randomUUID(), l[0], l[1], l[2], l[3], l[4]]));

  await insert('AuditLog', ['id', 'userId', 'action', 'entityType', 'entityId', 'details', 'createdAt'], [
    [crypto.randomUUID(), S1, 'REQUESTED_PARENT_LINK', 'ParentStudentLink', 'PSL-PEN001',
      JSON.stringify({ relation: 'father', pendingParentEmail: 'rajiv.sharma@demo.local' }), atDay(-4, 19, 0)],
    [crypto.randomUUID(), PR, 'APPROVED_PARENT_LINK', 'ParentStudentLink', 'PSL-ACT001',
      JSON.stringify({ parentUserId: PARENT, relation: 'mother' }), atDay(-150, 18, 10)],
    [crypto.randomUUID(), T2, 'PUBLISHED_EXAM', 'Exam', EXAM_LIVE,
      JSON.stringify({ classId: CLS_B, scheduledStart: liveStart, scheduledEnd: liveEnd }), shift(-hours(1))],
    [crypto.randomUUID(), PR, 'APPROVED_EXAM', 'Exam', EXAM_SCHED,
      JSON.stringify({ reviewStatus: 'approved' }), atDay(-4, 16, 25)],
    [crypto.randomUUID(), T2, 'FLAGGED_PLAGIARISM', 'AssignmentSubmission', 'SUB-PHY-08',
      JSON.stringify({ plagiarismScore: 68.4, source: 'manual review' }), atDay(-3, 9, 0)],
  ]);

  await insert('Log', ['id', 'userId', 'action', 'entity', 'entityId', 'metadata', 'createdAt'], [
    [crypto.randomUUID(), AD, 'CREATE_WORKSPACE', 'WORKSPACE', WS_RIVER,
      JSON.stringify({ name: 'Riverside Junior College', principalId: PR2 }), atDay(-45, 10, 30)],
    [crypto.randomUUID(), AD, 'ASSIGN_PRINCIPAL', 'WORKSPACE', WS_RIVER,
      JSON.stringify({ principalId: PR2 }), atDay(-45, 10, 32)],
    [crypto.randomUUID(), AD, 'SEND_INVITE', 'INVITE', 'INV-PLAT001',
      JSON.stringify({ email: 'new.principal@demo.local', role: 'principal', workspaceId: WS_RIVER }), atDay(-2, 11, 0)],
    [crypto.randomUUID(), AD, 'UPDATE_USER_STATUS', 'USER', T4,
      JSON.stringify({ isActive: true, status: 'ACTIVE' }), atDay(-30, 15, 20)],
    [crypto.randomUUID(), AD, 'APPROVE_WORKSPACE_REQUEST', 'WORKSPACE', WS,
      JSON.stringify({ code: 'EXM-GPS-2026' }), atDay(-240, 11, 0)],
    [crypto.randomUUID(), PR, 'UPDATE_WORKSPACE_PROFILE', 'WORKSPACE', WS,
      JSON.stringify({ academicYear: '2026-27', term: 'Term 2' }), atDay(-20, 10, 0)],
    [crypto.randomUUID(), AD, 'PLATFORM_SETTINGS_UPDATED', 'SYSTEM', 'global-settings',
      JSON.stringify({ platformName: 'EDUsphere' }), atDay(-60, 9, 0)],
    [crypto.randomUUID(), REQST, 'SUBMIT_WORKSPACE_REQUEST', 'WORKSPACE', WS_PENDING,
      JSON.stringify({ name: 'Sunrise Coaching Institute', city: 'New Delhi' }), atDay(-3, 16, 45)],
  ]);

  await c.query(
    `INSERT INTO "PlatformSettings" (id, "platformName", "supportEmail") VALUES ('global-settings','EDUsphere','support@demo.local')
     ON CONFLICT (id) DO UPDATE SET "platformName" = EXCLUDED."platformName", "supportEmail" = EXCLUDED."supportEmail"`
  );

  // =========================================================================
  // summary
  // =========================================================================
  console.log('\nSeed complete at', NOW.toString());
  console.log('Live exam window:', liveStart.toString(), '->', liveEnd.toString());
  console.log('Scheduled exam opens:', schedStart.toString());
  console.log('\nRows inserted per table:');
  Object.keys(counts).sort().forEach((t) => console.log(`  ${t.padEnd(26)} ${counts[t]}`));
  await c.end();
})().catch((e) => {
  console.error('SEED FAILED:', e.message);
  console.error(e.stack);
  process.exit(1);
});
