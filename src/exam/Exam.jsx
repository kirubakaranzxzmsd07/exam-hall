import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, sum } from '../api';
import Brand from '../Brand';
import { lockScreen, unlockScreen } from './examLock';
import Join from './Join';
import HallTicket from './HallTicket';
import Paper from './Paper';

// shows the correct screen: join form, waiting, hall ticket, question paper or result
export default function Exam() {
  const { code } = useParams();
  const [exam, setExam] = useState(null);
  const [paper, setPaper] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/exam/' + code).then(setExam, (err) => err.status && setError(err.message));

  // checks every 3 seconds if the admin accepted or started the test, after the test every 30 seconds for the result
  const wait = exam?.status === 'ended' ? 30000 : 3000;
  useEffect(() => {
    if (paper) return;
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, wait);
    return () => clearInterval(timer);
  }, [paper, wait]);

  async function start() {
    setError('');
    try {
      await lockScreen();
      setPaper(await api(`/exam/${code}/start`, 'POST'));
    } catch (err) {
      unlockScreen();
      setError(err.message);
    }
  }

  async function closePaper() {
    await load();
    setPaper(null);
  }

  async function logout() {
    await api(`/exam/${code}/logout`, 'POST');
    load();
  }

  if (paper) return <Paper code={code} title={exam.title} me={exam.me} firstPaper={paper} onClose={closePaper} />;
  if (!exam)
    return (
      error && (
        <main className="narrow">
          <p className="error">{error}</p>
        </main>
      )
    );

  const { me, result } = exam;
  const missed = exam.status === 'ended' && ['pending', 'accepted', 'rejected'].includes(me?.status);
  return (
    <>
      <header className="bar">
        <Brand />
        {me && (
          <button className="link" onClick={logout}>
            Not you? Log out
          </button>
        )}
      </header>

      {!me && <Join code={code} exam={exam} onDone={load} />}
      {me?.status === 'accepted' && !missed && <HallTicket exam={exam} error={error} onStart={start} />}

      {missed && (
        <main className="narrow">
          <h1>This test is over</h1>
          <p>You did not write this test. Contact the admin if this is a mistake.</p>
        </main>
      )}

      {me?.status === 'pending' && !missed && (
        <main className="narrow">
          <h1>Details sent</h1>
          <p>The admin is checking your details. Keep this page open, your exam ID will come here.</p>
        </main>
      )}

      {me?.status === 'rejected' && !missed && (
        <main className="narrow">
          <h1>Not accepted</h1>
          <p>The admin did not accept your details. Correct them and send again.</p>
          <button onClick={logout}>Fill the form again</button>
        </main>
      )}

      {me?.status === 'writing' && (
        <main className="narrow">
          <h1>Your test was closed</h1>
          <p>
            Your answers are safe. Tell the admin your exam ID <b>{me.examId}</b> and ask to allow you again. This page
            will open by itself.
          </p>
        </main>
      )}

      {me?.status === 'submitted' && (
        <main className="narrow">
          <h1>{result ? 'Your result' : 'Test submitted'}</h1>
          <p>
            {Object.values(me.details)[0]}, exam ID {me.examId}
          </p>
          {result ? (
            <section className="box">
              <div className="result">
                <strong>{result.total}</strong> out of {sum(exam.sections, 'marks')}
                {result.pass !== null && (
                  <b className={result.pass ? 'Pass' : 'Fail'}>{result.pass ? 'Pass' : 'Fail'}</b>
                )}
              </div>
              {exam.sections.length > 1 && (
                <ul className="section-list">
                  {exam.sections.map((s) => (
                    <li key={s.id}>
                      {s.title}
                      <b>
                        {result.marks[s.id]} / {s.marks}
                      </b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <>
              {me.reason !== 'Submitted by candidate' && (
                <p className="error">Submitted automatically. Reason: {me.reason}.</p>
              )}
              <p>
                Your result will come on this page after the admin publishes it. You can close it now and open the same
                link later.
              </p>
            </>
          )}
        </main>
      )}
    </>
  );
}
