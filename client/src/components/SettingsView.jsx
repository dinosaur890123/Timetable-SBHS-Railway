import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, LogOut, Sun, Moon, BookOpen, MessageSquare, FileCode, Share2, PlusCircle, Shield, Download, Palette } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useCanvasLinks } from '../context/CanvasLinksContext';
import { classKey } from '../utils/canvasLinks';
import { festiveThemeAt } from './ambient/day';
import { isValidBackgroundUrl, normalizeBackgroundUrl, normalizeBackgroundWash } from './modern/AppBackground';
import { haptic, isHapticsEnabled, setHapticsEnabled } from '../utils/haptics';
import HapticOverlay from './HapticOverlay';
import { checkEverythingNow } from '../utils/pageCache';

const ACCENTS = [
    { id: 'navy', name: 'Navy Blue', swatch: '#233B79' },
    { id: 'mint', name: 'Mint Green', swatch: '#3F8A59' },
    { id: 'teal', name: 'Teal Green', swatch: '#138A83' },
    { id: 'sky', name: 'Sky Blue', swatch: '#3695C8' },
    { id: 'blue', name: 'Royal Blue', swatch: '#3049A8' },
    { id: 'violet', name: 'Violet Purple', swatch: '#8052C7' },
    { id: 'rose', name: 'Rose Pink', swatch: '#D84E83' },
    { id: 'poppy', name: 'Poppy Red', swatch: '#DC2626' },
    { id: 'orange', name: 'Bright Orange', swatch: '#E87924' },
    { id: 'amber', name: 'Golden Amber', swatch: '#C28A16' }
];

const FESTIVE_ACCENT = { id: 'festive', name: 'Festive', swatch: 'linear-gradient(135deg, #DC2626 50%, #16A34A 50%)' };
const FESTIVE_PAPER = { id: 'festive', name: 'Paper Festive', ground: '#EDF5EE', pen: '#FCA5A5' };

// Keep Paper's named surface/highlighter swatches and add the three accent variants previously folded into them.
const PAPER_THEMES = [
    { id: 'rose', name: 'Blossom Rose', ground: '#F6ECF0', pen: '#FFB8DC' },
    { id: 'poppy', name: 'Paper Poppy', ground: '#F7ECEC', pen: '#FCA5A5' },
    { id: 'orange', name: 'Paper Tangerine', ground: '#F6EDE6', pen: '#FFB878' },
    { id: 'amber', name: 'Manila Amber', ground: '#F3EDE0', pen: '#F7C97E' },
    { id: 'mint', name: 'Sage Mint', ground: '#EDF2EA', pen: '#B4EFA0' },
    { id: 'teal', name: 'Paper Teal', ground: '#EAF3F1', pen: '#99E8DF' },
    { id: 'sky', name: 'Paper Cumulus', ground: '#EAF0F8', pen: '#9CD4FA' },
    { id: 'blue', name: 'Paper Sky', ground: '#EDF1F6', pen: '#9CC0FF' },
    { id: 'navy', name: 'Harbour Navy', ground: '#EDF1F6', pen: '#A8D8FF' },
    { id: 'violet', name: 'Paper Twilight', ground: '#F1EAF6', pen: '#D6C2FF' },
    { id: 'zinc', name: 'Paper Violet', ground: '#F3F1EC', pen: '#D6C2FF' }
];

const Section = ({ label, children }) => (
    <section>
        <h2 className="px-1 mb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">{label}</h2>
        <div className="rounded-2xl border border-zinc-900/[0.07] dark:border-white/[0.07] bg-m-card divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06]">
            {children}
        </div>
    </section>
);

