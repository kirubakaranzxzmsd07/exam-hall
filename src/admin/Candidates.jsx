import { useState } from 'react';
import AnswerSheet from './AnswerSheet';

export default function Candidates({ test, send }) {
  const [open, setOpen] = useState(null);
  const fields = test.fields.split(/\s*,\s*/).filter(Boolean);

  const statusOf = (c) =>
    ({
      pending: 'Waiting for you',
      accepted: 'Accepted',
      rejected: 'Rejected',
      writing: `${c.offline ? 'Offline' : c.reason || 'Writing'}, ${c.answered} answered`,
      submitted: `Submitted: ${c.reason}`,
    })[c.status];

  const count = (status) => test.candidates.filter((c) => c.status === status).length;

  if (!test.candidates.length) return <p>Nobody has joined yet. Share the join link with your candidates.</p>;

  return (
    <>
      <div className="row">
        <p>
          {count('pending')} waiting, {count('accepted')} accepted, {count('writing')} writing, {count('submitted')}{' '}
          submitted.
        </p>
        {count('pending') > 1 && test.status !== 'ended' && (
          <button onClick={() => send(`/tests/${test.id}/accept`, 'POST')}>Accept all {count('pending')}</button>
        )}
      </div>
      <table>
        <thead>
          <tr>
            <th>ID</th>
            {fields.map((f) => (
              <th key={f}>{f}</th>
            ))}
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {test.candidates.map((c) => (
            <tr key={c.id}>
              <td data-label="ID">
                <b>{c.exam_id || 'New'}</b>
                {c.exam_id && test.status !== 'ended' && <small>PIN {c.pin}</small>}
              </td>
              {fields.map((f) => (
                <td key={f} data-label={f}>
                  {c.details[f]}
                </td>
              ))}
              <td data-label="Status">
                <span className={`state ${c.status} ${c.offline ? 'offline' : ''}`}>{statusOf(c)}</span>
              </td>
              <td className="buttons">
                {test.status !== 'ended' && ['pending', 'rejected'].includes(c.status) && (
                  <button onClick={() => send(`/candidates/${c.id}/accept`, 'POST')}>Accept</button>
                )}
                {['pending', 'accepted'].includes(c.status) && test.status !== 'ended' && (
                  <button className="link danger" onClick={() => send(`/candidates/${c.id}/reject`, 'POST')}>
                    Reject
                  </button>
                )}
                {test.status === 'live' && (c.offline || c.status === 'submitted') && (
                  <button className="plain" onClick={() => send(`/candidates/${c.id}/allow`, 'POST')}>
                    Allow again
                  </button>
                )}
                {['writing', 'submitted'].includes(c.status) && (
                  <button className="link" onClick={() => setOpen(c)}>
                    View
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {open && <AnswerSheet candidate={open} test={test} onClose={() => setOpen(null)} />}
    </>
  );
}
