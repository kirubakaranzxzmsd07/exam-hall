import { useEffect, useRef, useState } from 'react';

export const CALL_LIMIT = 5; // seconds to cut a phone call
export const AWAY_LIMIT = 10; // seconds to come back and press "Continue test"
export const MAX_RETURNS = 2; // leaving the test once more submits it

const page = document.documentElement; // iPhone has no page.requestFullscreen
const { userAgent, maxTouchPoints } = navigator;
const isPhone = maxTouchPoints > 0 && !/Windows/.test(userAgent); // phone or tablet, also with "Desktop site" on
const isApple = isPhone && /Mac/.test(userAgent); // iPhone and iPad

const LEFT = 'Left the test screen';

// A phone stops every sound of a page when someone calls.
// We play a silent sound in the test, so if it stops there is a phone call.
// The microphone of the keyboard (voice typing) stops the sound too.
const silence = new Audio();
silence.loop = true;
silence.onplaying = () => (soundWorks = true);
let soundWorks = false;
let focusWorks = false;
let wakeLock;

// the exam ID page loads the sound, so it is ready when the test starts
export function loadSound() {
  silence.src = '/silence.mp3';
  // without this, the pause button in the notification or unplugged earphones would look like a call
  navigator.mediaSession?.setActionHandler('pause', () => {});
}

// false: this phone gives no sign when someone calls
export const canNoticeCalls = () => !isPhone || soundWorks;

// call this from a button click, browsers do not allow full screen without a click
export async function lockScreen() {
  const { screen } = window;
  if (screen.isExtended) throw new Error('Disconnect the second screen and try again.');
  if (isPhone) silence.play().catch(() => {});
  focusWorks ||= document.hasFocus() && !isApple; // after a click it must be true, some browsers give a wrong answer

  if (page.requestFullscreen) {
    await page.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
      throw new Error('Full screen did not open. Open this link in Chrome and try again.');
    });
  }
  navigator.keyboard?.lock?.().catch(() => {}); // Chrome and Edge: stops Alt+Tab, Esc and the Windows key
  wakeLock?.release();
  wakeLock = await navigator.wakeLock?.request('screen').catch(() => {}); // phone screen does not turn off
  if (!isPhone) return;

  await new Promise((done) => setTimeout(done, 600)); // in a phone call the sound is stopped again at once
  if (soundWorks && silence.paused) throw new Error('Cut the phone call and try again.');
  const size = (window.outerWidth * window.outerHeight) / (screen.width * screen.height);
  if (page.requestFullscreen && size > 0 && size < 0.75) throw new Error('Close the split screen and try again.');
}

export function unlockScreen() {
  soundWorks = false;
  silence.onpause = null;
  silence.pause();
  wakeLock?.release();
  navigator.keyboard?.unlock?.();
  if (document.fullscreenElement) document.exitFullscreen();
}

// Tab can go out of the page to the browser buttons, so we move the focus ourselves
function moveFocus(back) {
  const box = document.querySelector('.popup') || document;
  const items = [...box.querySelectorAll('button:enabled, input, textarea')].filter((item) => item.offsetParent);
  const next = items.indexOf(document.activeElement) + (back ? -1 : 1);
  items.at(next % items.length)?.focus();
}