const Row = ({ title, description, children, stack = false, className = '' }) => (
    <div className={`px-4 py-3.5 sm:px-5 flex ${stack ? 'flex-col gap-3' : 'items-center justify-between gap-4 sm:gap-6'} ${className}`}>
        <div className="min-w-0">
            <div className="text-[14px] font-medium text-zinc-900 dark:text-white">{title}</div>
            {description && <p className="mt-0.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>}
        </div>
        {children && <div className="shrink-0">{children}</div>}
    </div>
);

const LinkRow = ({ icon: Icon, title, onClick, dot = false }) => (
    <button onClick={onClick} className="group w-full px-4 py-3.5 sm:px-5 flex items-center gap-3 text-left hover:bg-zinc-900/[0.025] dark:hover:bg-white/[0.025] transition-colors first:rounded-t-2xl last:rounded-b-2xl">
        <Icon size={16} strokeWidth={1.8} className="shrink-0 text-zinc-400" />
        <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[14px] font-medium text-zinc-900 dark:text-white">
                {title}
                {dot && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-label="Not set up" />}
            </div>
        </div>
        <ChevronRight size={16} className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
    </button>
);

const Segmented = ({ id, options, value, onChange }) => (
    <div role="radiogroup" className="paper-toggle-track inline-flex p-0.5 rounded-lg bg-zinc-900/[0.05] dark:bg-white/[0.06]">
        {options.map(opt => {
            const active = opt.value === value;
            return (
                <div key={opt.value} className="relative inline-flex">
                    <button
                        role="radio"
                        aria-checked={active}
                        onPointerDown={() => haptic.selectionTick()}
                        onClick={() => onChange(opt.value)}
                        className={`relative px-3 h-8 flex items-center gap-1.5 rounded-md text-[13px] font-medium transition-colors ${active ? 'text-zinc-900 dark:text-white' : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'}`}
                    >
                        {active && (
                            <motion.span
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.15 }}
                                className="paper-toggle-active absolute inset-0 rounded-md bg-white dark:bg-white/[0.12] border border-zinc-900/[0.07] dark:border-white/[0.12] shadow-sm"
                            />
                        )}
                        {opt.icon && <opt.icon size={14} className="relative" />}
                        <span className="relative">{opt.label}</span>
                    </button>
                    <HapticOverlay onChange={() => onChange(opt.value)} className="rounded-md" />
                </div>
            );
        })}
    </div>
);

const Switch = ({ checked, onChange, label }) => (
    <div className="relative block w-10 h-6 shrink-0">
        <button
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onPointerDown={() => haptic.selectionTick()}
            onClick={() => onChange(!checked)}
            className={`relative block w-10 h-6 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-zinc-900/15 dark:bg-white/15'}`}
        >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-4' : ''}`} />
        </button>
        <HapticOverlay onChange={() => onChange(!checked)} className="rounded-full" />
    </div>
);

/** Most of the day is served from what's saved here, so this is for whoever has just heard that something changed. */
const CheckNow = () => {
    const [state, setState] = useState('idle');
    const check = async () => {
        if (state === 'checking') return;
        haptic.light();
        setState('checking');
        setState(await checkEverythingNow() ? 'done' : 'failed');
    };
    return (
        <Row
            title="Saved on this device"
            description={state === 'failed'
                ? 'Couldn’t check everything. You’re still seeing what was saved earlier.'
                : 'Checked for changes when you open Synchron, and kept for the day.'}
        >
            <button
                onClick={check}
                disabled={state === 'checking'}
                className="h-9 shrink-0 whitespace-nowrap rounded-lg border border-zinc-900/10 px-3 text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-900 disabled:opacity-60 dark:border-white/10 dark:text-zinc-300 dark:hover:text-white"
            >
                <span aria-live="polite">{state === 'checking' ? 'Checking…' : state === 'done' ? 'Up to date' : 'Check now'}</span>
                <HapticOverlay />
            </button>
        </Row>
    );
};

