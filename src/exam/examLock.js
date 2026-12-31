import { useEffect, useState } from 'react';

const page = document.documentElement; // iPhone has no page.requestFullscreen
const isIphone = /iPhone/i.test(navigator.userAgent);
const isPhone = isIphone || /Android/i.test(navigator.userAgent);

const CALL_LIMIT = 45; // seconds given to cut a phone call
const AWAY_LIMIT = isPhone ? 10 : 1; // seconds given to close a popup or notification

// Phones stop every sound while a call is ringing or going on.
// We play a silent sound in the test, so if it stops there is a phone call.
// The microphone of the keyboard (voice typing) stops the sound too.
const silence = new Audio();
silence.loop = true;
silence.onplaying = () => (soundWorks = true);
let soundWorks = false;
let wakeLock;

// the exam ID page loads the sound, so it is ready when the test starts
export function loadSound() {
  silence.src = '/silence.mp3';
}

// call this from a button click, browsers do not allow full screen without a click
export async function lockScreen() {
  if (window.screen.isExtended) throw new Error('Disconnect the second screen and try again.');
  if (isPhone) silence.play().catch(() => {});

  if (page.requestFullscreen) {
    await page.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
      throw new Error('Full screen did not open. Open this link in Chrome and try again.');
    });
  }
  navigator.keyboard?.lock?.().catch(() => {}); // Chrome and Edge: stops Alt+Tab, Esc and the Windows key
  wakeLock = await navigator.wakeLock?.request('screen').catch(() => {}); // phone screen does not turn off
}

export function unlockScreen() {
  soundWorks = false;
  silence.pause();
  wakeLock?.release();
  navigator.keyboard?.unlock?.();
  if (document.fullscreenElement) document.exitFullscreen();
}

// Tab can go out of the page to the browser buttons and close the test, so we move the focus ourselves
function moveFocus(back) {
  const items = [...document.querySelectorAll('button:enabled, input, textarea')].filter((item) => item.offsetParent);
  const next = items.indexOf(document.activeElement) + (back ? -1 : 1);
  items.at(next % items.length)?.focus();
}

// Calls onLeave(reason) when the candidate leaves the test screen.
// Returns a warning with a countdown for a phone call or a popup.
export function useExamLock(onLeave) {
  const [warning, setWarning] = useState(null);

  useEffect(() => {
    const hidden = () => document.hidden && onLeave('Left the test screen');
    const stop = (e) => e.preventDefault();
    const keys = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || /^(F\d+|Escape|Tab)$/.test(e.key)) e.preventDefault();
      if (e.key === 'Tab') moveFocus(e.shiftKey);
    };
    const blocked = ['copy', 'cut', 'paste', 'contextmenu', 'dragstart'];

    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('keydown', keys);
    blocked.forEach((name) => document.addEventListener(name, stop));

    let call = 0; // seconds
    let away = 0;
    let lastTime = -1;

    const check = setInterval(() => {
      const soundStopped = soundWorks && (silence.paused || silence.currentTime === lastTime);
      lastTime = silence.currentTime;
      call = soundStopped ? call + 1 : 0;
      if (soundStopped) silence.play().catch(() => {}); // plays again only when the call is over

      // no focus: another window, notification panel or an assistant is open on top
      away = !isIphone && !document.hasFocus() ? away + 1 : 0;

      if (page.requestFullscreen && !document.fullscreenElement) onLeave('Closed full screen');
      else if (call > CALL_LIMIT) onLeave('Phone call or microphone');
      else if (away > AWAY_LIMIT) onLeave('Opened another window or app');
      else if (call > 1)
        setWarning({
          title: 'Phone call or microphone',
          text: 'Cut the call or turn off the microphone of your keyboard now, or your test will be submitted.',
          left: CALL_LIMIT - call,
        });
      else if (away)
        setWarning({
          title: 'Go back to your test',
          text: 'Close the other window or notification now, or your test will be submitted.',
          left: AWAY_LIMIT - away,
        });
      else setWarning(null);
    }, 1000);

    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('keydown', keys);
      blocked.forEach((name) => document.removeEventListener(name, stop));
      clearInterval(check);
    };
  }, []);

  return warning;
}
