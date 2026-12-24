import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Bug, Lightbulb, Mail, Send, MessageSquare, CheckCircle2, Paperclip, X } from 'lucide-react';
import { fetchMyFeedback, submitFeedback } from '../services/feedbackApi';
import { RING_ARCS } from './SynchronLoader';
import './privacy-view.css';

const categoryOptions = [
  {
    value: 'error',
    label: 'Error',
    description: 'Something is broken, misleading, or not working as expected.',
    icon: Bug
  },
  {
    value: 'suggestion',
    label: 'Suggestion',
    description: 'An improvement, feature idea, or other request.',
    icon: Lightbulb
  }
];

const severityLabels = {
  1: 'Low',
  2: 'Minor',
  3: 'Moderate',
  4: 'High',
  5: 'Critical'
};

const Section = ({ icon: Icon, title, children }) => (
    <section className="privacy-section rounded-2xl border border-zinc-900/[0.07] dark:border-white/[0.07] bg-m-card overflow-hidden">
        <div className="privacy-section-heading px-5 py-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex items-center gap-2.5">
            <Icon size={15} strokeWidth={1.8} className="shrink-0 text-accent" />
            <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-white">{title}</h2>
        </div>
        <div className="privacy-section-body px-5 py-4 space-y-4">
            {children}
        </div>
    </section>
);

const FieldLabel = ({ children }) => (
    <div className="privacy-label text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
        {children}
    </div>
);

const buttonPrimary = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-[13px] font-semibold hover:opacity-90 transition-opacity disabled:opacity-50';
const buttonQuiet = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-white/[0.03] text-[13px] font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-white/[0.06] transition-colors';

const feedbackStatus = (status) => {
  if (status === 'implemented' || status === 'resolved') return { label: 'Implemented', filled: 5, stroke: 'stroke-emerald-500' };
  if (status === 'rejected') return { label: 'Bookmarked', filled: 2, stroke: 'stroke-zinc-500 dark:stroke-zinc-400' };
  if (status === 'considering' || status === 'open') return { label: 'Under consideration', filled: 3, stroke: 'stroke-amber-400' };
  if (status === 'archived') return { label: 'Archived', filled: 0, stroke: 'stroke-zinc-400' };
  return { label: 'Received', filled: 1, stroke: 'stroke-zinc-500 dark:stroke-zinc-400' };
};

const StatusRing = ({ filled, stroke, size = 18 }) => (
  <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="shrink-0">
    <g fill="none" strokeLinecap="round" strokeWidth="4.6">
      {RING_ARCS.map((d, i) => (
        <path
          key={i}
          d={d}
          className={i < filled ? stroke : 'stroke-zinc-900/15 dark:stroke-white/15'}
        />
      ))}
    </g>
  </svg>
);

const FEEDBACK_DRAFT_KEY = 'synchron_feedback_draft';
const MAX_FEEDBACK_ATTACHMENT_FILE_BYTES = 2 * 1024 * 1024;
const MAX_FEEDBACK_ATTACHMENT_BYTES = 4 * 1024 * 1024;
const MAX_FEEDBACK_DETAILS_LENGTH = 20_000;
const MAX_SCREENSHOT_DIMENSION = 2560;
const SCREENSHOT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const compressScreenshot = async (file) => {
  if (!SCREENSHOT_TYPES.has(file.type)) throw new Error('Only JPEG, PNG, or WebP screenshots are allowed.');
  if (file.size <= MAX_FEEDBACK_ATTACHMENT_FILE_BYTES) return file;
  if (typeof createImageBitmap !== 'function') throw new Error('This browser cannot compress the selected image.');

  const bitmap = await createImageBitmap(file);
  try {
    const originalMaxDimension = Math.max(bitmap.width, bitmap.height);
    let scale = Math.min(1, MAX_SCREENSHOT_DIMENSION / originalMaxDimension);
    const canvas = document.createElement('canvas');

    while (true) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not prepare the selected image.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.86, 0.8, 0.74, 0.68]) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size <= MAX_FEEDBACK_ATTACHMENT_FILE_BYTES) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'screenshot';
          return new File([blob], `${baseName}.webp`, { type: 'image/webp', lastModified: file.lastModified });
        }
      }
      if (originalMaxDimension * scale <= 1600) break;
      scale = Math.max(1600 / originalMaxDimension, scale * 0.85);
    }
  } finally {
    bitmap.close();
  }

  throw new Error('This image is still larger than 2 MB after compression.');
};

