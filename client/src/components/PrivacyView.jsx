import React, { useEffect, useState } from 'react';
import { ArrowLeft, Shield, Database, Eye, Trash2, Lock, Server, Smartphone } from 'lucide-react';
import { fetchDeletionRequest, requestDataDeletion, logout } from '../services/api';
import './privacy-view.css';

const Section = ({ icon: Icon, title, children }) => (
    <section className="privacy-section rounded-2xl border border-zinc-900/[0.07] dark:border-white/[0.07] bg-m-card overflow-hidden">
        <div className="privacy-section-heading px-5 py-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2.5">
            <Icon size={15} strokeWidth={1.8} className="shrink-0 text-accent" />
            <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-white">{title}</h2>
        </div>
        <div className="privacy-section-body divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06]">
            {children}
        </div>
    </section>
);

const Item = ({ label, children }) => (
    <div className="privacy-item px-5 py-3.5">
        {label && (
            <div className="privacy-label text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                {label}
            </div>
        )}
        <div className="privacy-copy text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
            {children}
        </div>
    </div>
);

const Tag = ({ children, colour = 'zinc' }) => {
    const colours = {
        green:  'bg-emerald-50  dark:bg-emerald-950/40  text-emerald-700 dark:text-emerald-300  border-emerald-200  dark:border-emerald-900/40',
        amber:  'bg-amber-50   dark:bg-amber-950/40   text-amber-700  dark:text-amber-300   border-amber-200   dark:border-amber-900/40',
        zinc:   'bg-zinc-100   dark:bg-zinc-800/60    text-zinc-600   dark:text-zinc-400    border-zinc-200   dark:border-zinc-700',
        blue:   'bg-blue-50    dark:bg-blue-950/40    text-blue-700   dark:text-blue-300    border-blue-200    dark:border-blue-900/40',
    };
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold tracking-wide ${colours[colour]}`}>
            {children}
        </span>
    );
};

const GlanceRow = ({ what, where, when, canDelete }) => (
    <tr className="align-top">
        <td className="px-5 py-3.5 text-[13px] font-medium text-zinc-800 dark:text-zinc-200">{what}</td>
        <td className="px-5 py-3.5"><div className="flex flex-wrap gap-1">{where}</div></td>
        <td className="px-5 py-3.5"><div className="flex flex-wrap gap-1">{when}</div></td>
        <td className="px-5 py-3.5"><div className="flex flex-wrap gap-1">{canDelete}</div></td>
    </tr>
);

const PrivacyView = ({ onBack, publicOnly = false, isAdmin = false }) => {
    const [deletionRequest, setDeletionRequest] = useState(null);
    const [requestState, setRequestState] = useState('idle');
    const [requestError, setRequestError] = useState('');

    useEffect(() => {
        if (publicOnly) return undefined;
        let cancelled = false;
        fetchDeletionRequest()
            .then(data => { if (!cancelled) setDeletionRequest(data?.request || null); })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [publicOnly]);

    const handleRequestDeletion = async () => {
        const confirmation = window.prompt(
            isAdmin
                ? 'To request deletion of your admin account, type CONFIRM. An admin will review your request. Use uppercase letters.'
                : 'To permanently delete your account and its data, type CONFIRM. This cannot be undone. Use uppercase letters.'
        );
        if (confirmation !== 'CONFIRM') return;
        setRequestState('sending');
        setRequestError('');
        try {
            const data = await requestDataDeletion();
            if (data.deleted) {
                logout();
                return;
            }
            setDeletionRequest(data.request || null);
            setRequestState('idle');
        } catch (e) {
            setRequestError(e.message || 'Could not send the request. Please try again.');
            setRequestState('error');
        }
    };

    const pendingRequest = isAdmin && deletionRequest?.status === 'pending' ? deletionRequest : null;

    return (
    <div className="privacy-view p-4 sm:p-6 max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">

        {!publicOnly && (
            <button
                onClick={onBack}
                className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
                <ArrowLeft size={14} /> Back to Settings
            </button>
        )}

        <div className="space-y-1">
            <div className="flex items-center gap-2 text-accent mb-2">
                <Shield size={20} strokeWidth={1.6} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Privacy</h1>
        </div>

        <Section icon={Server} title="Data from SBHS">
            <Item label="Timetable, notices, awards and attendance">
                Your browser gets this data directly from{' '}
                <strong className="font-medium text-zinc-800 dark:text-zinc-200">student.sbhs.net.au</strong>{' '}
                with your SBHS access token. Synchron does not receive or store it on its server.
            </Item>
            <Item label="Where we store it">
                This data stays on your device, in <strong className="font-medium text-zinc-800 dark:text-zinc-200">localStorage</strong> and
                your browser's Service Worker cache. Synchron does not send it to its server. The local copy lets the app work offline.
            </Item>
            <Item label="SBHS data rules">
                SBHS developer terms do not allow us to store this data on a central server. All timetable and school data stays in your browser.
            </Item>
            <Item label="When we clear it">
                Signing out clears localStorage and the Service Worker cache. If another student signs in, we clear the previous student's data first.
            </Item>
        </Section>

        <Section icon={Lock} title="Sign-in tokens">
            <Item label="Your SBHS access token">
                Your browser stores the token in <strong className="font-medium text-zinc-800 dark:text-zinc-200">localStorage</strong>.
                When your browser makes a request to Synchron, it sends the token so we can check your identity with SBHS. We discard it after that check and never save it to a database.
            </Item>
            <Item label="How sign-in works">
                After you sign in with SBHS, your browser sends an authorisation code to Synchron. Our server adds a private client secret and exchanges the code with SBHS for tokens. The secret never goes to your browser. The server sends the tokens to your device and does not keep them.
            </Item>
            <Item label="When we clear them">
                Signing out removes the tokens from localStorage. Synchron does not keep a copy.
            </Item>
        </Section>

        <Section icon={Database} title="Data stored by Synchron">
            <Item label="Your account record">
                When you first sign in, we save your{' '}
                <strong className="font-medium text-zinc-800 dark:text-zinc-200">student ID, name, email and year group</strong> from your SBHS identity token. We use these details to identify your account, manage your role and sync your preferences between devices.
            </Item>
            <Item label="Preferences">
                We save your theme, accent colour, ambient light and other display settings so they follow you between devices. These are your settings, not data from SBHS.
            </Item>
            <Item label="Canvas links">
                We save the Canvas links you add so they are available on your other devices. They may also be used to suggest links for your class. Only you can view or change your links.
            </Item>
            <Item label="Feedback tickets">
                We save the category, urgency and description you send so the team can review and respond. Archived feedback is deleted after 90 days.
            </Item>
            <Item label="Activity logs">
                We log events such as sign-ins, preference changes and Canvas link updates for security. An administrator can remove logs older than 30 days.
            </Item>
        </Section>

        <Section icon={Eye} title="Data at a glance">
            <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[620px]">
                    <thead>
                        <tr className="border-b border-zinc-900/[0.06] dark:border-white/[0.06]">
                            {['What', 'Stored where', 'Kept for', 'Deletable?'].map(h => (
                                <th key={h} className="px-5 py-2.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">{h}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06]">
            <GlanceRow
                what="Timetable, notices, awards, attendance"
                where={<><Tag colour="blue">Your device only</Tag></>}
                when={<Tag colour="zinc">Session / offline cache</Tag>}
                canDelete={<Tag colour="green">Sign out</Tag>}
            />
            <GlanceRow
                what="SBHS access &amp; refresh tokens"
                where={<Tag colour="blue">localStorage</Tag>}
                when={<Tag colour="zinc">Until sign-out</Tag>}
                canDelete={<Tag colour="green">Sign out</Tag>}
            />
            <GlanceRow
                what="Account details"
                where={<Tag colour="amber">Synchron server</Tag>}
                when={<Tag colour="zinc">Until deleted</Tag>}
                canDelete={<Tag colour="green">{publicOnly ? 'Privacy settings' : 'Request below'}</Tag>}
            />
            <GlanceRow
                what="UI preferences"
                where={<><Tag colour="blue">localStorage</Tag><Tag colour="amber">Synchron server</Tag></>}
                when={<Tag colour="zinc">Until changed</Tag>}
                canDelete={<Tag colour="green">{publicOnly ? 'Sign out / Privacy settings' : 'Sign out / request below'}</Tag>}
            />
            <GlanceRow
                what="Canvas links"
                where={<Tag colour="amber">Synchron server</Tag>}
                when={<Tag colour="zinc">Until deleted</Tag>}
                canDelete={<Tag colour="green">Canvas Links page</Tag>}
            />
            <GlanceRow
                what="Feedback submissions"
                where={<Tag colour="amber">Synchron server</Tag>}
                when={<Tag colour="zinc">90 days after archival</Tag>}
                canDelete={<Tag colour="zinc">Deleted after archival</Tag>}
            />
                    </tbody>
                </table>
            </div>
        </Section>

        <Section icon={Trash2} title="Deleting your data">
            <Item label="Signing out">
                Signing out removes your tokens and clears timetable data and offline files from this device. Your account and Canvas links stay on Synchron so they are there when you sign in again.
            </Item>
            <Item label="Deleting your account">
                {publicOnly
                    ? 'To delete your account and the data Synchron stores, sign in and go to Settings, then Privacy.'
                    : isAdmin
                        ? 'An administrator will review account deletion requests from admin accounts. Student accounts are deleted as soon as they are confirmed.'
                        : 'After you confirm, we delete your account and the data Synchron stores, then sign you out. Signing out also clears SBHS data from this device. You can create a new account by signing in again.'}
            </Item>
        </Section>

        {!publicOnly && (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] dark:bg-red-500/[0.06] p-5 sm:p-6">
            <div className="flex items-start gap-3">
                <Trash2 size={18} className="shrink-0 text-red-500 mt-0.5" />
                <div className="flex-1 min-w-0">
                    <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-white">{isAdmin ? 'Request admin account deletion' : 'Delete account'}</h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {isAdmin
                            ? 'An administrator will review your request.'
                            : 'This deletes your account and the data Synchron stores, then signs you out. Type CONFIRM to continue. Use uppercase letters.'}
                    </p>
                    {pendingRequest ? (
                        <div className="mt-4 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-300 text-[13px] font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            Request sent{pendingRequest.createdAt ? ` on ${new Date(pendingRequest.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : ''}. Waiting for review.
                        </div>
                    ) : isAdmin && deletionRequest?.status === 'completed' ? (
                        <div className="mt-4 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[13px] font-medium">
                            Your data has been deleted from Synchron.
                        </div>
                    ) : (
                        <button
                            onClick={handleRequestDeletion}
                            disabled={requestState === 'sending'}
                            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[13px] font-semibold transition-colors"
                        >
                            <Trash2 size={15} />
                            {requestState === 'sending' ? (isAdmin ? 'Sending request...' : 'Deleting account...') : (isAdmin ? 'Request account deletion' : 'Delete account')}
                        </button>
                    )}
                    {requestError && (
                        <p className="mt-3 text-[13px] text-red-600 dark:text-red-400">{requestError}</p>
                    )}
                </div>
            </div>
        </div>
        )}

        <Section icon={Smartphone} title="Offline use">
            <Item>
                If you install Synchron on your device, your browser keeps a local copy of your timetable and other SBHS data so the app can work offline. This copy stays on your device and is cleared when you sign out.
            </Item>
        </Section>

        <p className="text-center font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
            © Synchron {new Date().getFullYear()}
        </p>
    </div>
    );
};

export default PrivacyView;
