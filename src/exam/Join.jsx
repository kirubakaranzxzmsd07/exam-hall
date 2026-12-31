import { useEffect, useState } from 'react';
import { api, sum } from '../api';

// opens the correct keyboard on mobile
function inputType(field) {
  if (/mail/i.test(field)) return 'email';
  if (/phone|mobile/i.test(field)) return 'tel';
  if (/birth|dob/i.test(field)) return 'date';
  return 'text';
}

export default function Join({ code, exam, onDone, t }) {
  const [hasId, setHasId] = useState(false);
  const [error, setError] = useState('');
  const over = exam.status === 'ended'; // then only log in is possible, with exam ID and name
  const login = over || hasId;
  useEffect(() => setError(''), [over]);

  async function submit(e) {
    e.preventDefault();
    try {
      const form = Object.fromEntries(new FormData(e.target));
      await api(`/exam/${code}/${login ? 'login' : 'register'}`, 'POST', form);
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="narrow">
      <h1>{exam.title}</h1>
      <p>
        {over
          ? t('This test is over. Log in to see your result.')
          : t('{0} questions in {1} minutes.', sum(exam.sections, 'questions'), sum(exam.sections, 'minutes'))}
      </p>

      <form className="box" key={login} onSubmit={submit}>
        <h2>{t(login ? 'Log in' : 'Your details')}</h2>
        {login ? (
          <>
            <label>
              {t('Exam ID')} <input name="examId" inputMode="numeric" required />
            </label>
            {over ? (
              <label key="name">
                {t(exam.nameField)} <input name="name" maxLength="100" required />
              </label>
            ) : (
              <label key="pin">
                PIN <input name="pin" inputMode="numeric" maxLength="6" required />
              </label>
            )}
          </>
        ) : (
          exam.fields.map((field) => (
            <label key={field}>
              {t(field)} <input name={field} type={inputType(field)} maxLength="100" required />
            </label>
          ))
        )}
        {error && <p className="error">{t(error)}</p>}
        <button>{t(login ? 'Log in' : 'Send details')}</button>
      </form>

      {!over && (
        <button
          className="link"
          onClick={() => {
            setHasId(!hasId);
            setError('');
          }}
        >
          {t(login ? 'New here? Fill your details' : 'Already have an exam ID? Log in')}
        </button>
      )}
    </main>
  );
}