const loadFeedbackDraft = () => {
  try {
    const raw = localStorage.getItem(FEEDBACK_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      category: parsed.category === 'suggestion' ? 'suggestion' : 'error',
      severity: typeof parsed.severity === 'number' && parsed.severity >= 1 && parsed.severity <= 5 ? parsed.severity : 3,
      details: typeof parsed.details === 'string' ? parsed.details : ''
    };
  } catch {
    return null;
  }
};

const FeedbackView = ({ onBack }) => {
  const [initialDraft] = useState(() => loadFeedbackDraft());
  const [category, setCategory] = useState(initialDraft?.category ?? 'error');
  const [severity, setSeverity] = useState(initialDraft?.severity ?? 3);
  const [details, setDetails] = useState(initialDraft?.details ?? '');
  const [attachments, setAttachments] = useState([]);
  const [attachmentTooBig, setAttachmentTooBig] = useState(false);
  const [isOptimisingAttachments, setIsOptimisingAttachments] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      if (!details && category === 'error' && severity === 3) {
        localStorage.removeItem(FEEDBACK_DRAFT_KEY);
      } else {
        localStorage.setItem(FEEDBACK_DRAFT_KEY, JSON.stringify({ category, severity, details }));
      }
    } catch {
      // Ignore storage quota or access errors
    }
  }, [category, severity, details]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [detailsError, setDetailsError] = useState(null);
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [activeTab, setActiveTab] = useState('submit');
  const [myFeedback, setMyFeedback] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState(null);

  const openMyFeedback = async () => {
    setActiveTab('mine');
    setFeedbackLoading(true);
    setFeedbackError(null);
    try { setMyFeedback(await fetchMyFeedback()); }
    catch (err) { setFeedbackError(err.message || 'Failed to load your feedback'); }
    finally { setFeedbackLoading(false); }
  };

  const tabs = (
    <div className="flex gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
      <button type="button" onClick={() => setActiveTab('submit')} className={`${buttonQuiet} ${activeTab === 'submit' ? 'border-zinc-900 dark:border-white' : ''}`}>Send feedback</button>
      <button type="button" onClick={openMyFeedback} className={`${buttonQuiet} ${activeTab === 'mine' ? 'border-zinc-900 dark:border-white' : ''}`}>My feedback</button>
    </div>
  );

  if (activeTab === 'mine') {
    return (
      <div className="privacy-view p-4 sm:p-6 max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <button onClick={onBack} className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"><ArrowLeft size={14} /> Back to Settings</button>
        <div className="space-y-1"><h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">My feedback</h1></div>
        {tabs}
        {feedbackError && <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-[13px] text-red-700 dark:text-red-300">{feedbackError}</div>}
        {feedbackLoading ? <p className="text-sm text-zinc-500">Loading your feedback...</p> : myFeedback.length ? (
          <div className="space-y-4">{myFeedback.map(entry => {
            const status = feedbackStatus(entry.status);
            return <article key={entry.id} className="privacy-section overflow-hidden rounded-2xl border border-zinc-900/[0.07] dark:border-white/[0.07] bg-m-card">
              <div className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-white capitalize">{entry.category}</h2>
                    <p className="mt-1 text-xs text-zinc-500">{entry.ticketNumber} | Submitted {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString() : 'date unavailable'}</p>
                  </div>
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">
                    <StatusRing filled={status.filled} stroke={status.stroke} />
                    {status.label}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">{entry.details}</p>
                {entry.updatedAt && entry.updatedAt !== entry.createdAt && <p className="text-xs text-zinc-500">Updated {new Date(entry.updatedAt).toLocaleDateString()}</p>}
              </div>
            </article>;
          })}</div>
        ) : <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 px-5 py-8 text-center text-sm text-zinc-500">You have not submitted any feedback yet.</p>}
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedDetails = details.trim();
    const validAttachments = attachments.filter((file) => file instanceof File);

    if (trimmedDetails.length < 20) {
      setDetailsError('Please describe the issue in more detail – include what happened, what you expected, and steps to reproduce.');
      return;
    }

    if (trimmedDetails.length > MAX_FEEDBACK_DETAILS_LENGTH) {
      setDetailsError('Please keep feedback details under 20,000 characters.');
      return;
    }

    if (category === 'error' && validAttachments.length === 0
      && !window.confirm('You haven’t attached a screenshot or video. Submit this error report without a file?')) {
      return;
    }

    setDetailsError(null);

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await submitFeedback({
        category,
        severity,
        details: trimmedDetails,
        attachments: validAttachments
      });

      setSubmittedTicket(response.ticket || response.feedback?.ticketNumber || null);
      setDetails('');
      setAttachments([]);
      setAttachmentTooBig(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setError(err.message || 'Failed to submit feedback. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedTicket) {
    return (
      <div className="privacy-view p-4 sm:p-6 max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft size={14} /> Back to Settings
        </button>

        <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-500 dark:text-emerald-400 mb-2">
                <CheckCircle2 size={20} strokeWidth={1.6} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Feedback submitted</h1>
            <p className="text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Your report has been received. Use the ticket number below if you need to follow up.
            </p>
        </div>
        {tabs}

        <Section icon={Mail} title="Ticket details">
            <div>
                <FieldLabel>Ticket number</FieldLabel>
                <p className="font-mono text-[15px] font-semibold text-zinc-900 dark:text-white">{submittedTicket}</p>
            </div>
        </Section>

        <div className="flex flex-col sm:flex-row gap-3">
            <button onClick={onBack} className={buttonQuiet}>
                Return to Settings
            </button>
            <button
                onClick={() => {
                    setSubmittedTicket(null);
                    setCategory('error');
                    setSeverity(3);
                    setDetails('');
                }}
                className={buttonPrimary}
            >
                Submit Another
            </button>
        </div>
      </div>
    );
  }

  return (
    <div className="privacy-view p-4 sm:p-6 max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
      >
        <ArrowLeft size={14} /> Back to Settings
      </button>

      <div className="space-y-1">
        <div className="flex items-center gap-2 text-accent mb-2">
            <MessageSquare size={20} strokeWidth={1.6} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Feedback</h1>
      </div>
      {tabs}

      {error && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-[13px] text-red-700 dark:text-red-300">
            {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Section icon={Bug} title="Category">
            <div className="grid gap-3 sm:grid-cols-2">
                {categoryOptions.map((option) => {
                    const Icon = option.icon;
                    const selected = category === option.value;
                    return (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => setCategory(option.value)}
                            className={`text-left rounded-xl border px-4 py-3 transition-colors ${selected
                                ? 'border-zinc-900 dark:border-white bg-zinc-50 dark:bg-white/[0.04]'
                                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-white/[0.02] hover:border-zinc-400 dark:hover:border-zinc-600'
                            }`}
                        >
                            <div className="flex items-center gap-2.5">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${selected ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'}`}>
                                    <Icon size={15} strokeWidth={1.8} />
                                </div>
                                <div className="min-w-0">
                                    <div className="text-[13px] font-semibold text-zinc-900 dark:text-white">{option.label}</div>
                                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">{option.description}</div>
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>
        </Section>

        <Section icon={Lightbulb} title="Severity">
            <div className="flex items-center justify-between gap-4">
                <span className="text-[13px] font-semibold text-zinc-900 dark:text-white">{severityLabels[severity]}</span>
            </div>
            <input
                type="range"
                min="1"
                max="5"
                value={severity}
                onChange={(e) => setSeverity(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-white"
                aria-label="Severity"
            />
            <div className="flex justify-between text-xs font-medium text-zinc-400 dark:text-zinc-500">
                <span>Low</span>
                <span>Critical</span>
            </div>
        </Section>

        <Section icon={Send} title="Details">
            <div>
                <FieldLabel>Feedback details</FieldLabel>
                <textarea
                    value={details}
                    maxLength={MAX_FEEDBACK_DETAILS_LENGTH}
                    onChange={(e) => { setDetails(e.target.value); if (detailsError) setDetailsError(null); }}
                    placeholder="Tell us exactly what happened, what you expected, and any steps to reproduce it…"
                    className={`w-full min-h-[160px] rounded-xl border ${detailsError ? 'border-red-400 dark:border-red-600' : 'border-zinc-200 dark:border-zinc-800'} bg-white dark:bg-white/[0.03] px-4 py-3 text-[13px] text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-accent/60 resize-y`}
                    required
                />
                {detailsError && (
                    <p className="mt-2 text-[12px] text-red-600 dark:text-red-400 leading-snug">{detailsError}</p>
                )}
            </div>
        </Section>

        <Section icon={Paperclip} title="Attachments (optional)">
            <div className="space-y-3">
                <FieldLabel>Screenshots only (JPEG, PNG, or WebP) - max 2 MB each, 4 MB total</FieldLabel>
                {attachments.length > 0 && (
                    <div className="space-y-2">
                        {attachments.map((file, index) => (
                            <div key={`${file.name}-${file.size}-${file.lastModified}-${index}`} className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-white/[0.03] px-4 py-3">
                                <Paperclip size={14} className="shrink-0 text-zinc-400" />
                                <span className="text-[13px] text-zinc-700 dark:text-zinc-300 truncate flex-1">{file.name}</span>
                                <span className="text-[11px] text-zinc-400 shrink-0">{(file.size / 1024).toFixed(0)} KB</span>
                                <button
                                    type="button"
                                    disabled={isOptimisingAttachments}
                                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== index))}
                                    className="shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
                                    aria-label={`Remove ${file.name}`}
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
                {attachmentTooBig && (
                    <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 px-4 py-3 text-[13px] text-zinc-500 space-y-1">
                        <p>Only JPEG, PNG, or WebP screenshots are allowed. Images are compressed automatically; each must be no more than 2 MB and all screenshots together no more than 4 MB.</p>
                        <button type="button" onClick={() => setAttachmentTooBig(false)} className="text-xs underline underline-offset-2 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors">Dismiss</button>
                    </div>
                )}
                {isOptimisingAttachments && <p className="text-xs text-zinc-500">Optimising screenshots…</p>}
                {attachments.length < 5 && (
                    <label className="flex items-center gap-2 cursor-pointer rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 px-4 py-3 text-[13px] text-zinc-500 hover:border-zinc-400 dark:hover:border-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors">
                        <Paperclip size={14} className="shrink-0" />
                        <span>{attachments.length > 0 ? 'Add more files…' : 'Choose files…'}</span>
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            disabled={isOptimisingAttachments}
                            className="sr-only"
                            onChange={async (e) => {
                                const selected = Array.from(e.target.files || []);
                                const validFiles = [];
                                let hasTooBig = false;
                                let totalBytes = attachments.reduce((total, file) => total + file.size, 0);
                                let totalFiles = attachments.length;
                                setAttachmentTooBig(false);
                                setIsOptimisingAttachments(true);
                                try {
                                    for (const file of selected) {
                                        if (!SCREENSHOT_TYPES.has(file.type) || totalFiles >= 5) {
                                            hasTooBig = true;
                                            continue;
                                        }
                                        try {
                                            const screenshot = await compressScreenshot(file);
                                            if (totalBytes + screenshot.size > MAX_FEEDBACK_ATTACHMENT_BYTES) {
                                                hasTooBig = true;
                                                continue;
                                            }
                                            validFiles.push(screenshot);
                                            totalBytes += screenshot.size;
                                            totalFiles += 1;
                                        } catch {
                                            hasTooBig = true;
                                        }
                                    }
                                } finally {
                                    setIsOptimisingAttachments(false);
                                }
                                if (hasTooBig) setAttachmentTooBig(true);
                                if (validFiles.length > 0) {
                                    setAttachments((prev) => [...prev, ...validFiles]);
                                }
                                e.target.value = '';
                            }}
                        />
                    </label>
                )}
            </div>
        </Section>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <button type="button" onClick={onBack} className={buttonQuiet}>
                Cancel
            </button>
            <button type="submit" disabled={isSubmitting || isOptimisingAttachments} className={buttonPrimary}>
                {isSubmitting ? 'Submitting…' : <><Send size={14} /> Submit feedback</>}
            </button>
        </div>
      </form>
    </div>
  );
};

export default FeedbackView;
