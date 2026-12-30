import { useRef, useState } from 'react';

// makes the picture small, so it opens fast on mobile internet
async function shrinkPicture(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 900 / image.width, 2000 / image.height);
  const canvas = document.createElement('canvas');
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff'; // for pictures with no background
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

const startOptions = (type) => (type === 'truefalse' ? ['True', 'False'] : ['', '', '', '']);

export default function QuestionForm({ question, onSave, onCancel }) {
  const [type, setType] = useState(question?.type || 'single');
  const [text, setText] = useState(question?.question || '');
  const [options, setOptions] = useState(question?.options.length ? question.options : startOptions());
  const [correct, setCorrect] = useState(question ? question.options.map((o) => question.answer.includes(o)) : []); // [false, true, ...]
  const [typed, setTyped] = useState(question?.type === 'text' ? question.answer[0] : '');
  const [marks, setMarks] = useState(question?.marks ?? 1);
  const [minus, setMinus] = useState(question?.minus_marks ?? 0);
  const [picture, setPicture] = useState(); // undefined: not changed, null: removed
  const [error, setError] = useState('');
  const box = useRef();
  const preview = picture === undefined && question?.picture ? `/api/admin/pictures/${question.picture}` : picture;

  function changeType(value) {
    if (value === 'truefalse' || type === 'truefalse') setOptions(startOptions(value));
    setCorrect([]);
    setType(value);
  }

  const changeOption = (i, value) => setOptions(options.map((o, n) => (n === i ? value : o)));

  function markCorrect(i) {
    if (type === 'multiple') setCorrect(options.map((_, n) => (n === i ? !correct[n] : Boolean(correct[n]))));
    else setCorrect(options.map((_, n) => n === i));
  }

  function removeOption(i) {
    setOptions(options.filter((_, n) => n !== i));
    setCorrect(correct.filter((_, n) => n !== i));
  }

  async function choosePicture(e) {
    const file = e.target.files[0];
    e.target.value = '';
    try {
      setPicture(await shrinkPicture(file));
      setError('');
    } catch {
      setError('This picture did not open. Use a JPG or PNG file');
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    const filled = options.map((o, i) => ({ text: o.trim(), correct: correct[i] })).filter((o) => o.text);
    try {
      await onSave({
        type: type === 'truefalse' ? 'single' : type,
        question: text,
        options: filled.map((o) => o.text),
        answer: type === 'text' ? [typed.trim()] : filled.filter((o) => o.correct).map((o) => o.text),
        marks,
        minus_marks: minus,
        picture,
      });
      // ready for the next question, marks and type stay the same
      setText('');
      setOptions(startOptions(type));
      setCorrect([]);
      setTyped('');
      setPicture(undefined);
      box.current?.focus();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="box" onSubmit={submit}>
      <h2>{question ? 'Edit question' : 'Add a question'}</h2>
      <label>
        Answer type
        <select value={type} onChange={(e) => changeType(e.target.value)}>
          <option value="single">Choose one answer</option>
          <option value="multiple">Choose many answers</option>
          <option value="truefalse">True or false</option>
          <option value="text">Type the answer (checked by the system)</option>
          <option value="written">Write the answer (you check it and give the marks)</option>
        </select>
      </label>
      <label>
        Question <textarea ref={box} rows="3" value={text} onChange={(e) => setText(e.target.value)} required />
      </label>

      <div className="buttons">
        <label className="upload">
          {preview ? 'Change picture' : 'Add picture'}
          <input type="file" accept="image/*" onChange={choosePicture} />
        </label>
        {preview && (
          <button type="button" className="link danger" onClick={() => setPicture(null)}>
            Remove picture
          </button>
        )}
      </div>
      {preview && <img className="picture" src={preview} alt="Picture for this question" />}

      {type === 'text' && (
        <label>
          Correct answer
          <input value={typed} onChange={(e) => setTyped(e.target.value)} />
          <small>Capital letters, spaces and commas do not matter.</small>
        </label>
      )}
      {!['text', 'written'].includes(type) && (
        <fieldset>
          <legend>Options (press the letter of {type === 'multiple' ? 'every correct one' : 'the correct one'})</legend>
          {options.map((option, i) => (
            <div key={i} className="option-edit">
              <label className="option">
                <input
                  type={type === 'multiple' ? 'checkbox' : 'radio'}
                  name="correct"
                  aria-label={`Option ${i + 1} is correct`}
                  checked={Boolean(correct[i])}
                  onChange={() => markCorrect(i)}
                />
                <span className="bubble">{'ABCDEF'[i]}</span>
              </label>
              <input value={option} aria-label={`Option ${i + 1}`} onChange={(e) => changeOption(i, e.target.value)} />
              {options.length > 2 && (
                <button
                  type="button"
                  className="link"
                  aria-label={`Remove option ${i + 1}`}
                  onClick={() => removeOption(i)}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {options.length < 6 && (
            <button type="button" className="link" onClick={() => setOptions([...options, ''])}>
              Add option
            </button>
          )}
        </fieldset>
      )}

      <div className="columns">
        <label>
          {type === 'written' ? 'Highest marks' : 'Marks'}{' '}
          <input
            type="number"
            min="0.25"
            step="0.25"
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            required
          />
        </label>
        {type !== 'written' && (
          <label>
            Cut for a wrong answer{' '}
            <input type="number" min="0" step="0.01" value={minus} onChange={(e) => setMinus(e.target.value)} required />
          </label>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="buttons">
        <button>Save question</button>
        <button type="button" className="plain" onClick={onCancel}>
          {question ? 'Cancel' : 'Close'}
        </button>
      </div>
    </form>
  );
}
