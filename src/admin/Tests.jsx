import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, sum } from '../api';
import Brand from '../Brand';
import Login from './Login';
import TestForm from './TestForm';

export const statusText = { draft: 'Not started', live: 'Running now', ended: 'Over' };

// tests with 70 people that the free plans of Render and TiDB allow in a month, see HOSTING.md
const FREE_TESTS = 50;

const showDate = (date) => new Date(date).toLocaleDateString('en-IN', { dateStyle: 'medium' });
const monthOf = (date) => new Date(date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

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

  async function remove(test) {
    if (!window.confirm(`Delete "${test.title}" with its ${test.candidates} candidates and results?`)) return;
    await api('/admin/tests/' + test.id, 'DELETE').catch((err) => window.alert(err.message));
    load();
  }

  if (loggedOut) return <Login onLogin={load} />;
  if (!tests) return <p className="loading">Loading</p>;

  const today = new Date();
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const thisMonth = tests.filter((t) => t.started_at && monthOf(t.started_at) === monthOf(today));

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
        <p className="month">
          <b>
            Tests in {monthOf(today)}: {thisMonth.length}, candidates: {sum(thisMonth, 'candidates')}
          </b>
          The free plan is enough for about {FREE_TESTS} tests with 70 candidates in a month. The count starts again on{' '}
          {showDate(nextMonth)}.
        </p>
        {!tests.length && !adding && <p>No tests yet. Press New test to make the first one.</p>}
        <ul className="list">
          {tests.map((t) => (
            <li key={t.id}>
              <Link to={`/admin/tests/${t.id}`}>{t.title}</Link>
              <span>
                {t.started_at && `${showDate(t.started_at)}, `}
                {t.questions} questions, {t.minutes} min, {t.candidates} candidates
              </span>
              <span className={'status ' + t.status}>{statusText[t.status]}</span>
              {t.status !== 'live' && (
                <button className="link danger" aria-label={`Delete ${t.title}`} onClick={() => remove(t)}>
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
