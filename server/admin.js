import crypto from 'crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { query } from './db.js';
import {
  addLog,
  checkAnswer,
  fail,
  getQuestions,
  getResult,
  getRunning,
  getSections,
  getTimetable,
  isAnswered,
  isOver,
  pictureType,
  round,
  visitorIp,
} from './helpers.js';

const router = Router();
const MAX_QUESTIONS = 70;

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: visitorIp,
  message: { error: 'Too many wrong tries. Wait 15 minutes.' },
});

// The login cookie is "time.signature". It is good for 12 hours, also after a server restart, but not after a new password.
const key = `${process.env.ADMIN_PASSWORD} ${process.env.DB_PASSWORD}`;
const sign = (time) => `${time}.${crypto.createHmac('sha256', key).update(String(time)).digest('hex')}`;

function isLoggedIn(cookie = '') {
  const [time] = cookie.split('.');
  const correct = Buffer.from(sign(time));
  const given = Buffer.from(cookie);
  return Number(time) > Date.now() && given.length === correct.length && crypto.timingSafeEqual(given, correct);
}

router.post('/login', limiter, (req, res) => {
  const { username, password } = req.body;
  if (username !== process.env.ADMIN_USER || password !== process.env.ADMIN_PASSWORD)
    fail(400, 'Wrong username or password');

  const token = sign(Date.now() + 12 * 60 * 60 * 1000);
  res.cookie('admin', token, { httpOnly: true, sameSite: 'strict', secure: req.secure });
  res.json({ ok: true });
});

// everything below this line needs admin login
router.use((req, res, next) => {
  if (!isLoggedIn(req.cookies.admin)) fail(401, 'Log in first');
  next();
});

router.post('/logout', (req, res) => {
  res.clearCookie('admin');
  res.json({ ok: true });
});

async function getTest(id) {
  const [test] = await query('SELECT * FROM tests WHERE id = ?', [id]);
  if (!test) fail(404, 'Test not found');
  return test;
}

// questions and settings cannot change after the test starts
async function getDraftTest(id) {
  const test = await getTest(id);
  if (test.status !== 'draft') fail(400, 'The test has already started');
  return test;
}

const newCode = () => crypto.randomBytes(5).toString('hex');

// empty box means no marks yet
const readMarks = (value) => (value === '' || value == null ? null : Number(value));

function readTest(body) {
  const title = String(body.title || '').trim();
  const fields = String(body.fields || '').trim();
  const firstId = Number(body.first_id);
  const seats = Number(body.seats);
  if (!title || !fields) fail(400, 'Fill the test name and candidate details');
  if (!(firstId > 0 && seats > 0)) fail(400, 'First ID and seats must be more than 0');
  return [title, fields, firstId, seats, Boolean(body.shuffle_options)];
}

function readSection(body) {
  const title = String(body.title || '').trim();
  const minutes = Number(body.minutes);
  if (!title || !(minutes > 0)) fail(400, 'Fill the section name and time');
  return [title, minutes];
}

function readQuestion(body) {
  const { type } = body;
  const written = type === 'written'; // no correct answer, the admin gives the marks
  const question = String(body.question || '').trim();
  const options = written || type === 'text' ? [] : body.options;
  const answer = written ? [] : body.answer;
  const marks = Number(body.marks);
  const minus = written ? 0 : Number(body.minus_marks);

  if (!question) fail(400, 'Type the question');
  if (['single', 'multiple'].includes(type) && options.length < 2) fail(400, 'Add at least 2 options');
  if (new Set(options).size !== options.length) fail(400, 'Two options are the same');
  if (!written && !answer.join('').trim()) fail(400, 'Set the correct answer');
  if (!(marks > 0 && minus >= 0)) fail(400, 'Check the marks');
  const tamil = { question: String(body.tamil?.question || '').trim(), options: body.tamil?.options || {} };
  return [type, question, JSON.stringify(options), JSON.stringify(answer), JSON.stringify(tamil), marks, minus];
}

// ---------- tests ----------

router.get('/tests', async (req, res) => {
  res.json(
    await query(`
    SELECT t.id, t.title, t.status, t.started_at,
      (SELECT SUM(minutes) FROM sections WHERE test_id = t.id) AS minutes,
      (SELECT COUNT(*) FROM questions WHERE test_id = t.id) AS questions,
      (SELECT COUNT(*) FROM candidates WHERE test_id = t.id) AS candidates
    FROM tests t ORDER BY t.id DESC`),
  );
});

// a new test starts with one section
router.post('/tests', async (req, res) => {
  const test = readTest(req.body);
  const section = readSection({ title: 'Section 1', minutes: req.body.minutes });
  const { insertId } = await query(
    'INSERT INTO tests (title, fields, first_id, seats, shuffle_options, code) VALUES (?, ?, ?, ?, ?, ?)',
    [...test, newCode()],
  );
  await query('INSERT INTO sections (title, minutes, test_id) VALUES (?, ?, ?)', [...section, insertId]);
  res.json({ id: insertId });
});

