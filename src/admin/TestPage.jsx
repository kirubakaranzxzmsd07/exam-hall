import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, clock, sum } from '../api';
import Brand from '../Brand';
import TestForm from './TestForm';
import Questions from './Questions';
import Candidates from './Candidates';
import Results from './Results';
import { statusText } from './Tests';

export default function TestPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [tab, setTab] = useState('Questions');
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const load = (part = '') =>
    api(`/admin/tests/${id}${part}`).then(
      (data) => setTest((old) => ({ ...old, ...data })),
      (err) => err.status < 500 && navigate('/admin'),
    );

  // Gets new candidates and the live status every few seconds, but not when the test is over or this tab is in the
  // background. Questions cannot change during the test, so they are not loaded again then.
  const over = test?.status === 'ended';
  const live = test?.status === 'live';
  useEffect(() => {
    load();
    if (over) return;
    const seconds = live ? 5 : 3;
    const timer = setInterval(() => {
      if (!document.hidden) load(live ? '?only=candidates' : '');
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [id, over, live]);

  // the clock goes on every second between two answers of the server
  useEffect(() => {
    if (!live) return;
    const tick = setInterval(() => {
      setTest((old) => ({
        ...old,
        running: old.running && { ...old.running, left: Math.max(0, old.running.left - 1) },
      }));
    }, 1000);
    return () => clearInterval(tick);
  }, [live]);

  // saves a change and shows the new data
  async function send(url, method, body) {
    setError('');
    try {
      await api('/admin' + url, method, body);
      await load();
    } catch (err) {
      if (err.status === 401) navigate('/admin'); // logged out, the server was restarted
      setError(err.message);
    }
  }

  async function saveTest(form) {
    await api('/admin/tests/' + id, 'PUT', form);
    await load();
    setEditing(false);
  }

  async function deleteTest() {
    if (!window.confirm('Delete this test with all questions, candidates and results?')) return;
    await api('/admin/tests/' + id, 'DELETE');
    navigate('/admin');
  }

  async function copyTest() {
    if (!window.confirm('Make a new test with the same questions?')) return;
    const { id: newId } = await api(`/admin/tests/${id}/copy`, 'POST');
    window.location.href = `/admin/tests/${newId}`; // opens it fresh, without the old forms
  }

  if (!test) return <p className="loading">Loading</p>;

  const link = `${window.location.origin}/exam/${test.code}`;
  const waiting = test.candidates.filter((c) => c.status === 'pending').length;
  const accepted = test.candidates.filter((c) => c.status === 'accepted').length;

  function statusLine() {
    const { status, sections, running } = test;
    if (running) return `${sections.length > 1 ? running.title + ': ' : ''}${clock(running.left)} left`;
    return status === 'live' ? 'Closing the test' : statusText[status];
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      window.prompt('Copy this link', link); // copy button works only on https
    }
  }

  function start() {
    if (
      window.confirm(`Start the test now for ${accepted} accepted candidates? Questions cannot be changed after this.`)
    ) {
      send(`/tests/${id}/start`, 'POST');
    }
  }

  function addTime() {
    const place = test.sections.length > 1 ? ` in ${test.running.title}` : '';
    if (window.confirm(`Give everyone 5 more minutes${place}?`)) send(`/tests/${id}/extra`, 'POST');
  }

  function stop() {
    if (window.confirm('Stop the test now? All candidates will be submitted.')) send(`/tests/${id}/stop`, 'POST');
  }

  return (
    <>
      <header className="bar">
        <Brand />
        <Link to="/admin">All tests</Link>
      </header>
      <main className="page">
        <div className="row">
          <div>
            <h1>{test.title}</h1>
            <p>
              {sum(test.sections, 'minutes')} minutes, exam IDs {test.first_id} to {test.first_id + test.seats - 1}
            </p>
          </div>
          <div className="buttons">
            {test.status === 'draft' && (
              <button className="link" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
            <button className="link" onClick={copyTest}>
              Copy test
            </button>
            {test.status !== 'live' && (
              <button className="link danger" onClick={deleteTest}>
                Delete
              </button>
            )}
          </div>
        </div>

        {editing && <TestForm test={test} onSave={saveTest} onCancel={() => setEditing(false)} />}

        <section className="box control">
          <div>
            <b>Join link</b>
            <code>{link}</code>
            {link.includes('localhost') && (
              <small>
                This link works only on this computer. Open the admin page from your website address to get the link to
                share.
              </small>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={Boolean(test.app_only)}
                disabled={over}
                onChange={(e) => send(`/tests/${id}/app`, 'PUT', { app_only: e.target.checked })}
              />
              Phones need the Exam Hall app
            </label>
            <small>
              In the app nobody can minimize the test, and it knows if a call is attended or cut. Android only:
              candidates with an iPhone use a laptop.
            </small>
          </div>
          <button className="plain" onClick={copyLink}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <span className={'status ' + test.status}>{statusLine()}</span>
          {test.status === 'draft' && <button onClick={start}>Start test</button>}
          {test.running && (
            <button className="plain" onClick={addTime}>
              Add 5 minutes
            </button>
          )}
          {test.status === 'live' && (
            <button className="stop" onClick={stop}>
              Stop test
            </button>
          )}
        </section>

        {error && <p className="error">{error}</p>}

        <nav className="tabs">
          {['Questions', 'Candidates', 'Results'].map((name) => (
            <button key={name} className={tab === name ? 'on' : ''} onClick={() => setTab(name)}>
              {name}
              {name === 'Questions' && ` (${test.questions.length})`}
              {name === 'Candidates' && ` (${test.candidates.length})`}
              {name === 'Candidates' && waiting > 0 && <b className="new">{waiting} new</b>}
            </button>
          ))}
        </nav>

        {tab === 'Questions' && <Questions test={test} send={send} onSaved={() => load()} />}
        {tab === 'Candidates' && <Candidates test={test} send={send} />}
        {tab === 'Results' && <Results test={test} send={send} />}
      </main>
    </>
  );
}
