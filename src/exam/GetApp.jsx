import { isApple } from './calls';

// Shown in the browser of a phone, if the admin allows phones only with the app.
export default function GetApp({ code, title, me, t }) {
  // Android opens the app with this link. Without the app it downloads the app.
  const download = window.location.origin + '/exam-hall.apk';
  const link = `intent://exam/${code}#Intent;scheme=examhall;package=online.vydran.exam;S.browser_fallback_url=${encodeURIComponent(download)};end`;

  return (
    <main className="narrow">
      <h1>{title}</h1>
      {isApple ? (
        <p>{t('This test does not work on an iPhone or iPad. Open this link on a laptop or an Android phone.')}</p>
      ) : (
        <>
          <p>{t('On a phone you write this test in the Exam Hall app.')}</p>
          <section className="box">
            <h2>{t('1. Get the app')}</h2>
            <p>{t('Download and install it. If your phone asks, allow your browser to install apps.')}</p>
            <a className="button" href={download}>
              {t('Download the app')}
            </a>
            <h2>{t('2. Come back to this page')}</h2>
            <a className="button" href={link}>
              {t('Open the test in the app')}
            </a>
            {me?.examId && <p>{t('Log in there with your exam ID {0} and PIN {1}.', me.examId, me.pin)}</p>}
          </section>
        </>
      )}
    </main>
  );
}
