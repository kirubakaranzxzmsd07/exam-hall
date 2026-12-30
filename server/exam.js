import crypto from 'crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { query } from './db.js';
import {
  addLog,
  fail,
  getResult,
  getRunning,
  getSections,
  getStartedQuestions,
  getTimetable,
  isAnswered,
  isOver,
  once,
  shuffle,
  submitTest,
  visitorIp,
} from './helpers.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  keyGenerator: visitorIp,
  message: { error: 'Too many tries. Wait 15 minutes.' },
});

// 'Full name, Email' -> ['Full name', 'Email']
const splitFields = (fields) => fields.split(/\s*,\s*/).filter(Boolean);

// finds the test from the link and the candidate from the cookie
router.use('/:code', async (req, res, next) => {
  const { code } = req.params;
  [req.test] = await query('SELECT * FROM tests WHERE code = ?', [code]);
  if (!req.test) fail(404, 'This test link is not correct');

  const token = req.cookies['exam_' + code] || '';
  [req.me] = await query('SELECT * FROM candidates WHERE test_id = ? AND token = ?', [req.test.id, token]);
  next();
});

function saveCookie(req, res, token) {
  const week = 7 * 24 * 60 * 60 * 1000;
  res.cookie('exam_' + req.test.code, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    maxAge: 4 * week,
  });
}

// Saves only the answers of the section that is open now. 10 seconds extra for slow internet.
async function saveAnswers(me, answers, timetable) {
  const now = Date.now();
  const gap = Math.round((now - me.last_seen) / 1000);
  if (gap > 20) await addLog(me.id, `No internet for ${gap} seconds`);
  // the browser sends the answers only when they are changed
  if (!answers) return query('UPDATE candidates SET last_seen = ? WHERE id = ?', [now, me.id]);

  const open = timetable.filter((s) => s.start <= now && now < s.end + 10000).map((s) => s.id);
  const saved = JSON.parse(me.answers || '{}');
  for (const q of await getStartedQuestions(me.test_id)) {
    if (open.includes(q.section_id) && answers[q.id]) saved[q.id] = answers[q.id];
  }
  await query("UPDATE candidates SET answers = ?, answered = ?, last_seen = ? WHERE id = ? AND status = 'writing'", [
    JSON.stringify(saved),
    Object.values(saved).filter(isAnswered).length,
    now,
    me.id,
  ]);
}

// used by the form, waiting, hall ticket and result screens
router.get('/:code', async (req, res) => {
  const { test, me } = req;
  const sections = await getSections(test.id);
  const showResult = test.result_out && me?.status === 'submitted';
  res.json({
    title: test.title,
    status: test.status,
    fields: splitFields(test.fields),
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title,
      minutes: s.minutes + s.extra,
      questions: s.questions,
      marks: s.marks,
    })),
    me: me && {
      status: me.status,
      examId: me.exam_id,
      pin: me.exam_id && me.pin,
      details: JSON.parse(me.details),
      reason: me.reason,
    },
    result: showResult ? getResult(test, sections, me.final_score) : null,
  });
});

router.post('/:code/register', limiter, async (req, res) => {
  if (req.test.status === 'ended') fail(403, 'This test is over');

  const details = {};
  for (const field of splitFields(req.test.fields)) {
    details[field] = String(req.body[field] || '')
      .trim()
      .slice(0, 100);
    if (!details[field]) fail(400, `Enter your ${field}`);
  }
  const token = crypto.randomUUID();
  await query('INSERT INTO candidates (test_id, pin, token, details) VALUES (?, ?, ?, ?)', [
    req.test.id,
    crypto.randomInt(100000, 1000000),
    token,
    JSON.stringify(details),
  ]);
  saveCookie(req, res, token);
  res.json({ ok: true });
});

