import { useEffect, useRef, useState } from 'react';
import { app, checkCall, isApple, isCalling, isPhone, playSound, stopSound, watchSound } from './calls';

export const AWAY_LIMIT = 10; // seconds to come back and press "Continue test"
export const MAX_RETURNS = 2; // leaving the test once more submits it

const page = document.documentElement; // iPhone has no page.requestFullscreen
const LEFT = 'Left the test screen';
const CALL = app ? 'Phone call' : 'Phone call or microphone';
let focusWorks = false;
let wakeLock;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// call this from a button click, browsers do not allow full screen without a click
export async function lockScreen() {
  if (app) return lockPhone();
  const { screen } = window;
  if (screen.isExtended) throw new Error('Disconnect the second screen and try again.');
  if (isPhone) playSound();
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

  await wait(600); // in a phone call the sound is stopped again at once
  if (isCalling()) throw new Error('Cut the phone call and try again.');
  const size = (window.outerWidth * window.outerHeight) / (screen.width * screen.height);
  if (page.requestFullscreen && size > 0 && size < 0.75) throw new Error('Close the split screen and try again.');
}

// The app locks the phone to the test, then Home, Back and other apps do not work. Android asks the user first.
async function lockPhone() {
  if (isCalling()) throw new Error('Cut the phone call and try again.');
  app.lock();
  for (let i = 0; !app.isLocked(); i++) {
    await wait(500);
    const saidNo = i > 5 && document.hasFocus(); // the question of Android is closed
    if (app.isLocked()) return;
    if (saidNo || i > 60) {
      app.unlock();
      throw new Error(
        'Your phone did not pin the app. Press the button again and allow it. If nothing opens, turn on "App pinning" in the phone settings.',
      );
    }
  }
}

export function unlockScreen() {
  if (app) return app.unlock();
  stopSound();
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
  const now = useRef({ call: null, ignoreCall: false, callOver: 0, away: null, returns: 0 }).current;

  function update() {
    if (now.call) setMessage({ isCall: true, ...now.call });
    else if (now.away) {
      const left = AWAY_LIMIT - Math.floor((Date.now() - now.away.since) / 1000);
      setMessage({ left: Math.min(AWAY_LIMIT, Math.max(0, left)), warning: now.away.counts && now.returns + 1 });
    } else setMessage(null);
    report(now.call ? CALL : now.away?.reason);
  }

  // for the button "Continue test" after leaving
  async function goBack() {
    now.away.since = Date.now() + (app ? 20000 : 0); // opening full screen takes a moment, in the app Android asks first
    await lockScreen();
    if (document.hidden) return; // left again
    if (now.away?.counts) now.returns++;
    now.away = null;
    update();
  }

  // for the button "Continue test" while it rings, only in the app
  function ignoreCall() {
    now.ignoreCall = true;
    now.call = null;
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
      if (tooLate || tooOften) submit(now.away.reason);
    }

    function checkPhone() {
      const call = checkCall();
      now.ignoreCall &&= Boolean(call?.rings);
      if (now.call && !call) {
        now.callOver = Date.now();
        noFocus = 0;
      }
      now.call = now.ignoreCall ? null : call;
      if (now.call && now.away) now.away.since = Date.now(); // the time to come back runs after the call
      if (call?.submit) submit(CALL);
    }

    // every second, because a phone can miss an event
    function check() {
      // no focus: another window, the notification panel or an assistant is open on top
      const isHere = !document.hidden && (!focusWorks || document.hasFocus());
      noFocus = isHere ? 0 : noFocus + 1;
      checkPhone();
      if (!now.call) {
        if (app && !app.isLocked()) leave(LEFT);
        else if (!app && page.requestFullscreen && !document.fullscreenElement) leave('Closed full screen');
        else if (document.hidden || noFocus > 1) leave('Opened another window or app');
        if (now.away) checkAway();
      }
      update();
    }

    function visibility() {
      if (document.hidden) {
        leave(LEFT);
      } else if (now.away) {
        count();
        if (!now.call) checkAway();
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
    if (!app) {
      window.history.pushState(null, ''); // one extra step, so the back button does not close the page
      watchSound(() => {
        checkPhone();
        update();
      });
    }
    const timer = setInterval(check, 1000);

    return () => {
      events.forEach(([target, name, action]) => target.removeEventListener(name, action));
      clearInterval(timer);
    };
  }, []);

  return [message, goBack, ignoreCall];
}
