import { useState } from 'react';
import { sum } from '../api';
import AnswerSheet from './AnswerSheet';
import { downloadResult } from './excel';
import { rankList, resultText } from './rank';

export default function Results({ test, send }) {
  const [open, setOpen] = useState(null);
  const [passMarks, setPassMarks] = useState(test.pass_marks ?? '');
  const [sectionPass, setSectionPass] = useState(
    Object.fromEntries(test.sections.map((s) => [s.id, s.pass_marks ?? ''])),
  );
  const many = test.sections.length > 1;
  const total = sum(test.sections, 'marks');
  const unchecked = sum(test.candidates, 'unchecked');

  if (test.status !== 'ended') return <p>Results will be ready here when the test is over.</p>;

  const save = (show) =>
    send(`/tests/${test.id}/result`, 'PUT', { pass_marks: passMarks, sections: sectionPass, result_out: show });

  function publish() {
    if (!test.result_out && unchecked && !window.confirm(`Written answers without marks: ${unchecked}. Publish anyway?`))
      return;
    save(!test.result_out);
  }

  return (
    <>
      <section className="box">
        <div className="pass-marks">
          {many &&
            test.sections.map((s) => (
              <label key={s.id}>
                {s.title} pass marks (out of {s.marks}){' '}
                <input
                  type="number"
                  step="0.25"
                  value={sectionPass[s.id]}
                  onChange={(e) => setSectionPass({ ...sectionPass, [s.id]: e.target.value })}
                />
              </label>
            ))}
          <label>
            {many ? 'Total pass marks' : 'Pass marks'} (out of {total}){' '}
            <input type="number" step="0.25" value={passMarks} onChange={(e) => setPassMarks(e.target.value)} />
          </label>
        </div>
        {many && (
          <small>Leave a box empty if it has no pass marks. To pass, a candidate needs all the filled ones.</small>
        )}
        <div className="buttons">
          <button className="plain" onClick={() => save(test.result_out)}>
            Save pass marks
          </button>
          <button className="plain" onClick={() => downloadResult(test)}>
            Download Excel
          </button>
          <button onClick={publish}>{test.result_out ? 'Hide result' : 'Publish result'}</button>
          <span className={test.result_out ? 'status live' : 'status'}>
            {test.result_out ? 'Candidates can see the result' : 'Hidden from candidates'}
          </span>
        </div>
      </section>

      {unchecked > 0 && (
        <p>
          <b className="unchecked">Written answers to check: {unchecked}</b> Press Check, read the answer and give the marks.
        </p>
      )}

      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>ID</th>
              <th>Name</th>
              {test.sections.map((s) => (
                <th key={s.id}>{many ? s.title : 'Marks'}</th>
              ))}
              {many && <th>Total</th>}
              <th>Result</th>
              <th>How it ended</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rankList(test.candidates).map((c) => (
              <tr key={c.id}>
                <td data-label="Rank">{c.rank}</td>
                <td data-label="ID">
                  <b>{c.exam_id}</b>
                </td>
                <td data-label="Name">{Object.values(c.details)[0]}</td>
                {test.sections.map((s) => (
                  <td key={s.id} data-label={many ? s.title : 'Marks'}>
                    {c.result && (
                      <Marks
                        key={c.result.marks[s.id]}
                        label={`${s.title} marks of ${c.exam_id}`}
                        value={c.result.marks[s.id]}
                        counted={c.score[s.id]}
                        onSave={(marks) => send(`/candidates/${c.id}/marks`, 'PUT', { section_id: s.id, marks })}
                      />
                    )}
                  </td>
                ))}
                {many && (
                  <td data-label="Total">
                    <b>{c.result?.total}</b>
                  </td>
                )}
                <td data-label="Result">
                  <b className={resultText(c)}>{resultText(c)}</b>
                </td>
                <td data-label="How it ended">{c.reason}</td>
                <td className="buttons">
                  {c.result && (
                    <button className={c.unchecked ? '' : 'link'} onClick={() => setOpen(c)}>
                      {c.unchecked ? 'Check' : 'View'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && <AnswerSheet candidate={open} test={test} send={send} onClose={() => setOpen(null)} />}
    </>
  );
}

// admin can type new marks, the Save button shows only when they are changed
function Marks({ label, value, counted, onSave }) {
  const [marks, setMarks] = useState(value);
  const changed = marks !== '' && Number(marks) !== value;

  return (
    <span className="final-marks">
      <input type="number" step="0.25" aria-label={label} value={marks} onChange={(e) => setMarks(e.target.value)} />
      {changed && <button onClick={() => onSave(marks)}>Save</button>}
      {value !== counted && <small>System: {counted}</small>}
    </span>
  );
}
