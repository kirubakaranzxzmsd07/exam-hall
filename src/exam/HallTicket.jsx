import { sum } from '../api';

export default function HallTicket({ exam, error, onStart }) {
  const { me } = exam;

  return (
    <main className="ticket">
      {/* exam ID filled like an OMR sheet */}
      <section className="exam-id" role="img" aria-label={`Exam ID ${me.examId}`}>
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
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div>
            <dt>Exam ID</dt>
            <dd>{me.examId}</dd>
          </div>
          <div>
            <dt>PIN</dt>
            <dd>{me.pin}</dd>
          </div>
        </dl>
        <p>Note your exam ID and PIN. You need them to log in again.</p>

        {exam.sections.length > 1 && (
          <>
            <h2>Sections</h2>
            <ul className="section-list">
              {exam.sections.map((s) => (
                <li key={s.id}>
                  {s.title}
                  <span>
                    {s.questions} questions, {s.minutes} minutes
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2>Rules</h2>
        <ul className="rules">
          <li>
            {sum(exam.sections, 'questions')} questions in {sum(exam.sections, 'minutes')} minutes. The time runs from
            when the admin starts the test.
          </li>
          {exam.sections.length > 1 && (
            <li>When the time of a section is over, the next section opens by itself. You cannot go back.</li>
          )}
          <li>
            Do not leave the test screen. If you change the tab, open another app, close full screen or refresh, your
            test is submitted at once.
          </li>
          <li>
            Do not answer phone calls or use the microphone of your keyboard. If you do, your test is submitted. Turn on Do
            Not Disturb now.
          </li>
          <li>Your answers are saved by themselves.</li>
        </ul>
      </section>

      <footer>
        {error && <p className="error">{error}</p>}
        {exam.status === 'live' ? (
          <button className="big" onClick={onStart}>
            Start test
          </button>
        ) : (
          <p className="waiting">Waiting for the admin to start the test. Keep this page open.</p>
        )}
      </footer>
    </main>
  );
}