router.post('/:code/login', limiter, async (req, res) => {
  const [me] = await query('SELECT * FROM candidates WHERE test_id = ? AND exam_id = ? AND pin = ?', [
    req.test.id,
    String(req.body.examId),
    String(req.body.pin),
  ]);
  if (!me) fail(401, 'Wrong exam ID or PIN');
  if (me.status === 'writing') fail(403, 'Your test is open on another device. Ask the admin to allow you again.');

  // new token, so the old device is logged out
  const token = crypto.randomUUID();
  await query('UPDATE candidates SET token = ? WHERE id = ?', [token, me.id]);
  saveCookie(req, res, token);
  res.json({ ok: true });
});

router.post('/:code/logout', (req, res) => {
  res.clearCookie('exam_' + req.test.code);
  res.json({ ok: true });
});

// questions of the section that is open now
async function getPaper(test, me) {
  const timetable = await getTimetable(test);
  const section = getRunning(timetable);
  if (!section) fail(403, 'The test is over');

  const number = timetable.findIndex((s) => s.id === section.id) + 1;
  const questions = (await getStartedQuestions(test.id)).filter((q) => q.section_id === section.id);
  return {
    section: {
      id: section.id,
      title: section.title,
      number,
      count: timetable.length,
      next: timetable[number]?.title,
    },
    left: section.left,
    // correct answers are never sent to the browser
    questions: shuffle(questions, me.id).map((q) => {
      const options = test.shuffle_options ? shuffle(q.options, `${me.id}-${q.id}`) : q.options;
      return {
        id: q.id,
        type: q.type,
        question: q.question,
        picture: q.picture,
        marks: q.marks,
        minusMarks: q.minus_marks,
        options,
        tamil: { question: q.tamil.question, options: options.map((o) => q.tamil.options[o]) }, // same order
      };
    }),
    answers: JSON.parse(me.answers || '{}'),
  };
}

router.post('/:code/start', async (req, res) => {
  const { test, me } = req;
  if (test.status !== 'live' || isOver(test)) fail(403, 'The test is not open now');
  const result = await query(
    "UPDATE candidates SET status = 'writing', last_seen = ? WHERE id = ? AND status = 'accepted'",
    [Date.now(), me?.id || 0],
  );
  if (!result.affectedRows) fail(403, 'Ask the admin to allow you');
  await addLog(me.id, 'Started the test');
  res.json(await getPaper(test, me));
});

// called when the next section opens
router.get('/:code/paper', async (req, res) => {
  if (req.me?.status !== 'writing') fail(403, 'Ask the admin to allow you');
  res.json(await getPaper(req.test, req.me));
});

router.get('/:code/pictures/:id', async (req, res) => {
  const { test, me } = req;
  if (me?.status !== 'writing') fail(404, 'Picture not found');
  const id = Number(req.params.id);
  const running = getRunning(await getTimetable(test));
  const questions = await getStartedQuestions(test.id);
  if (!questions.some((q) => q.picture === id && q.section_id === running?.id)) fail(404, 'Picture not found');

  const [picture] = await once(`picture ${id}`, () => query('SELECT data FROM pictures WHERE id = ?', [id]));
  res.type('jpg').set('Cache-Control', 'private, max-age=3600').send(picture.data);
});

// called every 5 seconds during the test
router.post('/:code/save', async (req, res) => {
  const { test, me } = req;
  if (!me) fail(401, 'Log in again');
  const timetable = await getTimetable(test);
  if (me.status === 'writing') await saveAnswers(me, req.body.answers, timetable);
  const running = getRunning(timetable);
  res.json({ status: me.status, section: running?.id, left: running?.left });
});

router.post('/:code/submit', async (req, res) => {
  const { test, me } = req;
  if (!me) fail(401, 'Log in again');
  if (me.status === 'writing') {
    await saveAnswers(me, req.body.answers, await getTimetable(test));
    await submitTest(me.id, String(req.body.reason).slice(0, 100));
  }
  res.json({ ok: true });
});

export default router;
