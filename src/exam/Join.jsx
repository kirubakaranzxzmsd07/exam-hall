import { useState } from 'react';
import { api, sum } from '../api';

// opens the correct keyboard on mobile
function inputType(field) {
  if (/mail/i.test(field)) return 'email';
  if (/phone|mobile/i.test(field)) return 'tel';
  if (/birth|dob/i.test(field)) return 'date';
  return 'text';
}

export default function Join({ code, exam, onDone, t }) {
  const over = exam.status === 'ended';
  const [login, setLogin] = useState(over);
  const [error, setError] = useState('');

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
      <p>{t('{0} questions in {1} minutes.', sum(exam.sections, 'questions'), sum(exam.sections, 'minutes'))}</p>

      <form className="box" key={login} onSubmit={submit}>
        <h2>{t(login ? 'Log in' : 'Your details')}</h2>
        {login ? (
          <>
            <label>
              {t('Exam ID')} <input name="examId" inputMode="numeric" required />
            </label>
            <label>
              PIN <input name="pin" inputMode="numeric" maxLength="6" required />
            </label>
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
            setLogin(!login);
            setError('');
          }}
        >
          {t(login ? 'New here? Fill your details' : 'Already have an exam ID? Log in')}
        </button>
      )}
    </main>
  );
}
