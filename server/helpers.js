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
  const rank = (item) =>
    crypto
      .createHash('md5')
      .update(seed + JSON.stringify(item))
      .digest('hex');
  return [...list].sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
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
export async function getTimetable(test) {
  let start = test.started_at;
  return (await getSections(test.id)).map((section) => {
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
  return rows.map((q) => ({ ...q, options: JSON.parse(q.options), answer: JSON.parse(q.answer) }));
}

// ---------- marks ----------

// capital letters, spaces and commas do not matter in typed answers
const clean = (text) => String(text).toLowerCase().replace(/[\s,]/g, '');

// gives the marks for one question
export function checkAnswer(q, given) {
  const answer = [].concat(given ?? []);
  if (!answer.join('').trim()) return 0;

  const correct =
    q.type === 'text'
      ? clean(answer) === clean(q.answer)
      : JSON.stringify(answer.sort()) === JSON.stringify([...q.answer].sort());
  return correct ? q.marks : -q.minus_marks;
}

const round = (number) => Math.round(number * 100) / 100;

// total and pass or fail. Needs the pass marks of the total and of every section.
export function getResult(test, sections, finalScore) {
  const marks = JSON.parse(finalScore);
  const total = round(Object.values(marks).reduce((sum, m) => sum + m, 0));
  const checks = [{ got: total, need: test.pass_marks }];
  for (const s of sections) checks.push({ got: marks[s.id], need: s.pass_marks });

  const needed = checks.filter((c) => c.need !== null);
  return { marks, total, pass: needed.length ? needed.every((c) => c.got >= c.need) : null };
}

export async function submitTest(candidateId, reason) {
  const [c] = await query('SELECT * FROM candidates WHERE id = ?', [candidateId]);
  const answers = JSON.parse(c.answers || '{}');

  const marks = {};
  for (const section of await getSections(c.test_id)) marks[section.id] = 0;
  for (const q of await getQuestions(c.test_id))
    marks[q.section_id] = round(marks[q.section_id] + checkAnswer(q, answers[q.id]));

  const score = JSON.stringify(marks);
  const result = await query(
    "UPDATE candidates SET status = 'submitted', reason = ?, score = ?, final_score = ? WHERE id = ? AND status = 'writing'",
    [reason, score, score, candidateId],
  );
  if (result.affectedRows) await addLog(candidateId, `Test submitted: ${reason}`);
}

// Runs every 5 seconds. When the time is over, submits for candidates who are offline or closed the page.
export async function closeFinishedTests() {
  const tests = await query("SELECT id FROM tests WHERE status = 'live' AND ends_at < ?", [Date.now() - 10000]);
  for (const test of tests) {
    const writing = await query("SELECT id FROM candidates WHERE test_id = ? AND status = 'writing'", [test.id]);
    for (const c of writing) await submitTest(c.id, 'Time over');
    await query("UPDATE tests SET status = 'ended' WHERE id = ?", [test.id]);
  }
}