// Watches the test screen and returns the message to show: a phone call, or a question after leaving the test.
// submit(reason) ends the test. report(reason) tells the server why the test is stopped now, report() that it goes on.
export function useExamLock(submit, report) {
  const [message, setMessage] = useState(null);
  const now = useRef({ call: 0, callOpened: false, callOver: 0, away: null, returns: 0 }).current;
  const reason = () => (now.call ? 'Phone call or microphone' : now.away?.reason);

  function update() {
    if (now.call) setMessage({ isCall: true, left: Math.max(0, CALL_LIMIT + 1 - now.call) });
    else if (now.away) {
      const seconds = Math.floor((Date.now() - now.away.since) / 1000);
      setMessage({ left: Math.max(0, AWAY_LIMIT - seconds), warning: now.away.counts && now.returns + 1 });
    } else setMessage(null);
    report(reason());
  }

  // for the button "Continue test"
  async function goBack() {
    now.away.since = Date.now(); // opening full screen takes a moment
    await lockScreen();
    if (document.hidden) return; // left again
    if (now.away?.counts) now.returns++;
    now.away = null;
    update();
  }

  useEffect(() => {
    let noFocus = 0; // seconds

    function leave(why) {
      now.away ||= { reason: why, since: Date.now() };
      if (document.hidden) now.away.reason = LEFT;
      if (noFocus > 1) count(); // closing only full screen does not count
      update();
    }

    // Leaving because of a call does not count. Some phones also open a page after the call.
    function count() {
      if (!now.call && now.away.since > now.callOver + 5000) now.away.counts = true;
    }

    function checkAway() {
      const tooLate = Date.now() - now.away.since > AWAY_LIMIT * 1000;
      const tooOften = now.away.counts && now.returns === MAX_RETURNS;
      if (tooLate || tooOften) submit(reason());
    }

    // the phone stopped our sound
    function callCame() {
      if (now.call > CALL_LIMIT) return; // the same call is still going on
      now.call = 1;
      if (now.away) now.away.since = Date.now();
      update();
    }

    function checkCall() {
      const extra = ++now.call - CALL_LIMIT; // 1, 2, 3 after the 5 seconds
      if (silence.paused) {
        // We ask for the sound again. The phone refuses it while a call is ringing or going on.
        // An internet call (WhatsApp) does not refuse it, but there the call screen opens in front of the test.
        if (extra === 3) submit(reason());
        else if (extra > 0 && !now.callOpened) silence.play().catch(() => {});
      } else if (extra !== 2 && !document.hidden) {
        // the phone plays our sound again: the call is over
        now.call = 0;
        now.callOpened = false;
        now.callOver = Date.now();
        noFocus = 0;
        if (now.away) now.away.since = Date.now();
      }
    }

    // every second, because a phone can miss an event
    function check() {
      // no focus: another window, the notification panel or an assistant is open on top
      noFocus = !focusWorks || document.hasFocus() ? 0 : noFocus + 1;
      if (now.call) checkCall();
      else if (page.requestFullscreen && !document.fullscreenElement) leave('Closed full screen');
      else if (document.hidden || noFocus > 1) leave('Opened another window or app');
      if (now.away) checkAway();
      update();
    }

    function visibility() {
      if (document.hidden) {
        if (now.call) now.callOpened = true;
        leave(LEFT);
      } else if (now.away) {
        count();
        checkAway();
        update();
      }
    }

    function back() {
      window.history.pushState(null, '');
      leave(LEFT);
    }

    function keys(e) {
      if (e.ctrlKey || e.altKey || e.metaKey || /^(F\d+|Escape|Tab)$/.test(e.key)) e.preventDefault();
      if (e.key === 'Tab') moveFocus(e.shiftKey);
    }

    function askBeforeClose(e) {
      e.preventDefault();
      e.returnValue = true; // older browsers
    }

    const stop = (e) => e.preventDefault();
    const fullscreen = () => !document.fullscreenElement && leave('Closed full screen');
    const closed = () => submit('Closed or refreshed the page');
    const events = [
      [document, 'visibilitychange', visibility],
      [document, 'fullscreenchange', fullscreen],
      [window, 'popstate', back],
      [window, 'beforeunload', askBeforeClose],
      [window, 'pagehide', closed],
      [window, 'keydown', keys],
      ...['copy', 'cut', 'paste', 'contextmenu', 'dragstart'].map((name) => [document, name, stop]),
    ];
    events.forEach(([target, name, action]) => target.addEventListener(name, action));
    window.history.pushState(null, ''); // one extra step, so the back button does not close the page
    silence.onpause = callCame;
    if (soundWorks && silence.paused) callCame();
    const timer = setInterval(check, 1000);

    return () => {
      events.forEach(([target, name, action]) => target.removeEventListener(name, action));
      clearInterval(timer);
    };
  }, []);

  return [message, goBack];
}
