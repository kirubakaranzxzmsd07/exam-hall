import { useState } from 'react';

const focus = (box) => box?.focus(); // the cursor is in the name box when the form opens

export default function SectionForm({ section, onSave, onCancel }) {
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    try {
      await onSave(Object.fromEntries(new FormData(e.target)));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="box" onSubmit={submit}>
      <h2>{section ? 'Edit section' : 'Add a section'}</h2>
      <div className="columns">
        <label>
          Section name <input name="title" maxLength="80" defaultValue={section?.title} required ref={focus} />
        </label>
        <label>
          Time (minutes){' '}
          <input name="minutes" type="number" min="1" max="600" defaultValue={section?.minutes || 20} required />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="buttons">
        <button>Save section</button>
        <button type="button" className="plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
