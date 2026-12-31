import { useState } from 'react';

const focus = (box) => box?.focus(); // the cursor is in the name box when the form opens

// used for a new test and to edit a test
export default function TestForm({ test, onSave, onCancel }) {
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
      <label>
        Test name <input name="title" maxLength="120" defaultValue={test?.title} required ref={focus} />
      </label>
      <label>
        Details to collect from candidates
        <input
          name="fields"
          maxLength="500"
          defaultValue={test?.fields || 'Full name, Email, Phone, College'}
          required
        />
        <small>
          Separate with commas. Keep the name first, candidates need it to log in after the test. All of them are
          compulsory.
        </small>
      </label>
      <div className="columns">
        {!test && (
          <label>
            Time limit (minutes) <input name="minutes" type="number" min="1" max="600" defaultValue={60} required />
          </label>
        )}
        <label>
          First exam ID <input name="first_id" type="number" min="1" defaultValue={test?.first_id || 7001} required />
        </label>
        <label>
          Seats <input name="seats" type="number" min="1" defaultValue={test?.seats || 70} required />
        </label>
      </div>
      <label className="check">
        <input name="shuffle_options" type="checkbox" defaultChecked={test ? test.shuffle_options : true} />
        Shuffle the options also
      </label>
      <small>Questions are always shuffled. Turn this off if you use options like "All of the above".</small>
      {error && <p className="error">{error}</p>}
      <div className="buttons">
        <button>Save test</button>
        <button type="button" className="plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
