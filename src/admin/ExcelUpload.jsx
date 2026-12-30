import { useState } from 'react';
import { api } from '../api';
import { downloadSample, readQuestions } from './excel';

export default function ExcelUpload({ test, onSaved }) {
  const [file, setFile] = useState(null); // { questions, mistakes }
  const [error, setError] = useState('');

  async function choose(e) {
    const chosen = e.target.files[0];
    e.target.value = ''; // the same file can be chosen again after a correction
    setError('');
    try {
      setFile(await readQuestions(chosen, test.sections));
    } catch {
      setFile(null);
      setError('This file did not open. Use the sample file and save it as .xlsx');
    }
  }

  async function add() {
    try {
      await api(`/admin/tests/${test.id}/import`, 'POST', { questions: file.questions });
      await onSaved();
      setFile(null);
    } catch (err) {
      setError(err.message);
    }
  }

  function cancel() {
    setFile(null);
    setError('');
  }

  return (
    <section className="box">
      <div className="row">
        <div>
          <b>Add questions from Excel</b>
          <small>Fill the sample file and upload it. Pictures can be added later with Edit.</small>
        </div>
        <div className="buttons">
          <button className="plain" onClick={() => downloadSample(test.sections)}>
            Download sample
          </button>
          <label className="upload">
            Upload Excel
            <input type="file" accept=".xlsx" onChange={choose} />
          </label>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {file?.mistakes.length > 0 && (
        <div className="error">
          <b>Nothing is saved. Correct this in Excel and upload again:</b>
          <ul>
            {file.mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {file?.mistakes.length === 0 && (
        <>
          <p>{file.questions.length} questions are correct. Check them and press Add.</p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Question</th>
                  <th>Options</th>
                  <th>Correct answer</th>
                  <th>Marks</th>
                  <th>Cut</th>
                </tr>
              </thead>
              <tbody>
                {file.questions.map((q, i) => (
                  <tr key={i}>
                    <td data-label="Section">{q.section}</td>
                    <td data-label="Question">{q.question}</td>
                    <td data-label="Options">{q.options.join(', ') || 'Typed answer'}</td>
                    <td data-label="Correct answer">{q.answer.join(', ')}</td>
                    <td data-label="Marks">{q.marks}</td>
                    <td data-label="Cut">{q.minus_marks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="buttons">
            <button onClick={add}>Add {file.questions.length} questions</button>
            <button className="plain" onClick={cancel}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