router.get('/tests/:id', async (req, res) => {
  const test = await getTest(req.params.id);
  // The page asks every few seconds for the candidates. The answers are not loaded here,
  // and the questions only when the page opens or the admin changed something.
  const [sections, questions, rows] = await Promise.all([
    getSections(test.id),
    req.query.only === 'candidates' ? undefined : getQuestions(test.id),
    query(
      `SELECT id, exam_id, pin, status, reason, details, answered, unchecked, score, final_score, last_seen
       FROM candidates WHERE test_id = ? ORDER BY exam_id, id`,
      [test.id],
    ),
  ]);
  const candidates = rows.map((c) => ({
    id: c.id,
    exam_id: c.exam_id,
    pin: c.pin,
    status: c.status,
    reason: c.reason,
    details: JSON.parse(c.details),
    answered: c.answered,
    unchecked: c.unchecked,
    offline: c.status === 'writing' && Date.now() - c.last_seen > 15000,
    score: c.score && JSON.parse(c.score),
    result: c.status === 'submitted' ? getResult(c.final_score) : null,
  }));
  const running = (test.status === 'live' && getRunning(getTimetable(test, sections))) || null;
  res.json({ ...test, running, sections, questions, candidates });
});

router.put('/tests/:id', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  await query('UPDATE tests SET title = ?, fields = ?, first_id = ?, seats = ?, shuffle_options = ? WHERE id = ?', [
    ...readTest(req.body),
    test.id,
  ]);
  res.json({ ok: true });
});

router.delete('/tests/:id', async (req, res) => {
  const test = await getTest(req.params.id);
  if (test.status === 'live') fail(400, 'Stop the test first');
  await query('DELETE FROM candidates WHERE test_id = ?', [req.params.id]);
  await query('DELETE FROM tests WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

// same settings, sections, questions and pictures for a new batch
router.post('/tests/:id/copy', async (req, res) => {
  const test = await getTest(req.params.id);
  const copy = await query(
    `INSERT INTO tests (title, code, fields, first_id, seats, shuffle_options, app_only)
     SELECT ?, ?, fields, first_id, seats, shuffle_options, app_only FROM tests WHERE id = ?`,
    [`${test.title.slice(0, 110)} (copy)`, newCode(), test.id],
  );
  for (const section of await getSections(test.id)) {
    const newSection = await query('INSERT INTO sections (test_id, title, minutes) VALUES (?, ?, ?)', [
      copy.insertId,
      section.title,
      section.minutes,
    ]);
    for (const q of await query('SELECT id FROM questions WHERE section_id = ? ORDER BY id', [section.id])) {
      const newQuestion = await query(
        `INSERT INTO questions (test_id, section_id, type, question, options, answer, tamil, marks, minus_marks)
         SELECT ?, ?, type, question, options, answer, tamil, marks, minus_marks FROM questions WHERE id = ?`,
        [copy.insertId, newSection.insertId, q.id],
      );
      await query('INSERT INTO pictures (question_id, data) SELECT ?, data FROM pictures WHERE question_id = ?', [
        newQuestion.insertId,
        q.id,
      ]);
    }
  }
  res.json({ id: copy.insertId });
});

router.post('/tests/:id/start', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  const sections = await getSections(test.id);
  const empty = sections.find((s) => !s.questions);
  if (empty) fail(400, `Add questions to "${empty.title}" first`);

  const minutes = sections.reduce((sum, s) => sum + s.minutes, 0);
  const now = Date.now();
  await query("UPDATE tests SET status = 'live', started_at = ?, ends_at = ? WHERE id = ?", [
    now,
    now + minutes * 60000,
    test.id,
  ]);
  res.json({ ok: true });
});

// 5 more minutes for the section that is open now, the next sections start later
router.post('/tests/:id/extra', async (req, res) => {
  const test = await getTest(req.params.id);
  const running = test.status === 'live' && getRunning(getTimetable(test, await getSections(test.id)));
  if (!running) fail(400, 'No section is open now');
  await query('UPDATE sections SET extra = extra + 5 WHERE id = ?', [running.id]);
  await query('UPDATE tests SET ends_at = ends_at + 5 * 60000 WHERE id = ?', [test.id]);
  res.json({ ok: true });
});

// time becomes 0 for everyone, so all tests get submitted in a few seconds
router.post('/tests/:id/stop', async (req, res) => {
  await query("UPDATE tests SET ends_at = ? WHERE id = ? AND status = 'live'", [Date.now(), req.params.id]);
  res.json({ ok: true });
});

// phones only with the app, or also in the browser. The admin can change it during the test too.
router.put('/tests/:id/app', async (req, res) => {
  await query('UPDATE tests SET app_only = ? WHERE id = ?', [Boolean(req.body.app_only), req.params.id]);
  res.json({ ok: true });
});

// shows or hides the result for the candidates
router.put('/tests/:id/result', async (req, res) => {
  const test = await getTest(req.params.id);
  if (test.status !== 'ended') fail(400, 'Wait until the test is over');
  await query('UPDATE tests SET result_out = ? WHERE id = ?', [Boolean(req.body.result_out), test.id]);
  res.json({ ok: true });
});

// ---------- sections ----------

router.post('/tests/:id/sections', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  const section = readSection(req.body);
  await query('INSERT INTO sections (title, minutes, test_id) VALUES (?, ?, ?)', [...section, test.id]);
  res.json({ ok: true });
});

router.put('/tests/:id/sections/:sid', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  const section = readSection(req.body);
  await query('UPDATE sections SET title = ?, minutes = ? WHERE id = ? AND test_id = ?', [
    ...section,
    req.params.sid,
    test.id,
  ]);
  res.json({ ok: true });
});

