import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ArrowRight, AlertOctagon, Music2, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { performLogin, getOauthConfig } from '../services/api';
import { StagingBadge } from './modern/ModernShell';
import { festiveThemeAt } from './modern/AmbientLight';
import { createBells, createListener, OPENING, OPENING_PHRASES, REPLY_TIMES } from './landing/carol';
import { createRingField } from './landing/ringField';
import {
  angleToTime, clampTime, countSubject, CYCLE, DAY_END, DAY_START, describeTime, formatClock, formatCountdown,
  OPENING_TIME, periodFill, PERIODS, SUBJECTS, subjectAt, timeToAngle, WEEKDAYS, WEEKS
} from './landing/sampleDay';
import './landing/landing.css';

const AROUND_SCHOOL = [
  { name: 'Notices', detail: 'The daily notices, filtered to your year group.' },
  { name: 'Calendar', detail: 'Term dates, events and which cycle week it is.' },
  { name: 'Clipboard', detail: 'Your sport sessions, with their times and venues.' },
  { name: 'Awards', detail: 'How far along the award scheme you are.' },
  { name: 'Canvas links', detail: 'The Canvas page for each of your classes.' }
];

const AuthErrorDialog = ({ authError, onDismiss }) => {
  const config = getOauthConfig();
  const isNetworkFailure = /failed to fetch|load failed|network|connection|timed out|abort|local network|permission|ERR_LOCAL_NETWORK|ERR_BLOCKED_BY|ERR_FAILED/i.test(authError);
  const isConfigFailure = /invalid_client|unauthorized_client|redirect.?uri|client secret|missing client id/i.test(authError);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
    >
      <div className="absolute inset-0 bg-black/70" onClick={onDismiss} />
      <motion.div
        role="alertdialog"
        aria-labelledby="auth-error-title"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2 }}
        className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-m-line bg-m-card p-6"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <AlertOctagon size={18} className="text-rose-500 dark:text-rose-400 shrink-0" />
            <h3 id="auth-error-title" className="text-base font-semibold text-zinc-900 dark:text-white">Sign-in failed</h3>
          </div>
          <button
            onClick={onDismiss}
            aria-label="Dismiss"
            className="w-8 h-8 grid place-items-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mb-5 rounded-xl border border-m-line bg-m-panel p-3.5 font-mono text-xs text-zinc-700 dark:text-zinc-300 break-all">
          {authError}
        </div>

        {isNetworkFailure ? (
          <div className="mb-5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            <p className="font-medium text-zinc-900 dark:text-zinc-100">Check this site’s network permission</p>
            <p className="mt-1.5">
              If you previously blocked a browser prompt for local network access, open this site’s controls beside the address bar, find its permissions, and change <span className="font-medium text-zinc-900 dark:text-zinc-100">Local network access</span> to Allow. The setting name may vary by browser. Then reload this page and sign in again.
            </p>
          </div>
        ) : isConfigFailure ? (
          <>
            <ol className="mb-5 space-y-2.5 text-sm text-zinc-600 dark:text-zinc-400 list-decimal pl-5 marker:text-zinc-400 dark:marker:text-zinc-600">
              <li>
                <span className="text-zinc-900 dark:text-zinc-100">Redirect URI.</span> The redirect URL in the SBHS developer portal must exactly match{' '}
                <code className="rounded bg-m-panel px-1.5 py-0.5 font-mono text-xs text-zinc-800 dark:text-zinc-100">{config.redirectUri}</code>.
              </li>
              <li>
                <span className="text-zinc-900 dark:text-zinc-100">Client secret.</span> The developer portal client secret must match the one provided in settings.
              </li>
              <li>
                <span className="text-zinc-900 dark:text-zinc-100">Redeploy the client.</span> Vite reads this config at build time, so after changing environment variables in Railway you must trigger a new frontend deployment.
              </li>
            </ol>

            <dl className="rounded-xl border border-m-line bg-m-panel p-3.5 font-mono text-xs space-y-1.5">
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Client ID</dt>
                <dd className="text-zinc-700 dark:text-zinc-300 truncate">{config.clientId}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Redirect URI</dt>
                <dd className="text-zinc-700 dark:text-zinc-300 truncate">{config.redirectUri}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500 dark:text-zinc-400">Client secret</dt>
                <dd className="text-zinc-700 dark:text-zinc-300">
                  Kept on the server (<code className="font-mono text-xs">SBHS_CLIENT_SECRET</code>)
                </dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="mb-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Try signing in again. If it keeps returning here, share this error with the Synchron team.
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onDismiss}
            className="h-9 px-4 rounded-lg text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            Dismiss
          </button>
          <button
            onClick={() => {
              onDismiss();
              performLogin();
            }}
            className="h-9 px-4 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
          >
            Try again
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const LandingPage = ({ authError, clearAuthError }) => {
  const [, setLogoClicks] = useState(0);
  const [useOriginalMark, setUseOriginalMark] = useState(false);
  const [passed, setPassed] = useState(1);
  const [hasDragged, setHasDragged] = useState(false);
  const [subject, setSubject] = useState('P');
  const [online, setOnline] = useState(true);
  const [canReplay, setCanReplay] = useState(false);
  // Play the opening of Jingle Bells on the strings and the page plays the rest: null, then 'on', then 'leaving'.
  const [carol, setCarol] = useState(null);
  const [heard, setHeard] = useState(0);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('landing_muted') === '1'; } catch { return false; } });
  const [festive] = useState(() => festiveThemeAt() === 'christmas');
  // --lp-t runs 0 to 1 as the page arrives. These are only where it starts, so nothing shows early; the engine keeps
  // both up to date from its first frame. Where nothing animates the page is simply there.
  const [arrival] = useState(() => (prefersReducedMotion() ? { style: { '--lp-t': 1 } } : { style: { '--lp-t': 0 }, 'data-arriving': '' }));

  const rootRef = useRef(null);
  const hostRef = useRef(null);
  const fieldRef = useRef(null);
  const dialRef = useRef(null);
  const sliderRef = useRef(null);
  const knobRef = useRef(null);
  const clockRef = useRef(null);
  const countRef = useRef(null);
  const labelRef = useRef(null);
  const detailRef = useRef(null);
  const signalRef = useRef(null);
  const carolRef = useRef(null);
  const music = useRef(null);
  music.current ??= { bells: createBells(), listener: createListener(), timers: [], singing: false };
  // What the particles read every frame. Kept out of React state so a frame never costs a render.
  const day = useRef({ minutes: OPENING_TIME, dragging: false, row: -1, string: -1, struck: [0, 0, 0, 0, 0], online: true, switched: false });

  const handleLogoClick = () => {
    setLogoClicks(prev => {
      if (prev + 1 >= 3) {
        setUseOriginalMark(true);
        return 0;
      }
      return prev + 1;
    });
  };

  const showTime = useCallback(() => {
    const { minutes } = day.current;
    const { label, detail, left } = describeTime(minutes);
    const write = (ref, text) => { if (ref.current && ref.current.textContent !== text) ref.current.textContent = text; };
    const clock = formatClock(minutes);
    write(clockRef, clock);
    write(countRef, formatCountdown(left));
    write(labelRef, label);
    write(detailRef, detail);
    const done = PERIODS.filter(p => minutes >= p.end).length;
    if (day.current.done !== done) {
      day.current.done = done;
      setPassed(done);
    }

    const slider = sliderRef.current;
    if (slider && slider.dataset.clock !== clock) {
      slider.dataset.clock = clock;
      slider.setAttribute('aria-valuenow', String(Math.floor(minutes)));
      slider.setAttribute('aria-valuetext', `${clock}, ${label}. ${detail}.${left > 0 ? ` ${Math.ceil(left)} minutes to the bell.` : ''}`);
    }
    const point = fieldRef.current?.ringPoint(timeToAngle(minutes));
    if (point && knobRef.current) {
      knobRef.current.style.left = `${point.localX / point.width * 100}%`;
      knobRef.current.style.top = `${point.localY / point.width * 100}%`;
    }
  }, []);

  /** Move the sample day. Passing the start or end of a period rings the bell. */
  const moveTo = useCallback((minutes) => {
    const before = describeTime(day.current.minutes).live;
    day.current.minutes = clampTime(minutes);
    if (describeTime(day.current.minutes).live !== before) fieldRef.current?.ring(timeToAngle(day.current.minutes));
    fieldRef.current?.refresh();
    showTime();
  }, [showTime]);

  useLayoutEffect(() => document.documentElement.removeAttribute('data-intro'), []);

  const endCarol = useCallback(() => {
    const { bells, listener, timers } = music.current;
    if (!music.current.singing) return;
    music.current.singing = false;
    timers.splice(0).forEach(clearTimeout);
    listener.forget();
    bells.close();
    fieldRef.current?.fellTree();
    setHeard(0);
    setCarol('leaving');
    timers.push(setTimeout(() => setCarol(null), 1400));
  }, []);

  const playString = useCallback((i) => {
    const { bells, listener, timers } = music.current;
    if (music.current.singing) return;
    bells.pluck(i);
    day.current.struck[i] = performance.now();
    fieldRef.current?.strum(i, 20);
    fieldRef.current?.refresh();
    setHasPlayed(true);
    const count = listener.hear(i, performance.now());
    setHeard(count);
    timers.splice(0).forEach(clearTimeout);
    setCarol(null);
    if (count < OPENING.length) {
      timers.push(setTimeout(() => setHeard(0), 4000));
      return;
    }
    // That was Jingle Bells. The page takes the second half.
    music.current.singing = true;
    bells.reply();
    setCarol('on');
    const field = fieldRef.current;
    timers.push(
      setTimeout(() => field?.growTree(), 200),
      ...REPLY_TIMES.map((at, n) => setTimeout(() => field?.beat(n % 2 ? 0.6 : 1), at * 1000)),
      setTimeout(() => { if (carolRef.current) field?.singWords(carolRef.current); }, 3500),
      setTimeout(() => field?.lightStar(), REPLY_TIMES.at(-1) * 1000)
    );
  }, []);

  useEffect(() => {
    music.current.bells.setMuted(muted);
    try { localStorage.setItem('landing_muted', muted ? '1' : '0'); } catch { /* it's only a preference */ }
  }, [muted]);

  useEffect(() => {
    const { bells, timers } = music.current;
    return () => { timers.splice(0).forEach(clearTimeout); bells.close(); };
  }, []);

  // Keys 1 to 5 play the strings while they're on screen.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') return endCarol();
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !/^[1-5]$/.test(event.key)) return undefined;
      if (authError || Math.abs((day.current.position ?? 0) - 3) > 0.5) return undefined;
      return playString(Number(event.key) - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authError, endCarol, playString]);

  useEffect(() => {
    const root = rootRef.current;
    const reducedMotion = prefersReducedMotion();
    const state = day.current;

    const looks = {
      ring: (i) => {
        const fill = periodFill(state.minutes)[i];
        const live = fill > 0 && fill < 1;
        return { lit: live ? 1 : 0, elapsed: fill, level: live ? 1 : fill >= 1 ? 0.34 : 0.85, gone: PERIODS[i].free ? 0.24 : 0 };
      },
      rows: (i) => (state.row === i ? { ...looks.ring(i), lit: 1, elapsed: 1.02 } : looks.ring(i)),
      beads: () => ({ level: 0.62 }),
      strings: (i) => ({ lit: state.string === i || performance.now() - state.struck[i] < 260 ? 1 : 0, level: 0.8 }),
      signal: (i) => ({ lit: i === 0 ? 1 : 0, elapsed: 1.02, level: 0.95, gone: i > 0 && !state.online ? 1 : 0 }),
      mark: (i) => ({ lit: i === 0 ? 1 : 0, elapsed: 1.02 })
    };
    const scenes = [...root.querySelectorAll('[data-scene]')].map(el => ({
      el,
      shape: el.dataset.scene,
      slots: [...el.querySelectorAll('[data-slot]')],
      look: looks[el.dataset.scene]
    }));

    const field = createRingField({
      host: hostRef.current,
      scenes,
      words: [...root.querySelectorAll('[data-words]')],
      reducedMotion,
      onStrum: playString,
      onFrame: ({ dt, position, intro, carol: sung }) => {
        state.position = position;
        if (state.sung !== sung) {
          state.sung = sung;
          root.style.setProperty('--lp-c', sung.toFixed(4));
        }
        // Scrolling on takes the tree down.
        if (Math.abs(position - 3) > 0.35) endCarol();
        if (state.intro !== intro) {
          state.intro = intro;
          root.style.setProperty('--lp-t', intro.toFixed(4));
          root.toggleAttribute('data-arriving', intro < 1);
        }
        root.toggleAttribute('data-scrolled', window.scrollY > 8);
        root.toggleAttribute('data-deep', position > 0.35 && position < scenes.length - 1.4);
        root.toggleAttribute('data-paper', position > scenes.length - 1.42);
        if (reducedMotion || intro < 1) return showTime();
        if (state.dragging) return showTime();
        return moveTo(state.minutes + dt / 60);
      }
    });
    fieldRef.current = field;
    setCanReplay(field.animated);
    showTime();

    const ticking = reducedMotion ? setInterval(() => { if (!state.dragging) moveTo(state.minutes + 1 / 60); }, 1000) : 0;
    return () => {
      clearInterval(ticking);
      field.destroy();
      fieldRef.current = null;
    };
  }, [endCarol, moveTo, playString, showTime]);

  useEffect(() => {
    fieldRef.current?.setBeads((dayIndex, period) => subjectAt(dayIndex, period) === subject);
  }, [subject]);

  useEffect(() => {
    day.current.online = online;
    fieldRef.current?.refresh();
  }, [online]);

  // The first time the Wi-Fi scene is on screen it drops out by itself. After that it's the visitor's switch.
  useEffect(() => {
    let timer;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (!entry.isIntersecting || day.current.switched) return;
      timer = setTimeout(() => {
        if (day.current.switched) return;
        day.current.switched = true;
        setOnline(false);
      }, 1500);
    }, { threshold: 0.8 });
    observer.observe(signalRef.current);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, []);

  const pointerAngle = (event) => {
    const box = dialRef.current.getBoundingClientRect();
    const degrees = Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) * 180 / Math.PI;
    return (degrees + 360) % 360;
  };
  const startDrag = (event) => {
    if (event.button) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(day.current, { dragging: true, angle: pointerAngle(event) });
    setHasDragged(true);
    moveTo(angleToTime(day.current.angle));
  };
  const drag = (event) => {
    if (!day.current.dragging) return;
    // Follow the turn rather than the angle, so going past midnight stops at the end of the day instead of jumping.
    const turn = (pointerAngle(event) - day.current.angle + 540) % 360 - 180;
    day.current.angle += turn;
    moveTo(angleToTime(day.current.angle));
  };
  const endDrag = () => { day.current.dragging = false; };
  const nudge = (event) => {
    const { minutes } = day.current;
    const bells = PERIODS.flatMap(p => [p.start, p.end]);
    const next = {
      ArrowRight: minutes + 5, ArrowUp: minutes + 5, ArrowLeft: minutes - 5, ArrowDown: minutes - 5,
      PageUp: bells.find(b => b > minutes + 0.01) ?? DAY_END,
      PageDown: bells.findLast(b => b < minutes - 0.5) ?? DAY_START,
      Home: DAY_START, End: DAY_END
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setHasDragged(true);
    moveTo(next);
  };

  const pickFromGrid = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const dayIndex = Math.floor((event.clientX - box.left) / box.width * CYCLE.length);
    const period = Math.floor((event.clientY - box.top) / box.height * 5);
    const found = subjectAt(dayIndex, period);
    if (found) setSubject(found);
  };

  const replayIntro = () => {
    if (!fieldRef.current?.replay()) return;
    window.scrollTo(0, 0);
  };

  const hoverRow = (key, i) => ({
    onPointerEnter: () => { day.current[key] = i; fieldRef.current?.strum(i, key === 'string' ? 12 : 4); fieldRef.current?.refresh(); },
    onPointerLeave: () => { day.current[key] = -1; fieldRef.current?.refresh(); }
  });
  // A mouse plays on the way down. A finger waits for a proper tap, so scrolling past doesn't set the strings off.
  const stringProps = (i) => {
    const { onPointerEnter, onPointerLeave } = hoverRow('string', i);
    return {
      onPointerEnter,
      onPointerLeave,
      onPointerDown: (event) => { day.current.touch = event.pointerType !== 'mouse'; if (!day.current.touch && event.button === 0) playString(i); },
      onClick: () => { if (day.current.touch) playString(i); }
    };
  };
  const chargeProps = {
    onPointerEnter: () => fieldRef.current?.setCharge(true),
    onPointerLeave: () => fieldRef.current?.setCharge(false),
    onFocus: () => fieldRef.current?.setCharge(true),
    onBlur: () => fieldRef.current?.setCharge(false)
  };

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} className="lp" {...arrival} data-carol={carol ?? undefined}>
        <div ref={hostRef} className="lp-field" aria-hidden="true" />

        <AnimatePresence>
          {authError && <AuthErrorDialog authError={authError} onDismiss={clearAuthError} />}
        </AnimatePresence>

        <header className="lp-header">
          <div className="lp-wrap flex h-16 items-center justify-between gap-4">
            <button onClick={handleLogoClick} className="flex min-h-[44px] min-w-0 items-center gap-2.5" aria-label="Synchron">
              {useOriginalMark ? (
                <span className="grid shrink-0 grid-cols-2 gap-0.5 rounded-lg bg-white p-1.5">
                  {[0, 1, 2, 3].map(i => <span key={i} className="h-1.5 w-1.5 rounded-[2px] bg-zinc-900" />)}
                </span>
              ) : (
                <img src="/synchron-ring-warm-vector.svg" alt="" className="h-7 w-7 shrink-0 rounded-lg" />
              )}
              <span className="whitespace-nowrap text-[17px] font-semibold tracking-tight">Synchron</span>
              <StagingBadge />
            </button>
            <div className="lp-header__action">
              {canReplay && (
                <button onClick={replayIntro} className="lp-in lp-replay min-h-[44px] text-[13px]" style={{ '--at': 0.78 }}>
                  <RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />
                  Replay intro
                </button>
              )}
              <button onClick={performLogin} className="lp-header__signin min-h-[44px] text-[15px] font-medium">Sign in</button>
            </div>
          </div>
        </header>

        <main {...(carol === 'on' ? { inert: '' } : null)}>
          <section data-scene="ring" className="lp-wrap grid min-h-[100dvh] content-center items-center gap-x-12 gap-y-7 pb-8 pt-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-16">
            <div className="order-2 lg:order-1">
              <h1 data-words className="lp-type lp-h1">Your school day, in sync.</h1>
              <p className="lp-in lp-lead mt-5 lg:mt-7" style={{ '--at': 0.4 }}>
                Timetable, notices, calendar, Clipboard and awards in one place, for Sydney Boys High.
              </p>
              <div className="lp-in mt-7 lg:mt-9" style={{ '--at': 0.46 }}>
                <button onClick={performLogin} className="lp-button rounded-full" {...chargeProps}>
                  Sign in with SBHS
                  <ArrowRight size={18} />
                </button>
              </div>
              <p style={{ '--at': 0.54 }} className="lp-in lp-soft mt-4 max-w-[34rem] text-[13px] leading-relaxed">
                If your browser asks for local network access, allow it so Synchron can sync.
              </p>
            </div>

            <div ref={dialRef} data-slot className="lp-dial order-1 justify-self-center lg:order-2 lg:justify-self-end">
              <svg className="lp-dial__track" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="43.7" onPointerDown={startDrag} onPointerMove={drag} onPointerUp={endDrag} onPointerCancel={endDrag} />
              </svg>
              <div
                ref={sliderRef}
                role="slider"
                tabIndex={0}
                aria-label="Time of the sample school day"
                aria-valuemin={DAY_START}
                aria-valuemax={DAY_END}
                aria-valuenow={Math.floor(OPENING_TIME)}
                onKeyDown={nudge}
                className="lp-dial__slider"
              />
              <span ref={knobRef} className="lp-in lp-dial__knob" style={{ '--at': 0.8 }} />
              <div className="lp-dial__face" aria-hidden="true">
                <div className="lp-in text-[15px] font-medium lg:text-[17px]">
                  <span ref={labelRef}>Period 2</span>
                  <span className="lp-soft tabular-nums"> at <span ref={clockRef}>10:41</span></span>
                </div>
                <div className="lp-dial__count my-2 lg:my-3"><span ref={countRef} data-words className="lp-type">23:48</span></div>
                <div ref={detailRef} className="lp-in text-[15px] lg:text-[17px]">Physics, room 501</div>
                <div className="lp-in lp-dial__hint lp-soft mt-2 text-[13px] lg:mt-3">{hasDragged ? 'Sample day' : 'Sample day. Drag the ring.'}</div>
              </div>
            </div>
          </section>

          <section data-scene="rows" className="lp-wrap flex min-h-[100dvh] flex-col justify-center gap-10 pb-12 pt-24 lg:gap-14">
            <div className="grid items-end gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
              <h2 className="lp-h2">Unroll it and you’ve got your timetable.</h2>
              <p className="lp-lead">
                Every period with its time, room and teacher. Room changes and substitutes are marked, and the class you’re in counts down to the bell.
              </p>
            </div>
            <ol className="grid gap-7 lg:gap-8">
              {PERIODS.map((period, i) => (
                <li key={period.start} className="lp-row" data-past={i < passed ? '' : undefined} {...hoverRow('row', i)}>
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-[15px] lg:text-[17px]">
                    <span className="lp-soft w-[3.2rem] tabular-nums">{formatClock(period.start)}</span>
                    <h3 className="text-xl font-medium lg:text-2xl">{period.name}</h3>
                    {!period.free && (
                      <span className="lp-soft ml-auto text-right">
                        {period.note && <span className="lp-blue mr-3">{period.note}</span>}
                        Room {period.room}<span className="hidden sm:inline">, {period.teacher}</span>
                      </span>
                    )}
                  </div>
                  <div data-slot className="lp-row__bar" />
                </li>
              ))}
            </ol>
          </section>

          <section data-scene="beads" className="lp-wrap flex min-h-[100dvh] flex-col justify-center gap-8 pb-12 pt-24 lg:gap-10">
            <div className="grid items-end gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
              <h2 className="lp-h2">Zoom out for the whole cycle.</h2>
              <p className="lp-lead">All fifteen days across weeks A, B and C. Pick a class and every time it comes up lights up.</p>
            </div>
            <div className="lp-cycle">
              <div className="lp-soft lp-cycle__periods text-[13px] tabular-nums" aria-hidden="true">
                {PERIODS.map((_, i) => <span key={i}>{i + 1}</span>)}
              </div>
              <div data-slot className="lp-cycle__grid" aria-hidden="true" onPointerMove={pickFromGrid} onPointerDown={pickFromGrid} />
              <div className="lp-soft lp-cycle__days text-[13px]" aria-hidden="true">
                {WEEKS.map(week => WEEKDAYS.map(weekday => (
                  <span key={week + weekday}>
                    <span className="hidden md:inline">{weekday} {week}</span>
                    <span className="md:hidden">{weekday[0]}</span>
                  </span>
                )))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-0 lg:gap-x-8" role="group" aria-label="Classes in the sample cycle">
              {SUBJECTS.map(({ id, name }) => (
                <button key={id} className="lp-subject" aria-pressed={subject === id} onClick={() => setSubject(id)}>{name}</button>
              ))}
              <p className="lp-soft ml-auto text-[15px] tabular-nums lg:text-[17px]" aria-live="polite">{countSubject(subject)} periods a cycle</p>
            </div>
          </section>

          <section data-scene="strings" className="lp-wrap flex min-h-[100dvh] flex-col justify-center gap-6 pb-12 pt-24 lg:gap-8">
            <h2 className="lp-h2 max-w-[14ch]">And everything around it.</h2>
            <ul>
              {AROUND_SCHOOL.map((item, i) => (
                <li key={item.name} className="lp-string" {...stringProps(i)}>
                  <h3>{item.name}</h3>
                  <p className="lp-lead">{item.detail}</p>
                  <span data-slot className="lp-string__slot" />
                </li>
              ))}
            </ul>
            <div className="lp-tune lp-soft">
              {festive && (
                <p className="lp-tune__notes">
                  <Music2 size={14} strokeWidth={1.8} aria-hidden="true" />
                  <span className="sr-only">A tune for keys 1 to 5: </span>
                  {OPENING_PHRASES.map(([from, to]) => (
                    <span key={from} className="lp-tune__phrase">
                      {OPENING.slice(from, to).map((string, n) => <span key={n} data-heard={from + n < heard ? '' : undefined}>{string + 1} </span>)}
                    </span>
                  ))}
                </p>
              )}
              {hasPlayed && (
                <button className="lp-tune__sound" aria-pressed={!muted} onClick={() => setMuted(value => !value)}>
                  {muted ? <VolumeX size={14} strokeWidth={1.8} aria-hidden="true" /> : <Volume2 size={14} strokeWidth={1.8} aria-hidden="true" />}
                  {muted ? 'Sound off' : 'Sound on'}
                </button>
              )}
            </div>
          </section>

          <section ref={signalRef} data-scene="signal" className="lp-wrap grid min-h-[100dvh] content-center items-center gap-x-12 gap-y-12 py-24 lg:grid-cols-2">
            <div className="order-2 lg:order-1">
              <h2 className="lp-h2">Still here when the Wi‑Fi isn’t.</h2>
              <p className="lp-lead mt-5 lg:mt-7">
                Your timetable is saved on your device whenever it syncs, so it opens without a signal. Install Synchron and it sits with your other apps.
              </p>
              <button
                role="switch"
                aria-checked={online}
                onClick={() => { day.current.switched = true; setOnline(value => !value); }}
                className="lp-switch mt-7 lg:mt-9"
              >
                <span className="lp-switch__track" />
                <span>Wi‑Fi<span className="lp-soft font-normal">{online ? ' is on. Synced.' : ' is off. Showing your saved timetable.'}</span></span>
              </button>
            </div>
            <div data-slot className="lp-signal order-1 justify-self-center lg:order-2 lg:justify-self-end" />
          </section>

          <section data-scene="mark" className="grid min-h-[100dvh] place-items-center px-5 pb-6 pt-20">
            <div data-slot className="lp-mark">
              <div className="lp-mark__face">
                <h2>Ready before the bell.</h2>
                <button onClick={performLogin} className="lp-button rounded-full" {...chargeProps}>
                  Sign in with SBHS
                </button>
              </div>
            </div>
          </section>
        </main>

        {carol && (
          <div className="lp-carol">
            <p ref={carolRef} role="status" className="lp-type lp-carol__words">Merry Christmas</p>
            <button onClick={endCarol} className="lp-soft lp-carol__back">Take the tree down</button>
          </div>
        )}

        <footer className="lp-wrap lp-soft flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pb-5 text-[14px]">
          <span>© Synchron {new Date().getFullYear()}</span>
          <nav className="flex items-center gap-6" aria-label="Footer">
            <a href="/privacy" className="inline-flex min-h-[44px] items-center">Privacy</a>
            <a href="https://student.sbhs.net.au" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center">SBHS portal</a>
          </nav>
        </footer>
      </div>
    </MotionConfig>
  );
};

export default LandingPage;
