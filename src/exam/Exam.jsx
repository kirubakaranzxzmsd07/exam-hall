import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, sum } from '../api';
import Brand from '../Brand';
import { lockScreen, unlockScreen } from './examLock';
import { translate } from './language';
import Join from './Join';
import HallTicket from './HallTicket';
import Paper from './Paper';

// shows the correct screen: join form, waiting, hall ticket, question paper or result
export default function Exam() {
  const { code } = useParams();
  const [exam, setExam] = useState(null);
  const [paper, setPaper] = useState(null);
  const [error, setError] = useState('');
  const [language, setLanguage] = useState(document.cookie.includes('language=ta') ? 'ta' : 'en');
  const t = translate(language);

  // the browser remembers the language for a year
  useEffect(() => {
    document.cookie = `language=${language}; path=/; max-age=31536000`;
    document.documentElement.lang = language;
  }, [language]);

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

  const languageButton = (
    <button className="link" onClick={() => setLanguage(language === 'en' ? 'ta' : 'en')}>
      {language === 'en' ? 'தமிழ்' : 'English'}
    </button>
  );

  if (paper)
    return (
      <Paper
        code={code}
        title={exam.title}
        me={exam.me}
        firstPaper={paper}
        onClose={closePaper}
        t={t}
        isTamil={language === 'ta'}
        languageButton={languageButton}
      />
    );
  if (!exam)
    return (
      <main className="narrow">
        {error ? <p className="error">{t(error)}</p> : <p className="loading">{t('Loading')}</p>}
      </main>
    );

  const { me, result } = exam;
  const missed = exam.status === 'ended' && ['pending', 'accepted', 'rejected'].includes(me?.status);
  return (
    <>
      <header className="bar">
        <Brand />
        <div className="buttons">
          {languageButton}
          {me && (
            <button className="link" onClick={logout}>
              {t('Not you? Log out')}
            </button>
          )}
        </div>
      </header>

      {!me && <Join code={code} exam={exam} onDone={load} t={t} />}
      {me?.status === 'accepted' && !missed && <HallTicket exam={exam} error={error} onStart={start} t={t} />}

      {missed && (
        <main className="narrow">
          <h1>{t('This test is over')}</h1>
          <p>{t('You did not write this test. Contact the admin if this is a mistake.')}</p>
        </main>
      )}

      {me?.status === 'pending' && !missed && (
        <main className="narrow">
          <h1>{t('Details sent')}</h1>
          <p>{t('The admin is checking your details. Keep this page open, your exam ID will come here.')}</p>
        </main>
      )}

      {me?.status === 'rejected' && !missed && (
        <main className="narrow">
          <h1>{t('Not accepted')}</h1>
          <p>{t('The admin did not accept your details. Correct them and send again.')}</p>
          <button onClick={logout}>{t('Fill the form again')}</button>
        </main>
      )}

      {me?.status === 'writing' && (
        <main className="narrow">
          <h1>{t('Your test was closed')}</h1>
          <p>
            {t(
              'Your answers are safe. Tell the admin your exam ID {0} and ask to allow you again. This page will open by itself.',
              me.examId,
            )}
          </p>
        </main>
      )}

      {me?.status === 'submitted' && (
        <main className="narrow">
          <h1>{t(result ? 'Your result' : 'Test submitted')}</h1>
          <p>{t('{0}, exam ID {1}', Object.values(me.details)[0], me.examId)}</p>
          {result ? (
            <section className="box">
              <div className="result">
                <strong>{result.total}</strong> {t('out of {0}', sum(exam.sections, 'marks'))}
                {result.pass !== null && (
                  <b className={result.pass ? 'Pass' : 'Fail'}>{t(result.pass ? 'Pass' : 'Fail')}</b>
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
                <p className="error">{t('Submitted automatically. Reason: {0}.', t(me.reason))}</p>
              )}
              <p>
                {t(
                  'Your result will come on this page after the admin publishes it. You can close it now and open the same link later.',
                )}
              </p>
            </>
          )}
        </main>
      )}
    </>
  );
}
