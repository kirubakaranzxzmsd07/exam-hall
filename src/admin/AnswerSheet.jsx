import { useEffect, useState } from 'react';
import { api } from '../api';

export default function AnswerSheet({ candidate, test, send, onClose }) {
  const [data, setData] = useState(null);
  const [marks, setMarks] = useState({}); // for written answers { questionId: marks }
  const { sections } = test;

  useEffect(() => {
    api('/admin/candidates/' + candidate.id).then((sheet) => {
      setData(sheet);
      setMarks(Object.fromEntries(sheet.sheet.map((q) => [q.id, q.marks])));
    }, onClose);
  }, []);

  if (!data) return null;

  const written = data.sheet.filter((q) => q.type === 'written' && q.given);
  const canCheck = test.status === 'ended' && written.length > 0;

  async function save(e) {
    e.preventDefault();
    await send(`/candidates/${candidate.id}/written`, 'PUT', {
      marks: Object.fromEntries(written.map((q) => [q.id, marks[q.id]])),
    });
    onClose();
  }

  return (
    <div className="cover">
      <section className="popup wide">
        <div className="row">
          <h2>
            {candidate.exam_id}, {Object.values(candidate.details)[0]}
          </h2>
          <button className="plain" onClick={onClose}>
            Close
          </button>
        </div>

        {written.length > 0 && (
          <form onSubmit={save}>
            <h3>Written answers</h3>
            {written.map((q) => (
              <div key={q.id} className="written">
                <b className="question">{q.question}</b>
                <p className="given">{q.given}</p>
                {canCheck && (
                  <label>
                    Marks
                    <input
                      type="number"
                      min="0"
                      max={q.outOf}
                      step="0.25"
                      value={marks[q.id]}
                      onChange={(e) => setMarks({ ...marks, [q.id]: e.target.value })}
                    />
                    out of {q.outOf}
                  </label>
                )}
              </div>
            ))}
            {canCheck && <button>Save marks</button>}
          </form>
        )}

        {sections.map((section) => {
          const rows = data.sheet.filter((q) => q.section_id === section.id && !written.includes(q));
          return (
            rows.length > 0 && (
              <div key={section.id}>
                <h3>{sections.length > 1 ? section.title : 'Answers'}</h3>
                <AnswerTable rows={rows} />
              </div>
            )
          );
        })}

        <h3>Activity</h3>
        <ul className="logs">
          {data.logs.map((log, i) => (
            <li key={i}>
              <time>{new Date(log.time).toLocaleTimeString()}</time> {log.event}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function AnswerTable({ rows }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Question</th>
          <th>Given</th>
          <th>Correct answer</th>
          <th>Marks</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((q) => (
          <tr key={q.id}>
            <td data-label="Question">{q.question}</td>
            <td data-label="Given">{q.given || 'Blank'}</td>
            <td data-label="Correct answer">{q.type === 'written' ? 'Written answer' : q.answer}</td>
            <td data-label="Marks">
              <b className={q.marks > 0 ? 'right' : q.marks < 0 ? 'wrong' : ''}>{q.marks || 0}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
