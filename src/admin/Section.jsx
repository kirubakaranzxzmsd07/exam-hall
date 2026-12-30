import { useState } from 'react';
import { api } from '../api';
import QuestionForm from './QuestionForm';
import SectionForm from './SectionForm';

// one section with its questions
export default function Section({ test, section, send, onSaved }) {
  const draft = test.status === 'draft';
  // which form is open: 'new', 'section' or the id of a question
  const [open, setOpen] = useState(draft && test.sections.length === 1 ? 'new' : null);
  const url = `/tests/${test.id}`;
  const questions = test.questions.filter((q) => q.section_id === section.id);
  const showTamil = test.questions.some((q) => q.tamil.question);

  async function saveSection(form) {
    await api(`/admin${url}/sections/${section.id}`, 'PUT', form);
    await onSaved();
    setOpen(null);
  }

  async function saveQuestion(question) {
    if (open === 'new') await api(`/admin${url}/questions`, 'POST', { ...question, section_id: section.id });
    else await api(`/admin${url}/questions/${open}`, 'PUT', question);
    await onSaved();
    if (open !== 'new') setOpen(null);
  }

  function removeSection() {
    if (window.confirm(`Delete ${section.title} and its ${questions.length} questions?`))
      send(`${url}/sections/${section.id}`, 'DELETE');
  }

  function removeQuestion(q) {
    if (window.confirm('Delete this question?')) send(`${url}/questions/${q.id}`, 'DELETE');
  }

  return (
    <section>
      {open === 'section' ? (
        <SectionForm section={section} onSave={saveSection} onCancel={() => setOpen(null)} />
      ) : (
        <div className="row section-head">
          <h2>{section.title}</h2>
          <span>
            Questions {section.questions}, marks {section.marks}, time {section.minutes}
            {section.extra > 0 && ` + ${section.extra}`} min
          </span>
          {draft && (
            <div className="buttons">
              <button className="link" onClick={() => setOpen('section')}>
                Edit
              </button>
              {test.sections.length > 1 && (
                <button className="link danger" onClick={removeSection}>
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <ol className="questions">
        {questions.map((q) => (
          <li key={q.id}>
            {open === q.id ? (
              <QuestionForm question={q} showTamil={showTamil} onSave={saveQuestion} onCancel={() => setOpen(null)} />
            ) : (
              <>
                <p className="question">{q.question}</p>
                {q.tamil.question && <p className="question">{q.tamil.question}</p>}
                {q.picture && (
                  <img className="picture" src={`/api/admin/pictures/${q.picture}`} alt="" loading="lazy" />
                )}
                <ul>
                  {q.options.map((o) => (
                    <li key={o} className={q.answer.includes(o) ? 'correct' : ''}>
                      <i className={q.answer.includes(o) ? 'bubble on' : 'bubble'} /> {o}
                      {q.tamil.options[o] && ` / ${q.tamil.options[o]}`}
                    </li>
                  ))}
                  {q.type === 'text' && <li className="correct">Answer: {q.answer.join(' / ')}</li>}
                  {q.type === 'written' && <li className="correct">Written answer, you give the marks</li>}
                </ul>
                <small>
                  Marks: {q.marks}
                  {q.type !== 'written' && `, cut for a wrong answer: ${q.minus_marks}`}
                </small>
                {draft && (
                  <span className="buttons">
                    <button className="link" onClick={() => setOpen(q.id)}>
                      Edit
                    </button>
                    <button className="link danger" onClick={() => removeQuestion(q)}>
                      Delete
                    </button>
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ol>

      {draft &&
        test.questions.length < 70 &&
        (open === 'new' ? (
          <QuestionForm showTamil={showTamil} onSave={saveQuestion} onCancel={() => setOpen(null)} />
        ) : (
          <button className="plain" onClick={() => setOpen('new')}>
            Add question
          </button>
        ))}
    </section>
  );
}
