import { useEffect, useState } from 'react';
import { api } from '../api';

export default function AnswerSheet({ candidate, sections, onClose }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    api('/admin/candidates/' + candidate.id).then(setData, onClose);
  }, []);

  if (!data) return null;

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
        <h3>Activity</h3>
        <ul className="logs">
          {data.logs.map((log, i) => (
            <li key={i}>
              <time>{new Date(log.time).toLocaleTimeString()}</time> {log.event}
            </li>
          ))}
        </ul>
        {sections.map((section) => (
          <div key={section.id}>
            <h3>{sections.length > 1 ? section.title : 'Answers'}</h3>
            <AnswerTable rows={data.sheet.filter((q) => q.section_id === section.id)} />
          </div>
        ))}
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
            <td data-label="Correct answer">{q.answer}</td>
            <td data-label="Marks">
              <b className={q.marks > 0 ? 'Pass' : q.marks < 0 ? 'Fail' : ''}>{q.marks}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
