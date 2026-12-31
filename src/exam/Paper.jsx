import { useEffect, useRef, useState } from 'react';
import { api, clock } from '../api';
import { unlockScreen, useExamLock } from './examLock';

const hint = {
  single: 'Choose one answer',
  multiple: 'Choose all the correct answers',
  text: 'Type your answer',
  written: 'Write your answer. The examiner reads it and gives the marks.',
};

export default function Paper({ code, title, me, firstPaper, onClose, t, isTamil, languageButton }) {
  const [paper, setPaper] = useState(firstPaper); // questions of the section that is open now
  const [answers, setAnswers] = useState(firstPaper.answers);
  const [left, setLeft] = useState(firstPaper.left);
  const [current, setCurrent] = useState(0);
  const [marked, setMarked] = useState([]); // marked for review
  const [sheetOpen, setSheetOpen] = useState(false); // only for mobile
  const [asking, setAsking] = useState(false); // "Submit your test?" box
  const [closing, setClosing] = useState(false);
  const [online, setOnline] = useState(true);
  const closed = useRef(false);
  const saving = useRef(false);
  const sent = useRef(firstPaper.answers); // answers that the server already has
  const latest = useRef(); // newest values, for the timers
  latest.current = { paper, answers, left };

  const { section, questions } = paper;
  const q = questions[current];
  const given = answers[q.id] || [];
  const isAnswered = (item) => Boolean(answers[item.id]?.join('').trim());
  const answered = questions.filter(isAnswered).length;
  const review = questions.filter((item) => marked.includes(item.id)).length;
  const lastSection = section.number === section.count;
  const pictureOf = (item) => `/api/exam/${code}/pictures/${item.picture}`;
  const noInternet = <p className="error">{t('No internet. Keep this page open, we are trying again.')}</p>;

  function close() {
    closed.current = true;
    unlockScreen();
    onClose();
  }

  async function finish(reason) {
    if (closed.current) return;
    closed.current = true;
    setClosing(true);
    unlockScreen();

    let sent = false;
    while (!sent) {
      try {
        await api(`/exam/${code}/submit`, 'POST', { answers: latest.current.answers, reason });
        sent = true;
      } catch (err) {
        if (err.status < 500) break;
        setOnline(false);
        await new Promise((done) => setTimeout(done, 3000)); // no internet, try again
      }
    }
    onClose();
  }

  // Saves the answers and asks the server which section is open now.
  async function save() {
    if (closed.current || saving.current) return;
    saving.current = true;
    const newest = latest.current.answers;
    try {
      const data = await api(`/exam/${code}/save`, 'POST', { answers: newest === sent.current ? undefined : newest });
      sent.current = newest;
      setOnline(true);
      if (closed.current) return;
      if (data.status !== 'writing') close();
      else if (!data.section) finish('Time over');
      else if (data.section === latest.current.paper.section.id) setLeft(data.left);
      else openSection(await api(`/exam/${code}/paper`));
    } catch {
      setOnline(false);
    } finally {
      saving.current = false;
    }
  }

  function openSection(next) {
    setPaper(next);
    setLeft(next.left);
    setCurrent(0);
    setSheetOpen(false);
    setAsking(false);
  }

  const warning = useExamLock(finish);

  useEffect(() => {
    const tick = setInterval(() => {
      if (latest.current.left > 0) setLeft(latest.current.left - 1);
      else save(); // section time is over
    }, 1000);
    const saver = setInterval(save, 5000);
    return () => {
      clearInterval(tick);
      clearInterval(saver);
    };
  }, []);

  // loads all pictures early, one after the other, so they show even if the internet goes
  useEffect(() => {
    const waiting = questions.filter((item) => item.picture);
    function loadNext() {
      if (!waiting.length) return;
      const image = new Image();
      image.onload = image.onerror = loadNext;
      image.src = pictureOf(waiting.shift());
    }
    loadNext();
  }, [paper]);

  const setAnswer = (value) => setAnswers({ ...answers, [q.id]: value });

  // the clipboard of a phone keyboard gives no paste event, so a long text at once is not accepted
  function typeAnswer(e) {
    const old = given[0] || '';
    if (e.target.value.length - old.length < 50) setAnswer([e.target.value]);
    else e.target.value = old;
  }

  function choose(option) {
    if (q.type === 'single') setAnswer([option]);
    else setAnswer(given.includes(option) ? given.filter((o) => o !== option) : [...given, option]);
  }

  function toggleMark() {
    setMarked(marked.includes(q.id) ? marked.filter((id) => id !== q.id) : [...marked, q.id]);
  }

  function goTo(index) {
    setCurrent(index);
    setSheetOpen(false);
  }

  if (closing) {
    return (
      <main className="narrow">
        <h1>{t('Submitting your test')}</h1>
        {!online && noInternet}
      </main>
    );
  }

  return (
    <div className="paper">
      <header className="paper-top">
        <b>{section.count > 1 ? t('{0} (section {1} of {2})', section.title, section.number, section.count) : title}</b>
        <span>{t('ID {0}', me.examId)}</span>
        {languageButton}
        <time className={left < 300 ? 'low' : ''}>{clock(left)}</time>
        {!online && (
          <p className="offline-bar">
            {t(
              'No internet. Keep writing, but connect again before the time is over, or the new answers are not saved.',
            )}
          </p>
        )}
      </header>

      <main className="paper-question" key={q.id}>
        <p className="meta">
          <b>{t('Question {0} of {1}', current + 1, questions.length)}</b>
          <span>
            {q.type === 'written' ? t('Marks: {0}', q.marks) : t('Right: +{0}, wrong: {1}', q.marks, -q.minusMarks)}
          </span>
        </p>
        {/* a question or option without Tamil text is shown in English */}
        <p className="question">{(isTamil && q.tamil.question) || q.question}</p>
        {q.picture && <img className="picture" src={pictureOf(q)} alt={t('Picture of this question')} />}
        <small>{t(hint[q.type])}</small>

        {q.type === 'written' && (
          <textarea
            className="typed"
            rows="9"
            value={given[0] || ''}
            maxLength="3000"
            autoComplete="off"
            spellCheck="false"
            aria-label={t('Your answer')}
            onChange={typeAnswer}
          />
        )}
        {q.type === 'text' && (
          <input
            className="typed"
            value={given[0] || ''}
            maxLength="200"
            autoComplete="off"
            spellCheck="false"
            aria-label={t('Your answer')}
            onChange={typeAnswer}
          />
        )}
        {q.options.map((option, i) => (
          <label key={option} className="option">
            <input
              type={q.type === 'single' ? 'radio' : 'checkbox'}
              name="answer"
              checked={given.includes(option)}
              onChange={() => choose(option)}
            />
            <span className="bubble">{'ABCDEF'[i]}</span>
            <span>{(isTamil && q.tamil.options[i]) || option}</span>
          </label>
        ))}

        <div className="buttons">
          <button className="link" onClick={toggleMark}>
            {t(marked.includes(q.id) ? 'Remove review mark' : 'Mark for review')}
          </button>
          {isAnswered(q) && (
            <button className="link" onClick={() => setAnswer([])}>
              {t('Clear answer')}
            </button>
          )}
        </div>
      </main>

      <footer className="paper-nav">
        <button className="plain" disabled={current === 0} onClick={() => goTo(current - 1)}>
          {t('Previous')}
        </button>
        <button className="plain sheet-button" onClick={() => setSheetOpen(true)}>
          {t('{0} of {1} done', answered, questions.length)}
        </button>
        {current === questions.length - 1 && lastSection ? (
          <button onClick={() => setAsking(true)}>{t('Finish')}</button>
        ) : (
          <button disabled={current === questions.length - 1} onClick={() => goTo(current + 1)}>
            {t('Next')}
          </button>
        )}
      </footer>

      <aside className={sheetOpen ? 'answer-sheet open' : 'answer-sheet'}>
        <div className="row">
          <h2>{t('Answer sheet')}</h2>
          <button className="link sheet-close" onClick={() => setSheetOpen(false)}>
            {t('Close')}
          </button>
        </div>
        <div className="numbers">
          {questions.map((item, i) => (
            <button
              key={item.id}
              aria-label={t(isAnswered(item) ? 'Question {0}, answered' : 'Question {0}', i + 1)}
              onClick={() => goTo(i)}
              className={`bubble ${isAnswered(item) ? 'on' : ''} ${marked.includes(item.id) ? 'marked' : ''} ${i === current ? 'current' : ''}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <ul className="legend">
          <li>
            <i className="bubble on" /> {t('Answered {0}', answered)}
          </li>
          <li>
            <i className="bubble" /> {t('Not answered {0}', questions.length - answered)}
          </li>
          <li>
            <i className="bubble marked" /> {t('For review {0}', review)}
          </li>
        </ul>
        {lastSection ? (
          <button onClick={() => setAsking(true)}>{t('Submit test')}</button>
        ) : (
          <p className="waiting">{t('{0} opens when this time is over.', section.next)}</p>
        )}
      </aside>

      {/* exam ID behind the question, to find who shared a photo */}
      <div className="watermark" aria-hidden="true">
        {Array(300).fill(me.examId).join('   ')}
      </div>

      {asking && (
        <div className="cover">
          <section className="popup" role="dialog" aria-label={t('Submit your test?')}>
            <h2>{t('Submit your test?')}</h2>
            <p>
              {t(
                '{0} answered, {1} not answered, {2} marked for review. You cannot come back after this.',
                answered,
                questions.length - answered,
                review,
              )}
            </p>
            <div className="buttons">
              <button className="plain" onClick={() => setAsking(false)}>
                {t('Keep writing')}
              </button>
              <button onClick={() => finish('Submitted by candidate')}>{t('Submit test')}</button>
            </div>
          </section>
        </div>
      )}

      {left === 0 && (
        <div className="cover solid">
          <section className="popup" role="alert">
            <h2>{t('Time is over')}</h2>
            <p>{lastSection ? t('Submitting your test') : t('Opening the next section: {0}.', section.next)}</p>
            {!online && noInternet}
          </section>
        </div>
      )}

      {warning && (
        <div className="cover solid">
          <section className="popup" role="alert">
            <h2>{t(warning.title)}</h2>
            <p>{t(warning.text)}</p>
            <strong>{warning.left}</strong>
          </section>
        </div>
      )}
    </div>
  );
}
