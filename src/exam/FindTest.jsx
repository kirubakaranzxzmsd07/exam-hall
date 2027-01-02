import Brand from '../Brand';
import { translate } from './language';

// Start page of the app, if it was not opened from an exam link.
export default function FindTest() {
  const t = translate(document.cookie.includes('language=ta') ? 'ta' : 'en');

  function open(e) {
    e.preventDefault();
    const code = e.target.link.value.trim().split('/').pop(); // the whole link works too
    window.location.href = '/exam/' + code;
  }

  return (
    <>
      <header className="bar">
        <Brand />
      </header>
      <main className="narrow">
        <form className="box" onSubmit={open}>
          <label>
            {t('Exam link')} <input name="link" defaultValue={localStorage.exam} required />
          </label>
          <small>
            {t('Open the exam link in your browser and press "Open the test in the app". Or paste the link here.')}
          </small>
          <button>{t('Open the test')}</button>
        </form>
      </main>
    </>
  );
}
