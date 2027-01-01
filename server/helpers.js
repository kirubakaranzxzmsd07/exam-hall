import crypto from 'crypto';
import { ipKeyGenerator } from 'express-rate-limit';
import { query } from './db.js';

// stops the request and shows this message on the screen
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

export const isOver = (test) => Date.now() >= test.ends_at;

// Used to limit wrong logins. Render and the Cloudflare tunnel send the real address of the visitor in this header.
export const visitorIp = (req) => ipKeyGenerator(req.get('cf-connecting-ip') || req.ip);

export const addLog = (candidateId, event) =>
  query('INSERT INTO logs (candidate_id, event, time) VALUES (?, ?, ?)', [candidateId, event, Date.now()]);

// Same seed always gives the same order. We use the candidate id, so everyone gets a different order.
export function shuffle(list, seed) {
  // the hash of the seed gives one number (4 bytes) for every item
  const hash = crypto
    .createHash('shake256', { outputLength: list.length * 4 })
    .update(String(seed))
    .digest();
  const numbered = list.map((item, i) => ({ item, number: hash.readUInt32BE(i * 4) }));
  return numbered.sort((a, b) => a.number - b.number).map((n) => n.item);
}

// ---------- sections and questions ----------

// sections with number of questions and total marks
export const getSections = (testId) =>
  query(
    `SELECT s.*, COUNT(q.id) AS questions, COALESCE(SUM(q.marks), 0) AS marks
     FROM sections s LEFT JOIN questions q ON q.section_id = s.id
     WHERE s.test_id = ? GROUP BY s.id ORDER BY s.id`,
    [testId],
  );

// A section starts when the one before it ends, so all candidates write the same section at the same time.
export function getTimetable(test, sections) {
  let start = test.started_at;
  return sections.map((section) => {
    const end = start + (section.minutes + section.extra) * 60000;
    const row = { ...section, start, end: Math.min(end, test.ends_at) };
    start = end;
    return row;
  });
}

// the section that is open now, with seconds left
export function getRunning(timetable) {
  const now = Date.now();
  const section = timetable.find((s) => s.start <= now && now < s.end);
  return section && { ...section, left: Math.ceil((section.end - now) / 1000) };
}

export async function getQuestions(testId) {
  const rows = await query(
    `SELECT q.*, p.id AS picture
     FROM questions q LEFT JOIN pictures p ON p.question_id = q.id
     WHERE q.test_id = ? ORDER BY q.id`,
    [testId],
  );
  return rows.map((q) => ({
    ...q,
    options: JSON.parse(q.options),
    answer: JSON.parse(q.answer),
    tamil: JSON.parse(q.tamil) || { question: '', options: {} },
  }));
}

// Keeps a result in memory for some seconds. When 70 people ask for the same thing, the database gets only one question.
const memory = new Map();
export function remember(key, seconds, load) {
  if (!memory.has(key)) {
    const result = load();
    const forget = () => memory.delete(key);
    memory.set(key, result);
    setTimeout(forget, seconds * 1000);
    result.catch(forget); // try again the next time
  }
  return memory.get(key);
}

// for the candidates: the admin can change the test and the time, but questions cannot change after the start
export const getTestByCode = (code) =>
  remember(`test ${code}`, 1, () => query('SELECT * FROM tests WHERE code = ?', [code]));
export const getLiveSections = (testId) => remember(`sections ${testId}`, 1, () => getSections(testId));
export const getStartedQuestions = (testId) => remember(`questions ${testId}`, 600, () => getQuestions(testId));

// ---------- marks ----------

// Capital letters, spaces and commas do not matter in typed answers.
// normalize: phones can store the same Tamil letter in two ways
const clean = (text) => String(text).normalize().toLowerCase().replace(/[\s,]/g, '');

export const isAnswered = (given) =>
  []
    .concat(given ?? [])
    .join('')
    .trim() !== '';

// gives the marks for one question, written answers get their marks from the admin
export function checkAnswer(q, given) {
  if (!isAnswered(given) || q.type === 'written') return 0;
  const answer = [].concat(given);

  const correct =
    q.type === 'text'
      ? q.answer.some((a) => clean(a) === clean(answer)) // English or Tamil
      : JSON.stringify(answer.sort()) === JSON.stringify([...q.answer].sort());
  return correct ? q.marks : -q.minus_marks;
}

// every JPG file starts with FFD8, every WebP file with RIFF
export function pictureType(data) {
  if (data.length > 2 && data.readUInt16BE(0) === 0xffd8) return 'jpg';
  if (data.toString('latin1', 0, 4) === 'RIFF') return 'webp';
}

export const round = (number) => Math.round(number * 100) / 100;

// marks of every section and the total
export function getResult(finalScore) {
  const marks = JSON.parse(finalScore);
  return { marks, total: round(Object.values(marks).reduce((sum, m) => sum + m, 0)) };
}

export async function submitTest(candidateId, reason) {
  const [c] = await query('SELECT * FROM candidates WHERE id = ?', [candidateId]);
  const answers = JSON.parse(c.answers || '{}');

  const questions = await getStartedQuestions(c.test_id);

  const marks = {};
  for (const section of await getLiveSections(c.test_id)) marks[section.id] = 0;
  for (const q of questions) marks[q.section_id] = round(marks[q.section_id] + checkAnswer(q, answers[q.id]));
  const unchecked = questions.filter((q) => q.type === 'written' && isAnswered(answers[q.id])).length;

  const score = JSON.stringify(marks);
  const result = await query(
    "UPDATE candidates SET status = 'submitted', reason = ?, score = ?, final_score = ?, unchecked = ? WHERE id = ? AND status = 'writing'",
    [reason, score, score, unchecked, candidateId],
  );
  if (result.affectedRows) await addLog(candidateId, `Test submitted: ${reason}`);
}

// Runs every 5 seconds and submits for candidates who cannot do it themselves:
// the time is over, or they left the test or attended a call and did not come back for a minute
export async function closeFinishedTests() {
  const now = Date.now();
  for (const test of await query("SELECT id, ends_at FROM tests WHERE status = 'live'")) {
    const over = now > test.ends_at + 10000;
    const writing = await query(
      "SELECT id, reason, last_seen FROM candidates WHERE test_id = ? AND status = 'writing'",
      [test.id],
    );
    for (const c of writing) {
      if (over) await submitTest(c.id, 'Time over');
      else if (c.reason && now > c.last_seen + 60000) await submitTest(c.id, c.reason);
    }
    if (over) await query("UPDATE tests SET status = 'ended' WHERE id = ?", [test.id]);
  }
}
