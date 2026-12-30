import { useRef, useState } from 'react';
import { api, sum } from '../api';
import Section from './Section';
import SectionForm from './SectionForm';

// numbers and Tamil sentences need no translation
const isEnglish = (text) => /[a-z]/i.test(text) && !/[\u0B80-\u0BFF]/.test(text);

export default function Questions({ test, send, onSaved }) {
  const [adding, setAdding] = useState(false);
  const [progress, setProgress] = useState('');
  const [note, setNote] = useState('');
  const stop = useRef(); // for the Stop button
  const draft = test.status === 'draft';
  const noTamil = test.questions.filter((q) => !q.tamil.question && isEnglish(q.question));

  async function addSection(form) {
    await api(`/admin/tests/${test.id}/sections`, 'POST', form);
    await onSaved();
    setAdding(false);
  }

  // Chrome on a computer has a free translator. It is downloaded at the first use.
  async function translateAll() {
    stop.current = new AbortController();
    const { signal } = stop.current;
    setNote('');
    setProgress('Getting the translator ready. The first time it can take a few minutes.');
    try {
      const translator = await window.Translator.create({
        sourceLanguage: 'en',
        targetLanguage: 'ta',
        signal,
        monitor: (download) =>
          download.addEventListener('downloadprogress', (e) =>
            setProgress(`Downloading the translator, only the first time: ${Math.round(e.loaded * 100)}%`),
          ),
      });
      const toTamil = (text) => (isEnglish(text) ? translator.translate(text, { signal }) : '');

      for (const [i, q] of noTamil.entries()) {
        setProgress(`Translating question ${i + 1} of ${noTamil.length}. Keep this page open.`);
        const tamil = { question: await toTamil(q.question), options: {} };
        for (const o of q.options) tamil.options[o] = q.tamil.options[o] || (await toTamil(o));
        const answer = [...q.answer];
        if (q.type === 'text' && !answer[1]) answer.push(await toTamil(answer[0]));
        const change = { ...q, answer: answer.filter(Boolean), tamil, picture: undefined }; // undefined: the picture stays
        await api(`/admin/tests/${test.id}/questions/${q.id}`, 'PUT', change);
      }
      setNote('Translated. Read the Tamil text of every question, the translator can make mistakes.');
    } catch {
      setNote('Not all questions are translated. Try again, or press Edit on a question and type the Tamil text.');
    }
    await onSaved();
    setProgress('');
  }

  return (
    <>
      <div className="row">
        <p>
          {test.questions.length} of 70 questions, total marks {sum(test.sections, 'marks')}.
        </p>
        {draft && noTamil.length > 0 && 'Translator' in window && (
          <button className="plain" onClick={translateAll}>
            Translate to Tamil ({noTamil.length})
          </button>
        )}
      </div>
      {note && <p className="waiting">{note}</p>}
      {progress && (
        <div className="cover">
          <section className="popup" role="status">
            <h2>Translating to Tamil</h2>
            <p>{progress}</p>
            <button className="plain" onClick={() => stop.current.abort()}>
              Stop
            </button>
          </section>
        </div>
      )}

      {test.sections.map((section) => (
        <Section key={section.id} test={test} section={section} send={send} onSaved={onSaved} />
      ))}

      {draft && adding && <SectionForm onSave={addSection} onCancel={() => setAdding(false)} />}
      {draft && !adding && (
        <div className="row add-section">
          <button className="plain" onClick={() => setAdding(true)}>
            Add section
          </button>
          <small>Each section has its own time. When it is over, the next section opens for everyone.</small>
        </div>
      )}
    </>
  );
}
