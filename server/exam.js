import crypto from 'crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { query } from './db.js';
import { rankList } from '../src/admin/rank.js';
import {
  addLog,
  fail,
  getLiveSections,
  getResult,
  getRunning,
  getStartedQuestions,
  getTestByCode,
  getTimetable,
  isAnswered,
  isOver,
  pictureType,
  remember,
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

// finds the label of the name: 'Full name' or 'பெயர்'
const findName = (labels) => labels.find((label) => /name|பெயர்/i.test(label));

// the name of a candidate, or the first detail if the form has no name
function nameOf(candidate) {
  const details = JSON.parse(candidate.details);
  return details[findName(Object.keys(details))] || Object.values(details)[0];
}

// only letters and numbers are compared, so "K. Arun" and "k arun" are the same
const plain = (name) =>
  String(name)
    .normalize()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

// finds the test from the link and the candidate from the cookie
router.use('/:code', async (req, res, next) => {
  const { code } = req.params;
  [req.test] = await getTestByCode(code);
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

// why the test is stopped now: a phone call, or the candidate left. Empty when the candidate is writing.
async function saveReason(me, given) {
  const reason = given ? String(given).slice(0, 100) : null;
  if (reason === me.reason) return;
  await query("UPDATE candidates SET reason = ? WHERE id = ? AND status = 'writing'", [reason, me.id]);
  await addLog(me.id, reason || 'Continued the test');
}

// everyone who wrote the test, highest marks first
async function getRanks(testId) {
  const rows = await query(
    "SELECT exam_id, details, final_score FROM candidates WHERE test_id = ? AND status = 'submitted' ORDER BY exam_id",
    [testId],
  );
  const list = rankList(rows.map((c) => ({ ...c, result: getResult(c.final_score) })));
  return list.map((c) => {
    // others see only the name, never the email or phone number
    const details = JSON.parse(c.details);
    return { rank: c.rank, examId: c.exam_id, name: details[findName(Object.keys(details))], total: c.result.total };
  });
}

// used by the form, waiting, hall ticket and result screens
router.get('/:code', async (req, res) => {
  const { test, me } = req;
  // a new visitor gets the login cookie before the form, see /register
  if (!req.cookies['exam_' + test.code]) saveCookie(req, res, crypto.randomUUID());

  const sections = await getLiveSections(test.id);
  const fields = splitFields(test.fields);
  const over = test.status === 'ended';
  const showResult = test.result_out && me?.status === 'submitted';
  res.json({
    title: test.title,
    status: test.status,
    appOnly: Boolean(test.app_only),
    fields,
    nameField: findName(fields) || fields[0], // for the login after the test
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
      name: nameOf(me),
      reason: me.reason,
      // after the test a name is enough to log in, so the PIN, email and phone are not sent any more
      pin: over ? undefined : me.exam_id && me.pin,
      details: over ? undefined : JSON.parse(me.details),
    },
    result: showResult ? getResult(me.final_score) : null,
    ranks: showResult ? await remember(`ranks ${test.id}`, 1, () => getRanks(test.id)) : null,
  });
});

router.post('/:code/register', limiter, async (req, res) => {
  if (req.test.status === 'ended') fail(403, 'This test is over');
  // weak internet: the details are already here, only our answer did not reach the phone
  if (req.me) return res.json({ ok: true });

  const details = {};
  for (const field of splitFields(req.test.fields)) {
    details[field] = String(req.body[field] || '')
      .trim()
      .slice(0, 100);
    if (!details[field]) fail(400, `Enter your ${field}`);
  }
  const token = req.cookies['exam_' + req.test.code] || crypto.randomUUID();
  await query('INSERT INTO candidates (test_id, pin, token, details) VALUES (?, ?, ?, ?)', [
    req.test.id,
    crypto.randomInt(100000, 1000000),
    token,
    JSON.stringify(details),
  ]);
  saveCookie(req, res, token);
  res.json({ ok: true });
});

// before and during the test with exam ID and PIN, after the test with exam ID and name
router.post('/:code/login', limiter, async (req, res) => {
  const { test, body } = req;
  const [me] = await query('SELECT * FROM candidates WHERE test_id = ? AND exam_id = ?', [
    test.id,
    String(body.examId),
  ]);

  if (test.status === 'ended') {
    if (!me || plain(nameOf(me)) !== plain(body.name))
      fail(401, 'Exam ID and name do not match. Type the name as you gave it in the form.');
    saveCookie(req, res, me.token);
    return res.json({ ok: true });
  }

  if (!me || me.pin !== String(body.pin).trim()) fail(401, 'Wrong exam ID or PIN');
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
  const timetable = getTimetable(test, await getLiveSections(test.id));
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
  const { app, noticesCalls } = req.body || {};
  if (test.status !== 'live' || isOver(test)) fail(403, 'The test is not open now');
  if (test.app_only && !app && /Android|iPhone|iPad/.test(req.get('User-Agent')))
    fail(403, 'Open this test in the Exam Hall app');
  const result = await query(
    "UPDATE candidates SET status = 'writing', last_seen = ? WHERE id = ? AND status = 'accepted'",
    [Date.now(), me?.id || 0],
  );
  if (!result.affectedRows) fail(403, 'Ask the admin to allow you');
  let event = app ? 'Started the test in the app' : 'Started the test';
  if (noticesCalls === false) event += '. This phone does not show phone calls';
  await addLog(me.id, event);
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
  const running = getRunning(getTimetable(test, await getLiveSections(test.id)));
  const questions = await getStartedQuestions(test.id);
  if (!questions.some((q) => q.picture === id && q.section_id === running?.id)) fail(404, 'Picture not found');

  const [picture] = await remember(`picture ${id}`, 600, () => query('SELECT data FROM pictures WHERE id = ?', [id]));
  res.type(pictureType(picture.data)).set('Cache-Control', 'private, max-age=3600').send(picture.data);
});

// called every 5 seconds during the test
router.post('/:code/save', async (req, res) => {
  const { test, me } = req;
  if (!me) fail(401, 'Log in again');
  const timetable = getTimetable(test, await getLiveSections(test.id));
  if (me.status === 'writing') {
    await saveAnswers(me, req.body.answers, timetable);
    await saveReason(me, req.body.reason);
  }
  const running = getRunning(timetable);
  res.json({ status: me.status, section: running?.id, left: running?.left });
});

router.post('/:code/submit', async (req, res) => {
  const { test, me } = req;
  if (!me) fail(401, 'Log in again');
  if (me.status === 'writing') {
    await saveAnswers(me, req.body.answers, getTimetable(test, await getLiveSections(test.id)));
    await submitTest(me.id, String(req.body.reason).slice(0, 100));
  }
  res.json({ ok: true });
});

export default router;