const initialsOf = (user) => `${user?.givenName?.[0] || ''}${user?.surname?.[0] || ''}`.toUpperCase() || 'S';
const SettingsView = ({
    user, theme, setTheme, colorTheme, setColorTheme, customAccent, setCustomAccent,
    showClipboardEvents, setShowClipboardEvents, canvasLinksEnabled, setCanvasLinksEnabled, uiLook, setUiLook,
    ambientLight, setAmbientLight, festiveAmbient = false, background, setBackground, onSignOut, setView
}) => {
    const { isInstalled, hasPrompt, isIOS, promptToInstall } = usePWAInstall();
    const [backgroundDraft, setBackgroundDraft] = useState(background?.image || '');
    const [hapticsEnabled, setHapticsEnabledState] = useState(() => isHapticsEnabled());
    const toggleHaptics = (next) => {
        setHapticsEnabled(next);
        setHapticsEnabledState(next);
        if (next) haptic.light();
    };
    const [backgroundError, setBackgroundError] = useState(false);
    const backgroundDim = background?.dim !== false;
    const backgroundWash = normalizeBackgroundWash(background?.wash) ?? 100;
    useEffect(() => {
        setBackgroundDraft(background?.image || '');
        setBackgroundError(false);
    }, [background?.image]);

    const commitBackground = () => {
        const value = backgroundDraft.trim();
        if (!value) {
            setBackgroundError(false);
            if (background?.image) setBackground({ image: '', dim: backgroundDim, wash: background?.wash ?? null });
            return;
        }
        if (!isValidBackgroundUrl(value)) {
            setBackgroundError(true);
            return;
        }
        const normalized = normalizeBackgroundUrl(value);
        setBackgroundError(false);
        if (normalized !== (background?.image || '')) {
            setBackground({ image: normalized, dim: backgroundDim, wash: background?.wash ?? null });
        }
    };

    const clearBackground = () => {
        haptic.warning();
        setBackgroundDraft('');
        setBackgroundError(false);
        setBackground({ image: '', dim: backgroundDim, wash: background?.wash ?? null });
    };
    const isPaperLook = uiLook === 'paper';
    const festiveActive = Boolean(festiveThemeAt() || festiveAmbient);
    const accentList = festiveActive ? [...ACCENTS, FESTIVE_ACCENT] : ACCENTS;
    const paperList = festiveActive ? [...PAPER_THEMES, FESTIVE_PAPER] : PAPER_THEMES;
    const accentName = colorTheme === 'custom'
        ? 'Custom'
        : ((isPaperLook ? paperList : accentList).find(a => a.id === colorTheme)?.name || (isPaperLook ? 'Paper' : 'Default'));
    const paperAccentOnly = isPaperLook ? accentName.split(' ').pop() : null;
    const { classes: canvasClasses, getLink: getCanvasLink, status: canvasLinksStatus, community, links } = useCanvasLinks();
    const canvasLinksMissing = useMemo(() => {
        if (canvasLinksStatus === 'loading') return false;
        return Array.from(canvasClasses.keys()).some(key => {
            const period = canvasClasses.get(key);
            return !getCanvasLink(period.title, period.year);
        });
    }, [canvasClasses, getCanvasLink, canvasLinksStatus]);
    return (
        <div className="mx-auto max-w-2xl space-y-8 pb-8">
            <div className="flex items-center gap-4">
                <span className="w-14 h-14 shrink-0 rounded-full grid place-items-center text-lg font-semibold bg-accent/15 text-accent">
                    {initialsOf(user)}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-[clamp(0.75rem,3.5vw,1.25rem)] font-semibold leading-tight tracking-tight text-zinc-900 dark:text-white break-words">{user?.givenName} {user?.surname}</div>
                    <div className="text-[clamp(0.625rem,2.5vw,0.8125rem)] text-zinc-500 dark:text-zinc-400 break-all">{user?.email}</div>
                </div>
                <button
                    onClick={() => { haptic.warning(); onSignOut?.(); }}
                    className="shrink-0 h-9 px-3 rounded-lg border border-zinc-900/10 dark:border-white/10 text-[13px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/30 transition-colors flex items-center gap-1.5"
                >
                    <LogOut size={14} />
                    <span className="hidden sm:inline">Sign out</span>
                    <HapticOverlay />
                </button>
            </div>

            {!isInstalled && (
                <Section label="Install App">
                    {isIOS ? (
                        <Row title="Add Synchron to your Home Screen" description={<>In Safari, tap <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300"><Share2 size={12} /> Share</span>, then <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300"><PlusCircle size={12} /> Add to Home Screen</span> for quick access and offline use.</>} />
                    ) : hasPrompt ? (
                        <Row title="Install Synchron" description="Open it from your home screen and use your timetable offline.">
                            <button
                                onClick={promptToInstall}
                                className="h-9 px-4 rounded-lg bg-accent text-[13px] font-semibold text-accent-contrast hover:brightness-110 transition flex items-center gap-2"
                            >
                                <Download size={14} />
                                <span>Install</span>
                            </button>
                        </Row>
                    ) : (
                        <Row title="Install Synchron" description="Use your browser’s install option (address bar or menu) to add Synchron to your home screen for quick access and offline use." />
                    )}
                </Section>
            )}

            <Section label="Appearance">
                <Row title="Mode">
                    <Segmented
                        id="mode"
                        value={theme}
                        onChange={setTheme}
                        options={[{ value: 'light', label: 'Light', icon: Sun }, { value: 'dark', label: 'Dark', icon: Moon }]}
                    />
                </Row>
                <Row title="Interface">
                    <Segmented
                        id="interface"
                        value={uiLook}
                        onChange={setUiLook}
                        options={[{ value: 'paper', label: 'Paper' }, { value: 'ambient', label: 'Ambient' }]}
                    />
                </Row>
                {!isPaperLook && (
                    <Row title="Day ring">
                        <Switch checked={ambientLight} onChange={setAmbientLight} label="Day ring" />
                    </Row>
                )}
                <Row title={<span>Haptics <span className="font-normal text-zinc-500 dark:text-zinc-400">(where supported)</span></span>}>
                    <Switch checked={hapticsEnabled} onChange={toggleHaptics} label="Haptics" />
                </Row>
                <Row title={isPaperLook ? (
                    <span>Paper <span className="font-normal text-zinc-500 dark:text-zinc-400">{paperAccentOnly}</span></span>
                ) : 'Accent colour'} stack>
                    <div className="flex flex-wrap gap-2.5">
                        {(isPaperLook ? paperList : accentList).map(a => (
                            <button
                                key={a.id}
                                onClick={() => { haptic.light(); setColorTheme(a.id); }}
                                aria-label={a.name}
                                aria-pressed={colorTheme === a.id}
                                title={a.name}
                                className={`w-8 h-8 rounded-full grid place-items-center transition ${colorTheme === a.id
                                    ? 'outline outline-2 outline-offset-2 outline-zinc-900 dark:outline-white'
                                    : 'hover:scale-110'}`}
                            >
                                {isPaperLook ? (
                                    <span
                                        className="w-6 h-6 rounded-full border border-zinc-900/10 dark:border-white/10"
                                        style={{ background: `linear-gradient(135deg, ${a.ground} 52%, ${a.pen} 52%)` }}
                                    />
                                ) : (
                                    <span className="w-6 h-6 rounded-full border border-zinc-900/15 dark:border-white/20" style={{ background: a.swatch }} />
                                )}
                                <HapticOverlay />
                            </button>
                        ))}
                        <label
                            aria-label="Custom accent colour"
                            title="Custom accent colour"
                            className={`relative w-8 h-8 rounded-full grid place-items-center transition cursor-pointer ${colorTheme === 'custom'
                                ? 'outline outline-2 outline-offset-2 outline-zinc-900 dark:outline-white'
                                : 'hover:scale-110'}`}
                        >
                            <span
                                className="w-6 h-6 rounded-full border border-zinc-900/15 dark:border-white/20 grid place-items-center shadow-inner"
                                style={{
                                    background: 'conic-gradient(from 90deg, #f43f5e, #f97316, #eab308, #22c55e, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #f43f5e)'
                                }}
                            >
                                <span
                                    className={`rounded-full transition-all ${colorTheme === 'custom'
                                        ? 'w-3 h-3 border-2 border-white dark:border-zinc-900 shadow-sm'
                                        : 'w-2 h-2 bg-white/90 dark:bg-zinc-900/80'}`}
                                    style={colorTheme === 'custom' ? { backgroundColor: customAccent } : undefined}
                                />
                            </span>
                            <input
                                type="color"
                                value={customAccent || '#3b82f6'}
                                onChange={(e) => {
                                    setCustomAccent(e.target.value);
                                    setColorTheme('custom');
                                }}
                                aria-label="Choose custom accent colour"
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                        </label>
                    </div>
                </Row>
                <Row
                    title="Background"
                    description={background?.image ? undefined : 'Paste a link to an image online, or from a public Google Drive link'}
                    stack
                >
                    <div className="flex items-center gap-2">
                        <input
                            type="url"
                            inputMode="url"
                            value={backgroundDraft}
                            onChange={(e) => {
                                setBackgroundDraft(e.target.value);
                                if (backgroundError) setBackgroundError(false);
                            }}
                            onBlur={commitBackground}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitBackground();
                                }
                            }}
                            placeholder="https://…/photo.jpg"
                            aria-label="Background image link"
                            aria-invalid={backgroundError || undefined}
                            className="h-9 min-w-0 flex-1 border border-m-line bg-m-card px-2.5 text-[13px] text-zinc-900 placeholder:text-zinc-400 dark:text-white"
                        />
                        {background?.image && (
                            <button
                                onClick={clearBackground}
                                className="h-9 shrink-0 px-3 rounded-lg border border-m-line text-[13px] font-medium text-zinc-600 transition-colors hover:bg-zinc-900/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                    {backgroundError && (
                        <p className="-mt-1 text-[12px] text-rose-500 dark:text-rose-400">
                            That is not a valid image link. Use an address that starts with https://
                        </p>
                    )}
                    <div className="mt-3 pt-3 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-4">
                        <span className="text-[13px] text-zinc-500 dark:text-zinc-400">Blur for readability</span>
                        <Switch
                            checked={backgroundDim}
                            onChange={(dim) => setBackground({ image: background?.image || '', dim, wash: background?.wash ?? null })}
                            label="Dim and blur background"
                        />
                    </div>
                    <div className="mt-3 pt-3 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                        <div className="flex items-center justify-between gap-4 text-[13px] text-zinc-500 dark:text-zinc-400">
                            <label htmlFor="background-wash">Whitewash</label>
                            <div className="flex items-center gap-2">
                                <output htmlFor="background-wash">{backgroundWash}%</output>
                                <button
                                    type="button"
                                    onClick={() => setBackground(prev => ({ ...prev, wash: 50 }))}
                                    className="rounded-lg border border-m-line px-2 py-1 text-[12px] font-medium text-zinc-600 transition-colors hover:bg-zinc-900/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                                >
                                    Reset
                                </button>
                            </div>
                        </div>
                        <input
                            id="background-wash"
                            type="range"
                            min="0"
                            max="100"
                            step="1"
                            value={backgroundWash}
                            onChange={(e) => {
                                const wash = normalizeBackgroundWash(e.target.value);
                                setBackground(prev => ({ ...prev, wash }));
                            }}
                            className="w-full accent-accent cursor-pointer"
                            aria-valuetext={`${backgroundWash}%`}
                        />
                    </div>
                </Row>
                <LinkRow
                    icon={Palette}
                    title="Subject colours"
                    subtitle="Customise subject colours & presets"
                    onClick={() => setView('subject-colours')}
                />
            </Section>

            <Section label="Integrations">
                <Row title="Clipboard on timetable">
                    <Switch checked={showClipboardEvents} onChange={setShowClipboardEvents} label="Clipboard on timetable" />
                </Row>
                <LinkRow
                    icon={BookOpen}
                    title="Canvas links"
                    dot={canvasLinksMissing}
                    onClick={() => setView('canvas-links')}
                />
                <Row title="Tap to open Canvas">
                    <Switch checked={canvasLinksEnabled} onChange={setCanvasLinksEnabled} label="Tap to open Canvas" />
                </Row>
            </Section>

            <Section label="Data">
                <CheckNow />
            </Section>

            <Section label="About">
                <LinkRow
                    icon={FileCode}
                    title="Build notes"
                    onClick={() => setView('build-notes')}
                />
                <LinkRow
                    icon={Shield}
                    title="Privacy & data deletion"
                    onClick={() => setView('privacy')}
                />
            </Section>

            <Section label="Help">
                <LinkRow
                    icon={MessageSquare}
                    title="Send feedback"
                    onClick={() => setView('feedback')}
                />
            </Section>

            <p className="text-center font-mono text-[11px] text-zinc-400 dark:text-zinc-600">
                © Synchron {new Date().getFullYear()}
            </p>
        </div>
    );
};

export default SettingsView;
