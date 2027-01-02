import { useEffect } from 'react';
import { sum } from '../api';
import { CALL_LIMIT, app, loadSound } from './calls';
import { AWAY_LIMIT, MAX_RETURNS } from './examLock';

export default function HallTicket({ exam, error, busy, onStart, t }) {
  const { me } = exam;
  const questions = sum(exam.sections, 'questions');
  const minutes = sum(exam.sections, 'minutes');
  useEffect(() => {
    if (!app) loadSound();
  }, []);

  return (
    <main className="ticket">
      {/* exam ID filled like an OMR sheet */}
      <section className="exam-id" role="img" aria-label={`${t('Exam ID')} ${me.examId}`}>
        {String(me.examId)
          .split('')
          .map((digit, i) => (
            <div key={i}>
              <b>{digit}</b>
              {[...'0123456789'].map((n) => (
                <i key={n} className={n === digit ? 'bubble on' : 'bubble'}>
                  {n}
                </i>
              ))}
            </div>
          ))}
      </section>

      <section>
        <h1>{exam.title}</h1>
        <dl>
          {Object.entries(me.details).map(([label, value]) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div>
            <dt>{t('Exam ID')}</dt>
            <dd>{me.examId}</dd>
          </div>
          <div>
            <dt>PIN</dt>
            <dd>{me.pin}</dd>
          </div>
        </dl>
        <p>
          {t(
            'Note your exam ID and PIN. You need them to log in again. After the test your exam ID and name are enough.',
          )}
        </p>

        {exam.sections.length > 1 && (
          <>
            <h2>{t('Sections')}</h2>
            <ul className="section-list">
              {exam.sections.map((s) => (
                <li key={s.id}>
                  {s.title}
                  <span>{t('{0} questions, {1} minutes', s.questions, s.minutes)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2>{t('Rules')}</h2>
        <ul className="rules">
          <li>
            {t('{0} questions in {1} minutes. The time runs from when the admin starts the test.', questions, minutes)}
          </li>
          {exam.sections.length > 1 && (
            <li>{t('When the time of a section is over, the next section opens by itself. You cannot go back.')}</li>
          )}
          {app && (
            <li>
              {t(
                'Press Start test and allow your phone to pin the app. Then Home, Back and other apps do not work until you submit the test. After that your phone may lock itself, open it as usual.',
              )}
            </li>
          )}
          <li>
            {t(
              app
                ? 'If you unpin the app, press Continue test within {0} seconds, or your test is submitted. You can leave and come back only {1} times.'
                : 'Stay on the test screen until you press Exit. If you open another app or close full screen, come back and press Continue test within {0} seconds, or your test is submitted. You can come back only {1} times.',
              AWAY_LIMIT,
              MAX_RETURNS,
            )}
          </li>
          <li>
            {t(
              app
                ? 'If someone calls, cut the call or let it ring. If you attend it, your test is submitted and closed. Turn on Do Not Disturb now.'
                : 'If someone calls, cut the call within {0} seconds. If you attend it, your test is submitted and closed. The microphone of the keyboard is also not allowed. Turn on Do Not Disturb now.',
              CALL_LIMIT,
            )}
          </li>
          <li>{t('Your answers are saved by themselves.')}</li>
          <li>{t('After the result, all candidates can see the rank list with names and marks.')}</li>
        </ul>
      </section>

      <footer>
        {error && <p className="error">{t(error)}</p>}
        {exam.status === 'live' ? (
          <button className="big" disabled={busy} onClick={onStart}>
            {t(busy ? 'Loading' : 'Start test')}
          </button>
        ) : (
          <p className="waiting">{t('Waiting for the admin to start the test. Keep this page open.')}</p>
        )}
      </footer>
    </main>
  );
}