router.delete('/tests/:id/sections/:sid', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  if ((await getSections(test.id)).length === 1) fail(400, 'A test needs at least one section');
  await query('DELETE FROM sections WHERE id = ? AND test_id = ?', [req.params.sid, test.id]);
  res.json({ ok: true });
});

// ---------- questions ----------

// Picture comes from the browser as "data:image/webp;base64,...". null removes it, undefined changes nothing.
function readPicture(picture) {
  if (!picture) return picture;
  const data = Buffer.from(String(picture).split(',')[1] || '', 'base64');
  if (!pictureType(data)) fail(400, 'The picture must be a JPG or WebP');
  return data;
}

async function savePicture(questionId, data) {
  if (data === undefined) return;
  await query('DELETE FROM pictures WHERE question_id = ?', [questionId]);
  if (data) await query('INSERT INTO pictures (question_id, data) VALUES (?, ?)', [questionId, data]);
}

router.post('/tests/:id/questions', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  const sections = await getSections(test.id);
  const count = sections.reduce((sum, s) => sum + s.questions, 0);
  if (count >= MAX_QUESTIONS) fail(400, `Only ${MAX_QUESTIONS} questions are allowed in a test`);
  if (!sections.some((s) => s.id === req.body.section_id)) fail(400, 'Choose the section');

  const picture = readPicture(req.body.picture);
  const { insertId } = await query(
    `INSERT INTO questions (type, question, options, answer, tamil, marks, minus_marks, section_id, test_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...readQuestion(req.body), req.body.section_id, test.id],
  );
  await savePicture(insertId, picture);
  res.json({ ok: true });
});

router.put('/tests/:id/questions/:qid', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  const picture = readPicture(req.body.picture);
  const result = await query(
    `UPDATE questions SET type = ?, question = ?, options = ?, answer = ?, tamil = ?, marks = ?, minus_marks = ?
     WHERE id = ? AND test_id = ?`,
    [...readQuestion(req.body), req.params.qid, test.id],
  );
  if (!result.affectedRows) fail(404, 'Question not found');
  await savePicture(req.params.qid, picture);
  res.json({ ok: true });
});

router.delete('/tests/:id/questions/:qid', async (req, res) => {
  const test = await getDraftTest(req.params.id);
  await query('DELETE FROM questions WHERE id = ? AND test_id = ?', [req.params.qid, test.id]);
  res.json({ ok: true });
});

router.get('/pictures/:id', async (req, res) => {
  const [picture] = await query('SELECT data FROM pictures WHERE id = ?', [req.params.id]);
  if (!picture) fail(404, 'Picture not found');
  res.type(pictureType(picture.data)).set('Cache-Control', 'private, max-age=3600').send(picture.data);
});

// ---------- candidates ----------

async function getCandidate(id) {
  const [candidate] = await query('SELECT * FROM candidates WHERE id = ?', [id]);
  if (!candidate) fail(404, 'Candidate not found');
  return candidate;
}

// gives the next free ID: 7001, 7002, 7003...
async function acceptCandidate(candidateId, test) {
  const rows = await query('SELECT exam_id FROM candidates WHERE test_id = ?', [test.id]);
  const used = rows.map((r) => r.exam_id);

  const lastId = test.first_id + test.seats - 1;
  for (let examId = test.first_id; examId <= lastId; examId++) {
    if (used.includes(examId)) continue;
    try {
      await query(
        "UPDATE candidates SET status = 'accepted', exam_id = ? WHERE id = ? AND status IN ('pending', 'rejected')",
        [examId, candidateId],
      );
      return;
    } catch (err) {
      if (err.code !== 'ER_DUP_ENTRY') throw err; // this ID was given to someone just now, try the next one
    }
  }
  fail(400, `All ${test.seats} seats are full`);
}

router.post('/candidates/:id/accept', async (req, res) => {
  const candidate = await getCandidate(req.params.id);
  await acceptCandidate(candidate.id, await getTest(candidate.test_id));
  res.json({ ok: true });
});

router.post('/tests/:id/accept', async (req, res) => {
  const test = await getTest(req.params.id);
  const waiting = await query("SELECT id FROM candidates WHERE test_id = ? AND status = 'pending' ORDER BY id", [
    test.id,
  ]);
  for (const c of waiting) await acceptCandidate(c.id, test);
  res.json({ ok: true });
});

router.post('/candidates/:id/reject', async (req, res) => {
  await query(
    "UPDATE candidates SET status = 'rejected', exam_id = NULL WHERE id = ? AND status IN ('pending', 'accepted')",
    [req.params.id],
  );
  res.json({ ok: true });
});

// lets a candidate continue after a power cut or a wrong auto submit. Old answers are kept.
router.post('/candidates/:id/allow', async (req, res) => {
  const candidate = await getCandidate(req.params.id);
  const test = await getTest(candidate.test_id);
  if (test.status !== 'live' || isOver(test)) fail(400, 'The test is over');
  await query(
    "UPDATE candidates SET status = 'accepted', reason = NULL WHERE id = ? AND status IN ('writing', 'submitted')",
    [candidate.id],
  );
  await addLog(candidate.id, 'Admin allowed again');
  res.json({ ok: true });
});

// changes the marks of one section
router.put('/candidates/:id/marks', async (req, res) => {
  const candidate = await getCandidate(req.params.id);
  const section = (await getSections(candidate.test_id)).find((s) => s.id === req.body.section_id);
  const marks = parseFloat(req.body.marks);
  if (candidate.status !== 'submitted' || !section || Number.isNaN(marks)) fail(400, 'Enter correct marks');

  const all = JSON.parse(candidate.final_score);
  await addLog(candidate.id, `Admin changed ${section.title} marks from ${all[section.id]} to ${marks}`);
  all[section.id] = marks;
  await query('UPDATE candidates SET final_score = ? WHERE id = ?', [JSON.stringify(all), candidate.id]);
  res.json({ ok: true });
});

// marks for the written answers of one candidate: { questionId: marks }
router.put('/candidates/:id/written', async (req, res) => {
  const candidate = await getCandidate(req.params.id);
  const test = await getTest(candidate.test_id);
  if (test.status !== 'ended' || candidate.status !== 'submitted') fail(400, 'Wait until the test is over');

  const answers = JSON.parse(candidate.answers || '{}');
  const old = JSON.parse(candidate.written || '{}');
  const score = JSON.parse(candidate.score);
  const final = JSON.parse(candidate.final_score);
  const written = {};
  let unchecked = 0;

  for (const q of await getQuestions(test.id)) {
    if (q.type !== 'written' || !isAnswered(answers[q.id])) continue;
    const marks = readMarks(req.body.marks?.[q.id]);
    if (marks === null) unchecked++;
    else if (marks >= 0 && marks <= q.marks) written[q.id] = marks;
    else fail(400, `Give 0 to ${q.marks} marks`);

    // only the difference is added, so other mark changes of the admin stay
    const difference = (marks || 0) - (old[q.id] || 0);
    score[q.section_id] = round(score[q.section_id] + difference);
    final[q.section_id] = round(final[q.section_id] + difference);
  }
  await query('UPDATE candidates SET written = ?, unchecked = ?, score = ?, final_score = ? WHERE id = ?', [
    JSON.stringify(written),
    unchecked,
    JSON.stringify(score),
    JSON.stringify(final),
    candidate.id,
  ]);
  await addLog(candidate.id, 'Admin gave marks for written answers');
  res.json({ ok: true });
});

// answer sheet and activity of one candidate
router.get('/candidates/:id', async (req, res) => {
  const candidate = await getCandidate(req.params.id);
  const answers = JSON.parse(candidate.answers || '{}');
  const written = JSON.parse(candidate.written || '{}');
  const questions = await getQuestions(candidate.test_id);
  res.json({
    logs: await query('SELECT event, time FROM logs WHERE candidate_id = ? ORDER BY id', [candidate.id]),
    sheet: questions.map((q) => ({
      id: q.id,
      section_id: q.section_id,
      type: q.type,
      question: q.question,
      answer: q.answer.join(', '),
      given: [].concat(answers[q.id] ?? []).join(', '),
      marks: q.type === 'written' ? (written[q.id] ?? '') : checkAnswer(q, answers[q.id]),
      outOf: q.marks,
    })),
  });
});

export default router;
