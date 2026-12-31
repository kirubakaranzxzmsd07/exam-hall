import { useEffect } from 'react';
import { sum } from '../api';
import { loadSound } from './examLock';

export default function HallTicket({ exam, error, onStart, t }) {
  const { me } = exam;
  const questions = sum(exam.sections, 'questions');
  const minutes = sum(exam.sections, 'minutes');
  useEffect(loadSound, []);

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
          <li>
            {t(
              'Do not leave the test screen. If you change the tab, open another app, close full screen or refresh, your test is submitted at once.',
            )}
          </li>
          <li>
            {t(
              'Do not answer phone calls or use the microphone of your keyboard. If you do, your test is submitted. Turn on Do Not Disturb now.',
            )}
          </li>
          <li>{t('Your answers are saved by themselves.')}</li>
          <li>{t('After the result, all candidates can see the rank list with names and marks.')}</li>
        </ul>
      </section>

      <footer>
        {error && <p className="error">{t(error)}</p>}
        {exam.status === 'live' ? (
          <button className="big" onClick={onStart}>
            {t('Start test')}
          </button>
        ) : (
          <p className="waiting">{t('Waiting for the admin to start the test. Keep this page open.')}</p>
        )}
      </footer>
    </main>
  );
}
