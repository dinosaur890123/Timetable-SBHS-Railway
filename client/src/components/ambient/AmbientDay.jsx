import React, { useEffect, useRef } from 'react';
import { hslToRgb } from '../../utils/accentColor';
import { peekDayTimetable } from '../../services/api';
import { FAIRY_LIGHTS, festiveThemeAt, fiveStretches, lightAt, lookOf, readDay } from './day';
import './ambient.css';

const SYDNEY = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const sydneyNow = () => {
    const at = Object.fromEntries(SYDNEY.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return { key: `${at.year}-${at.month}-${at.day}`, minutes: Number(at.hour) * 60 + Number(at.minute) + Number(at.second) / 60 };
};

const GATHERED_KEY = 'ambient_gathered';
/** The grains settle into place the first time each day, and are simply there after that. */
const firstTimeToday = (key) => {
    try {
        if (localStorage.getItem(GATHERED_KEY) === key) return false;
        localStorage.setItem(GATHERED_KEY, key);
        return true;
    } catch {
        return false;
    }
};

// How strongly the hour's light tints the page and panel in light mode. Cards stay white.
const TINT = 0.22;
const GROUND = ['--m-page', '--m-panel'];
// The quiet greys on that ground go a touch darker with it, so small text keeps its contrast.
const INK = ['--zinc-400', '--zinc-500'];
const INK_DEPTH = 0.91;

/** Tints the ground the way a lamp tints white paper. On dark there's nothing for it to land on, so it's in the grains. */
const lightRoom = (shell, light) => {
    const styles = getComputedStyle(document.documentElement);
    const lit = light && !document.documentElement.classList.contains('dark');
    const retune = (name, scale) => {
        const base = styles.getPropertyValue(name).match(/[\d.]+/g)?.map(Number);
        if (lit && base) shell.style.setProperty(name, base.map((v, i) => Math.round(v * scale(i))).join(' '));
        else shell.style.removeProperty(name);
    };
    GROUND.forEach(name => retune(name, i => 1 - TINT + TINT * light[i] / 255));
    INK.forEach(name => retune(name, () => INK_DEPTH));
};

const unit = ({ r, g, b }) => [r / 255, g / 255, b / 255];

const readPalette = (light, fairyLights) => {
    const root = document.documentElement;
    const paper = !root.classList.contains('dark');
    const [h, s, l] = getComputedStyle(root).getPropertyValue('--color-accent').match(/[\d.]+/g)?.map(Number) || [217, 91, 60];
    const lit = paper ? Math.min(50, Math.max(34, l)) : Math.min(68, Math.max(60, l));
    const vivid = s < 8 ? s : Math.max(s, 70);
    return {
        paper,
        neutral: paper ? light.map(v => (v * 0.16 + 12) / 255) : light.map(v => v / 255),
        lit: unit(hslToRgb(h, vivid, lit)),
        litHigh: unit(hslToRgb(h, vivid, lit + (paper ? 6 : 14))),
        fairyLights: fairyLights?.map(colour => colour.map(v => v / 255))
    };
};

/**
 * Ambient mode: the ring of grains behind the main panel, and the hour's light falling evenly on the app around it. It
 * never holds anything you have to read, so if it can't run, nothing is lost.
 */
const AmbientDay = ({ timetable, festive = false }) => {
    const hostRef = useRef(null);
    const latest = useRef({});
    latest.current.timetable = timetable;
    latest.current.festive = festive;

    useEffect(() => {
        const host = hostRef.current;
        const shell = host.closest('.app-shell');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const day = { stretches: null, minutes: 0, at: readDay(null, 0) };
        let field = null;
        let cancelled = false;

        const tell = () => {
            const { key, minutes } = sydneyNow();
            const today = [peekDayTimetable(key), latest.current.timetable].find(d => d?.date === key && d.periods?.length);
            if (day.source !== today || day.key !== key) Object.assign(day, { source: today, key, stretches: fiveStretches(today), rung: null });
            day.minutes = minutes;
            day.at = readDay(day.stretches, minutes);
            // Only a change that happens while you're here counts as a bell.
            const rung = `${day.at.phase}${day.at.index}`;
            if (day.rung && day.rung !== rung) field?.bell(Math.max(0, day.at.index));
            day.rung = rung;
            field?.refresh();
        };
        const paint = () => {
            const light = lightAt();
            const season = festiveThemeAt() || (latest.current.festive ? 'christmas' : null);
            lightRoom(shell, light);
            field?.paint(readPalette(light, FAIRY_LIGHTS[season]));
        };
        latest.current.sync = () => { tell(); paint(); };
        latest.current.sync();

        const ticking = setInterval(tell, 1000);
        const painting = setInterval(paint, 60 * 1000);
        const themeWatch = new MutationObserver(paint);
        themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-look'] });

        import('./dayField').then(({ createDayField }) => {
            if (cancelled) return;
            field = createDayField({
                host,
                reducedMotion,
                gather: firstTimeToday(day.key),
                look: (i) => lookOf(day.stretches, day.at, day.minutes, i)
            });
            paint();
        }).catch(error => console.warn('Ambient ring did not load:', error));

        return () => {
            cancelled = true;
            clearInterval(ticking);
            clearInterval(painting);
            themeWatch.disconnect();
            field?.destroy();
            lightRoom(shell, null);
        };
    }, []);

    useEffect(() => { latest.current.sync?.(); }, [timetable, festive]);

    return <div ref={hostRef} aria-hidden="true" className="ambient-day" />;
};

export default AmbientDay;
