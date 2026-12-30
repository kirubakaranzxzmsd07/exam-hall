import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import Brand from '../Brand';
import Login from './Login';
import TestForm from './TestForm';

export const statusText = { draft: 'Not started', live: 'Running now', ended: 'Over' };

export default function Tests() {
  const [tests, setTests] = useState(null);
  const [loggedOut, setLoggedOut] = useState(false);
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();

  const load = () =>
    api('/admin/tests').then(
      (data) => {
        setTests(data);
        setLoggedOut(false);
      },
      () => setLoggedOut(true),
    );
  useEffect(() => {
    load();
  }, []);

  async function create(form) {
    const { id } = await api('/admin/tests', 'POST', form);
    navigate(`/admin/tests/${id}`);
  }

  async function logout() {
    await api('/admin/logout', 'POST');
    setLoggedOut(true);
  }

  if (loggedOut) return <Login onLogin={load} />;
  if (!tests) return null;

  return (
    <>
      <header className="bar">
        <Brand />
        <button className="link" onClick={logout}>
          Log out
        </button>
      </header>
      <main className="page">
        <div className="row">
          <h1>Tests</h1>
          {!adding && <button onClick={() => setAdding(true)}>New test</button>}
        </div>
        {adding && <TestForm onSave={create} onCancel={() => setAdding(false)} />}
        {!tests.length && !adding && <p>No tests yet. Press New test to make the first one.</p>}
        <ul className="list">
          {tests.map((t) => (
            <li key={t.id}>
              <Link to={`/admin/tests/${t.id}`}>{t.title}</Link>
              <span>
                Questions {t.questions}, time {t.minutes} min, candidates {t.candidates}
              </span>
              <span className={'status ' + t.status}>{statusText[t.status]}</span>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
