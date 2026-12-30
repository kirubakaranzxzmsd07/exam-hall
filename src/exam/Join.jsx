import { useState } from 'react';
import { api, sum } from '../api';

// opens the correct keyboard on mobile
function inputType(field) {
  if (/mail/i.test(field)) return 'email';
  if (/phone|mobile/i.test(field)) return 'tel';
  if (/birth|dob/i.test(field)) return 'date';
  return 'text';
}

export default function Join({ code, exam, onDone }) {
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
      <p>
        {sum(exam.sections, 'questions')} questions in {sum(exam.sections, 'minutes')} minutes.
      </p>

      <form className="box" key={login} onSubmit={submit}>
        <h2>{login ? 'Log in' : 'Your details'}</h2>
        {login ? (
          <>
            <label>
              Exam ID <input name="examId" inputMode="numeric" required />
            </label>
            <label>
              PIN <input name="pin" inputMode="numeric" maxLength="6" required />
            </label>
          </>
        ) : (
          exam.fields.map((field) => (
            <label key={field}>
              {field} <input name={field} type={inputType(field)} maxLength="100" required />
            </label>
          ))
        )}
        {error && <p className="error">{error}</p>}
        <button>{login ? 'Log in' : 'Send details'}</button>
      </form>

      {!over && (
        <button
          className="link"
          onClick={() => {
            setLogin(!login);
            setError('');
          }}
        >
          {login ? 'New here? Fill your details' : 'Already have an exam ID? Log in'}
        </button>
      )}
    </main>
  );
}
