import { useState } from 'react';
import { api, sum } from '../api';
import ExcelUpload from './ExcelUpload';
import Section from './Section';
import SectionForm from './SectionForm';

export default function Questions({ test, send, onSaved }) {
  const [adding, setAdding] = useState(false);
  const draft = test.status === 'draft';

  async function addSection(form) {
    await api(`/admin/tests/${test.id}/sections`, 'POST', form);
    await onSaved();
    setAdding(false);
  }

  return (
    <>
      <p>
        {test.questions.length} of 70 questions, total marks {sum(test.sections, 'marks')}.
      </p>
      {draft && <ExcelUpload test={test} onSaved={onSaved} />}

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
