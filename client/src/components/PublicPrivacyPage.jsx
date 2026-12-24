import React from 'react';
import PrivacyView from './PrivacyView';
import './landing/privacy.css';

const PublicPrivacyPage = () => (
    <div className="lp lp-privacy">
        <header className="lp-header">
                <div className="lp-wrap flex h-16 items-center justify-between gap-4">
                    <a href="/" className="flex items-center gap-2.5" aria-label="Synchron home">
                        <img src="/synchron-ring-warm-vector.svg" alt="" className="h-7 w-7 rounded-lg" />
                        <span className="text-[17px] font-semibold tracking-tight">Synchron</span>
                    </a>
                    <a href="/" className="lp-privacy-home">
                        Back home
                    </a>
                </div>
        </header>

            <main className="lp-privacy-main">
                <PrivacyView publicOnly />
            </main>

            <footer className="lp-wrap lp-privacy-footer">
                    <span>© Synchron {new Date().getFullYear()}</span>
                    <nav aria-label="Footer">
                        <a href="/">Home</a>
                        <a href="/privacy">Privacy</a>
                        <a href="https://student.sbhs.net.au" target="_blank" rel="noopener noreferrer">SBHS portal</a>
                    </nav>
            </footer>
    </div>
);

export default PublicPrivacyPage;
