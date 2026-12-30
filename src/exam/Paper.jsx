import { useEffect, useRef, useState } from 'react';
import { api, clock } from '../api';
import { unlockScreen, useExamLock } from './examLock';

const hint = {
  single: 'Choose one answer',
  multiple: 'Choose all the correct answers',
  text: 'Type your answer',
  written: 'Write your answer. The examiner reads it and gives the marks.',
};

export default function Paper({ code, title, me, firstPaper, onClose }) {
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

  // opens all pictures early, so they show even if the internet goes
  useEffect(() => {
    for (const item of questions) if (item.picture) new Image().src = pictureOf(item);
  }, [paper]);

  const setAnswer = (value) => setAnswers({ ...answers, [q.id]: value });

  // the clipboard of a phone keyboard gives no paste event, so a long text at once is not accepted
  function typeAnswer(e) {
    if (e.target.value.length - (given[0] || '').length < 50) setAnswer([e.target.value]);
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
        <h1>Submitting your test</h1>
        {!online && <p className="error">No internet. Keep this page open, we are trying again.</p>}
      </main>
    );
  }

  return (
    <div className="paper">
      <header className="paper-top">
        <b>{section.count > 1 ? `${section.title} (section ${section.number} of ${section.count})` : title}</b>
        <span>ID {me.examId}</span>
        <time className={left < 300 ? 'low' : ''}>{clock(left)}</time>
        {!online && (
          <p className="offline-bar">
            No internet. Keep writing, but connect again before the time is over, or the new answers are not saved.
          </p>
        )}
      </header>

      <main className="paper-question" key={q.id}>
        <p className="meta">
          <b>
            Question {current + 1} of {questions.length}
          </b>
          <span>{q.type === 'written' ? `Marks: ${q.marks}` : `Right: +${q.marks}, wrong: ${-q.minusMarks}`}</span>
        </p>
        <p className="question">{q.question}</p>
        {q.picture && <img className="picture" src={pictureOf(q)} alt="Picture of this question" />}
        <small>{hint[q.type]}</small>

        {q.type === 'written' && (
          <textarea
            className="typed"
            rows="9"
            value={given[0] || ''}
            maxLength="3000"
            autoComplete="off"
            spellCheck="false"
            aria-label="Your answer"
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
            aria-label="Your answer"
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
            <span>{option}</span>
          </label>
        ))}

        <div className="buttons">
          <button className="link" onClick={toggleMark}>
            {marked.includes(q.id) ? 'Remove review mark' : 'Mark for review'}
          </button>
          {isAnswered(q) && (
            <button className="link" onClick={() => setAnswer([])}>
              Clear answer
            </button>
          )}
        </div>
      </main>

      <footer className="paper-nav">
        <button className="plain" disabled={current === 0} onClick={() => goTo(current - 1)}>
          Previous
        </button>
        <button className="plain sheet-button" onClick={() => setSheetOpen(true)}>
          {answered} of {questions.length} done
        </button>
        {current === questions.length - 1 && lastSection ? (
          <button onClick={() => setAsking(true)}>Finish</button>
        ) : (
          <button disabled={current === questions.length - 1} onClick={() => goTo(current + 1)}>
            Next
          </button>
        )}
      </footer>

      <aside className={sheetOpen ? 'answer-sheet open' : 'answer-sheet'}>
        <div className="row">
          <h2>Answer sheet</h2>
          <button className="link sheet-close" onClick={() => setSheetOpen(false)}>
            Close
          </button>
        </div>
        <div className="numbers">
          {questions.map((item, i) => (
            <button
              key={item.id}
              aria-label={`Question ${i + 1}${isAnswered(item) ? ', answered' : ''}`}
              onClick={() => goTo(i)}
              className={`bubble ${isAnswered(item) ? 'on' : ''} ${marked.includes(item.id) ? 'marked' : ''} ${i === current ? 'current' : ''}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <ul className="legend">
          <li>
            <i className="bubble on" /> Answered {answered}
          </li>
          <li>
            <i className="bubble" /> Not answered {questions.length - answered}
          </li>
          <li>
            <i className="bubble marked" /> For review {review}
          </li>
        </ul>
        {lastSection ? (
          <button onClick={() => setAsking(true)}>Submit test</button>
        ) : (
          <p className="waiting">{section.next} opens when this time is over.</p>
        )}
      </aside>

      {/* exam ID behind the question, to find who shared a photo */}
      <div className="watermark" aria-hidden="true">
        {Array(300).fill(me.examId).join('   ')}
      </div>

      {asking && (
        <div className="cover">
          <section className="popup" role="dialog" aria-label="Submit your test?">
            <h2>Submit your test?</h2>
            <p>
              {answered} answered, {questions.length - answered} not answered, {review} marked for review. You cannot
              come back after this.
            </p>
            <div className="buttons">
              <button className="plain" onClick={() => setAsking(false)}>
                Keep writing
              </button>
              <button onClick={() => finish('Submitted by candidate')}>Submit test</button>
            </div>
          </section>
        </div>
      )}

      {left === 0 && (
        <div className="cover solid">
          <section className="popup" role="alert">
            <h2>Time is over</h2>
            <p>{lastSection ? 'Submitting your test.' : `Opening the next section: ${section.next}.`}</p>
            {!online && <p className="error">No internet. Keep this page open, we are trying again.</p>}
          </section>
        </div>
      )}

      {warning && (
        <div className="cover solid">
          <section className="popup" role="alert">
            <h2>{warning.title}</h2>
            <p>{warning.text}</p>
            <strong>{warning.left}</strong>
          </section>
        </div>
      )}
    </div>
  );
}
