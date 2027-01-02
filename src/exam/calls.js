// Tells the exam when someone calls the candidate.

export const CALL_LIMIT = 5; // seconds to cut a phone call

export const app = window.ExamApp; // only in the Android app, see android/src/MainActivity.java
const { userAgent, maxTouchPoints } = navigator;
export const isPhone = maxTouchPoints > 0 && !/Windows/.test(userAgent); // phone or tablet, also with "Desktop site" on
export const isApple = isPhone && /Mac/.test(userAgent); // iPhone and iPad

const secondsSince = (time) => (Date.now() - time) / 1000;
const secondsLeft = (time) => Math.max(0, CALL_LIMIT - Math.floor(secondsSince(time)));

// Gives null if there is no call, or the message to show: { text, rings } or { text, left: seconds, submit }.
export const checkCall = () => (app ? checkApp() : checkWebsite());

// ---------- in the app ----------

// The app asks Android, so it knows every call, also from WhatsApp.
let attendedAt = 0;

function checkApp() {
  const mode = app.callMode(); // 0: no call, 1: it rings, 4: the phone itself asks who is calling, others: attended
  const attended = mode > 1 && mode !== 4;
  attendedAt = attended ? attendedAt || Date.now() : 0;
  if (!mode) return null;
  if (!attended)
    return { text: 'Cut the call or let it ring. If you attend it, your test is submitted and closed.', rings: true };
  const left = secondsLeft(attendedAt);
  return { text: 'You attended a call. Cut it now, or your test is submitted and closed.', left, submit: left === 0 };
}

// ---------- on the website ----------

// A website cannot ask the phone. But a phone stops every sound of a page when someone calls,
// so we play a silent sound in the test. The microphone of the keyboard (voice typing) stops it too.
//
// When the sound stops we ask the phone to play it again:
// - Most phones say no until the call is over. Still no after the 5 seconds: the call is attended.
// - Other phones say yes also during a call, but stop the sound a second time when the call is attended.
const silence = new Audio();
silence.loop = true;
silence.onplaying = () => (soundWorks = true);
let soundWorks = false;
let rangAt = 0; // the phone began to ring
let stoppedAt = 0; // our message came, 0: no call now
let askedAt = 0; // we asked for the sound
let refused = 0; // how often the phone said no
let stoppedAgain = false;

// the exam ID page loads the sound, so it is ready when the test starts
export function loadSound() {
  silence.src = '/silence.mp3';
  // only the phone may stop or play the sound, not the buttons in the notification or on earphones
  navigator.mediaSession?.setActionHandler('pause', () => {});
  navigator.mediaSession?.setActionHandler('play', () => {});
}

export function playSound() {
  askedAt = Date.now();
  silence.play().catch(() => {});
}

export function stopSound() {
  soundWorks = false;
  stoppedAt = 0;
  silence.onpause = null;
  silence.pause();
}

// used before the test starts
export const isCalling = () => (app ? app.callMode() > 0 : soundWorks && silence.paused);

// false: this phone gives no sign when someone calls
export const canNoticeCalls = () => Boolean(app) || !isPhone || soundWorks;

// runs show() at once when the phone stops our sound
export function watchSound(show) {
  stoppedAt = 0;
  rangAt = 0;
  silence.onpause = () => {
    soundStopped();
    show();
  };
  if (soundWorks && silence.paused) silence.onpause();
}

function soundStopped() {
  if (!stoppedAt) {
    // a new call, or the call that rings since a few seconds is attended now
    stoppedAgain = !isApple && refused < 2 && secondsSince(rangAt) < 10;
    if (!stoppedAgain) rangAt = Date.now();
    stoppedAt = Date.now();
    refused = 0;
  } else {
    const saidNo = secondsSince(askedAt) < 0.8;
    if (saidNo) refused++;
    stoppedAgain = !saidNo && !isApple;
  }
  if (!isApple && refused < 2) setTimeout(() => stoppedAt && silence.paused && playSound(), 300);
}

function checkWebsite() {
  if (!stoppedAt) return null;
  const left = secondsLeft(stoppedAt);
  let submit = false;

  if (silence.paused) {
    submit = secondsSince(stoppedAt) > CALL_LIMIT + 2;
    const canAsk = isApple ? left === 0 : secondsSince(stoppedAt) > 0.9; // ask an iPhone only after the 5 seconds
    if (canAsk && secondsSince(askedAt) > 0.9) playSound();
  } else if (secondsSince(askedAt) > 0.9) {
    // the phone plays our sound
    if (stoppedAgain) submit = true;
    else if (refused > 1 || isApple || left === 0) {
      stoppedAt = 0; // the call is over
      return null;
    }
  }
  return {
    text: 'Cut the call now. If you attend it or let it ring, your test is submitted and closed.',
    left,
    submit,
  };
}
