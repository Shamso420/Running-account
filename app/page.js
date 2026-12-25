'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';

import { useLang, LanguageToggle } from '../lib/i18n';
import { CONTACT_WHATSAPP, waLink } from '../lib/whatsapp';

// Sample rows for the hero card. Amounts are in USD; LBP is shown next to them.
const SAMPLE = [
  { key: 'demo.row1', status: 'overdue', usd: 45, delay: 0 },
  { key: 'demo.row2', status: 'partial', usd: 150, delay: 450 },
  { key: 'demo.row3', status: 'due', usd: 20, delay: 900 },
  { key: 'demo.row4', status: 'overdue', usd: 18, delay: 1350 },
];
const SAMPLE_TOTAL = SAMPLE.reduce((s, r) => s + r.usd, 0);
const TICKER_KEYS = ['ticker.1', 'ticker.2', 'ticker.3', 'ticker.4', 'ticker.5'];

function fmtUsd(v) {
  return '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function Home() {
  const router = useRouter();
  const { t, lang } = useLang();
  const [session, setSession] = useState(undefined); // undefined = checking, null = show landing
  const [cycle, setCycle] = useState(0);
  const [today, setToday] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace('/dashboard');
      else setSession(null);
    });
  }, [router]);

  useEffect(() => {
    setToday(new Date().toLocaleDateString(lang === 'ar' ? 'ar-LB' : 'en-US', { day: '2-digit', month: 'short', year: 'numeric' }));
  }, [lang]);

  useEffect(() => {
    if (session !== null) return undefined; // only run landing effects once we know we're showing it

    // Replay the hero card's rows every few seconds.
    const interval = setInterval(() => setCycle((c) => c + 1), 7000);

    const targets = document.querySelectorAll('.reveal, .reveal-stagger');
    let io;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('in');
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
      );
      targets.forEach((el) => io.observe(el));
    } else {
      targets.forEach((el) => el.classList.add('in'));
    }

    return () => {
      clearInterval(interval);
      if (io) io.disconnect();
    };
  }, [session]);

  if (session === undefined) {
    return <div style={{ minHeight: '100vh', background: 'var(--paper)' }} />;
  }

  return (
    <>
      <style>{`
        .lp * { box-sizing: border-box; }
        .lp { overflow-x: hidden; }
        .lp .mono { font-family: 'IBM Plex Mono', monospace; }
        .lp .topbar { height: 4px; background: linear-gradient(90deg, var(--green), var(--gold), var(--coral), var(--blue)); position: relative; z-index: 5; }

        .lp .stage {
          position: relative;
          background: radial-gradient(120% 140% at 50% -10%, #24374a 0%, var(--paper) 55%, #14202b 100%);
          color: var(--ink); overflow: hidden; min-height: 92vh; display: flex; flex-direction: column;
        }
        .lp .stage-grid {
          position: absolute; inset: -10% -10% -10% -10%;
          background-image: repeating-linear-gradient(0deg, rgba(247,244,236,0.05) 0px, rgba(247,244,236,0.05) 1px, transparent 1px, transparent 46px);
          animation: gridDrift 22s linear infinite; pointer-events: none;
        }
        @keyframes gridDrift { from { transform: translateY(0); } to { transform: translateY(46px); } }
        .lp .stage-glow {
          position: absolute; width: 620px; height: 620px; border-radius: 50%;
          background: radial-gradient(circle, rgba(229,169,61,0.18) 0%, rgba(229,169,61,0) 70%);
          top: -220px; right: -120px; pointer-events: none; animation: glowFloat 12s ease-in-out infinite;
        }
        @keyframes glowFloat { 0%,100% { transform: translate(0,0); } 50% { transform: translate(-30px, 40px); } }
        .lp .stage-vignette {
          position: absolute; inset: 0; pointer-events: none;
          background: radial-gradient(120% 100% at 50% 20%, transparent 40%, rgba(10,16,22,0.55) 100%);
        }

        .lp header.site {
          position: relative; z-index: 3; display: flex; align-items: center; justify-content: space-between;
          max-width: 1080px; margin: 0 auto; padding: 22px 24px 0; width: 100%;
        }
        .lp .brandmark { display: flex; align-items: baseline; gap: 10px; }
        .lp .brandmark .name { font-size: 18px; font-weight: 600; color: var(--ink); }
        .lp .brandmark .tag { font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--gold); font-family: 'IBM Plex Mono', monospace; }
        .lp .navlinks { display: flex; gap: 22px; align-items: center; }
        .lp .navlinks a { color: var(--ink); text-decoration: none; font-size: 14px; font-weight: 500; opacity: 0.85; }
        .lp .btn { display: inline-block; padding: 10px 18px; border-radius: 4px; font-weight: 600; font-size: 14px; text-decoration: none; border: 1px solid transparent; cursor: pointer; }
        .lp .btn-primary { background: var(--gold); color: #0B1220; }
        .lp .btn-ghost { background: transparent; color: var(--ink); border-color: rgba(231,236,243,0.3); }

        .lp .ticker { position: relative; z-index: 3; border-top: 1px solid rgba(247,244,236,0.12); border-bottom: 1px solid rgba(247,244,236,0.12); overflow: hidden; white-space: nowrap; margin-top: 26px; }
        .lp .ticker-track { display: inline-flex; gap: 48px; padding: 9px 0; animation: tickerScroll 26s linear infinite; font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: #B9C2CB; letter-spacing: 0.03em; }
        .lp .ticker-track span.up { color: var(--green); }
        .lp .ticker-track span.down { color: var(--coral); }
        @keyframes tickerScroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }

        .lp .hero { position: relative; z-index: 3; max-width: 1080px; margin: 0 auto; padding: 56px 24px 60px; flex: 1; display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 56px; align-items: center; }
        .lp .eyebrow { font-family: 'IBM Plex Mono', monospace; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--gold); margin-bottom: 14px; opacity: 0; animation: fadeUp 0.7s ease forwards; animation-delay: 0.1s; }
        .lp .hero h1 { font-size: 50px; line-height: 1.08; font-weight: 700; letter-spacing: -0.01em; color: var(--ink); margin: 0; }
        .lp .hero h1 .line { display: block; overflow: hidden; }
        .lp .hero h1 .line span { display: inline-block; opacity: 0; transform: translateY(100%); animation: lineUp 0.75s cubic-bezier(.22,1,.36,1) forwards; }
        .lp .hero h1 .line:nth-child(1) span { animation-delay: 0.25s; }
        .lp .hero h1 .line:nth-child(2) span { animation-delay: 0.42s; }
        @keyframes lineUp { to { opacity: 1; transform: translateY(0); } }
        .lp .hero p.sub { font-size: 16px; color: #B9C2CB; line-height: 1.55; margin: 20px 0 30px; max-width: 440px; opacity: 0; animation: fadeUp 0.8s ease forwards; animation-delay: 0.75s; }
        .lp .hero .ctas { display: flex; gap: 12px; flex-wrap: wrap; opacity: 0; animation: fadeUp 0.8s ease forwards; animation-delay: 0.95s; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }

        .lp .ledger-card { background: var(--card); border: 1px solid var(--paper-line); border-radius: 6px; padding: 22px 22px 18px; position: relative; overflow: hidden; box-shadow: 0 1px 0 var(--paper-line), 0 30px 60px -22px rgba(0,0,0,0.55); opacity: 0; transform: translateY(24px) scale(0.98); animation: cardIn 0.9s cubic-bezier(.22,1,.36,1) forwards; animation-delay: 0.55s; }
        @keyframes cardIn { to { opacity: 1; transform: translateY(0) scale(1); } }
        .lp .ledger-card::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 4px; background: linear-gradient(90deg, var(--green), var(--gold), var(--coral), var(--blue)); }
        .lp .ledger-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 14px; padding-top: 6px; }
        .lp .ledger-head .title { font-family: 'Space Grotesk', sans-serif; font-size: 15px; font-weight: 600; }
        .lp .ledger-head .date { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--slate); }
        .lp .ledger-rows { min-height: 168px; }
        .lp .ledger-row { display: grid; grid-template-columns: 78px 1fr auto; gap: 10px; align-items: baseline; padding: 7px 0; border-bottom: 1px dashed var(--paper-line); font-size: 13px; opacity: 0; transform: translateY(4px); animation: rowIn 0.45s ease forwards; }
        .lp .ledger-row .tag { font-family: 'IBM Plex Mono', monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; padding: 2px 6px; border-radius: 3px; width: fit-content; }
        .lp .ledger-row .cat { color: var(--ink); }
        .lp .ledger-row .amt { font-family: 'IBM Plex Mono', monospace; font-weight: 500; white-space: nowrap; }
        .lp .tag.income { color: var(--green); background: rgba(63,110,82,0.1); }
        .lp .tag.expense { color: var(--coral); background: rgba(176,70,63,0.1); }
        .lp .tag.invest { color: var(--gold); background: rgba(184,137,76,0.12); }
        .lp .tag.profit { color: var(--blue); background: rgba(76,122,158,0.1); }
        .lp .tag.overdue { color: var(--coral); background: rgba(229,83,75,0.12); }
        .lp .tag.partial { color: var(--gold); background: rgba(229,169,61,0.14); }
        .lp .tag.due { color: var(--blue); background: rgba(61,139,253,0.12); }
        .lp .btn-wa { background: #1FAF5A; color: #fff; }
        .lp .ticker-track span.dot { color: var(--gold); }
        html[lang="ar"] .lp .eyebrow, html[lang="ar"] .lp .section-label, html[lang="ar"] .lp .brandmark .tag,
        html[lang="ar"] .lp .ticker-track, html[lang="ar"] .lp .ledger-row .tag, html[lang="ar"] .lp .ledger-total .label {
          font-family: 'IBM Plex Sans Arabic', sans-serif; letter-spacing: 0; text-transform: none;
        }
        html[lang="ar"] .lp .hero h1 { line-height: 1.3; }
        html[dir="rtl"] .lp .ticker-track { animation-direction: reverse; }
        @keyframes rowIn { to { opacity: 1; transform: translateY(0); } }

        .lp .ledger-total { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--paper-line); display: flex; justify-content: space-between; align-items: baseline; }
        .lp .ledger-total .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--slate); }
        .lp .ledger-total .value { font-family: 'IBM Plex Mono', monospace; font-size: 20px; font-weight: 600; color: var(--green); transition: color 0.3s; }
        .lp .ledger-total .value.neg { color: var(--coral); }
        .lp .ledger-total .sub-value { font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: var(--slate); margin-left: 8px; }

        .lp .reveal { opacity: 0; transform: translateY(28px); transition: opacity 0.8s cubic-bezier(.22,1,.36,1), transform 0.8s cubic-bezier(.22,1,.36,1); }
        .lp .reveal.in { opacity: 1; transform: translateY(0); }
        .lp .reveal-stagger > * { opacity: 0; transform: translateY(20px); transition: opacity 0.6s ease, transform 0.6s ease; }
        .lp .reveal-stagger.in > * { opacity: 1; transform: translateY(0); }
        .lp .reveal-stagger.in > *:nth-child(1) { transition-delay: 0s; }
        .lp .reveal-stagger.in > *:nth-child(2) { transition-delay: 0.1s; }
        .lp .reveal-stagger.in > *:nth-child(3) { transition-delay: 0.2s; }
        .lp .reveal-stagger.in > *:nth-child(4) { transition-delay: 0.3s; }

        @media (prefers-reduced-motion: reduce) {
          .lp .stage-grid, .lp .ticker-track { animation: none !important; }
          .lp .hero h1 .line span, .lp .eyebrow, .lp .hero p.sub, .lp .hero .ctas, .lp .ledger-card, .lp .ledger-row { animation: none !important; opacity: 1 !important; transform: none !important; }
          .lp .reveal, .lp .reveal-stagger, .lp .reveal-stagger > * { opacity: 1 !important; transform: none !important; transition: none !important; }
        }

        .lp section { max-width: 1080px; margin: 0 auto; padding: 54px 24px; }
        .lp section.divider { border-top: 1px solid var(--paper-line); }
        .lp .section-label { font-family: 'IBM Plex Mono', monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--gold); margin-bottom: 10px; }
        .lp .why { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 48px; align-items: start; }
        .lp .why h2 { font-size: 28px; font-weight: 600; line-height: 1.2; margin: 0; }
        .lp .why p { color: var(--slate); font-size: 15px; line-height: 1.65; margin-top: 14px; }

        .lp .tracks-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 26px; }
        .lp .track-card { background: var(--card); border: 1px solid var(--paper-line); border-radius: 5px; padding: 18px; border-top: 3px solid var(--ink); }
        .lp .track-card.income { border-top-color: var(--green); }
        .lp .track-card.expense { border-top-color: var(--coral); }
        .lp .track-card.invest { border-top-color: var(--gold); }
        .lp .track-card.profit { border-top-color: var(--blue); }
        .lp .track-card .k { font-family: 'Space Grotesk', sans-serif; font-weight: 600; font-size: 17px; margin-bottom: 6px; }
        .lp .track-card .d { color: var(--slate); font-size: 13px; line-height: 1.5; }

        .lp .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; margin-top: 30px; }
        .lp .step .num { font-family: 'IBM Plex Mono', monospace; font-size: 12px; color: var(--gold); border: 1px solid var(--paper-line); border-radius: 20px; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; margin-bottom: 14px; }
        .lp .step h3 { font-size: 17px; font-weight: 600; margin-bottom: 8px; }
        .lp .step p { color: var(--slate); font-size: 14px; line-height: 1.55; margin: 0; }

        .lp .cta-band { background: var(--ink); color: var(--paper); border-radius: 6px; padding: 44px 40px; display: flex; justify-content: space-between; align-items: center; gap: 24px; flex-wrap: wrap; }
        .lp .cta-band h2 { font-size: 24px; color: var(--paper); font-weight: 600; margin: 0; }
        .lp .cta-band p { color: #3A4658; font-size: 14px; margin-top: 8px; }
        .lp .cta-band .btn-primary { background: var(--gold); color: #0B1220; }

        .lp footer { max-width: 1080px; margin: 0 auto; padding: 28px 24px 44px; display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; color: var(--slate); font-size: 12px; border-top: 1px solid var(--paper-line); }

        @media (max-width: 820px) {
          .lp .stage { min-height: unset; }
          .lp .hero { grid-template-columns: 1fr; padding-top: 30px; }
          .lp .hero h1 { font-size: 34px; }
          .lp .why { grid-template-columns: 1fr; }
          .lp .tracks-grid { grid-template-columns: repeat(2, 1fr); }
          .lp .steps { grid-template-columns: 1fr; }
          .lp .navlinks a:not(.btn) { display: none; }
          .lp .ticker { margin-top: 18px; }
        }
      `}</style>

      <div className="lp">
        <div className="topbar" />
        <div className="stage">
          <div className="stage-grid" />
          <div className="stage-glow" />
          <div className="stage-vignette" />

          <header className="site">
            <div className="brandmark">
              <span className="name">The Running Account</span>
              <span className="tag">by a1nnovate</span>
            </div>
            <nav className="navlinks">
              <a href="#how">{t('nav.how')}</a>
              <a href="#track">{t('nav.features')}</a>
              <LanguageToggle />
              <Link className="btn btn-ghost" href="/login">{t('nav.login')}</Link>
            </nav>
          </header>

          <div className="ticker" aria-hidden="true">
            <div className="ticker-track">
              {[...TICKER_KEYS, ...TICKER_KEYS].map((k, i) => (
                <span key={i}><span className="dot">●</span> {t(k)}</span>
              ))}
            </div>
          </div>

          <section className="hero">
            <div>
              <div className="eyebrow">{t('hero.eyebrow')}</div>
              <h1 key={lang}>
                <span className="line"><span>{t('hero.line1')}</span></span>
                <span className="line"><span>{t('hero.line2')}</span></span>
              </h1>
              <p className="sub">{t('hero.sub')}</p>
              <div className="ctas">
                <Link className="btn btn-primary" href="/login?mode=signup">{t('cta.signup')}</Link>
                <Link className="btn btn-ghost" href="/login">{t('cta.login')}</Link>
                {CONTACT_WHATSAPP && (
                  <a className="btn btn-wa" href={waLink(CONTACT_WHATSAPP)} target="_blank" rel="noopener noreferrer">{t('cta.whatsapp')}</a>
                )}
              </div>
            </div>

            <div className="ledger-card">
              <div className="ledger-head">
                <span className="title">{t('demo.title')}</span>
                <span className="date mono">{today}</span>
              </div>
              <div className="ledger-rows" key={cycle}>
                {SAMPLE.map((row) => (
                  <div key={row.key} className="ledger-row" style={{ animationDelay: `${row.delay}ms` }}>
                    <span className={`tag ${row.status}`}>{t(`demo.${row.status}`)}</span>
                    <span className="cat">{t(row.key)}</span>
                    <span className="amt" style={{ color: row.status === 'overdue' ? 'var(--coral)' : 'var(--ink)' }}>{fmtUsd(row.usd)}</span>
                  </div>
                ))}
              </div>
              <div className="ledger-total">
                <span className="label">{t('demo.total')}</span>
                <span className="value" style={{ color: 'var(--gold)' }}>{fmtUsd(SAMPLE_TOTAL)}</span>
              </div>
            </div>
          </section>
        </div>

        <section className="divider why reveal">
          <div>
            <div className="section-label">{t('why.label')}</div>
            <h2>{t('why.title')}</h2>
          </div>
          <p>{t('why.body')}</p>
        </section>

        <section className="divider" id="track">
          <div className="section-label reveal">{t('feat.label')}</div>
          <h2 className="reveal" style={{ fontSize: 28, fontWeight: 600 }}>{t('feat.title')}</h2>
          <div className="tracks-grid reveal-stagger">
            <div className="track-card expense">
              <div className="k" style={{ color: 'var(--coral)' }}>{t('feat.debts.k')}</div>
              <div className="d">{t('feat.debts.d')}</div>
            </div>
            <div className="track-card profit">
              <div className="k" style={{ color: 'var(--blue)' }}>{t('feat.invoices.k')}</div>
              <div className="d">{t('feat.invoices.d')}</div>
            </div>
            <div className="track-card income">
              <div className="k" style={{ color: 'var(--green)' }}>{t('feat.staff.k')}</div>
              <div className="d">{t('feat.staff.d')}</div>
            </div>
            <div className="track-card invest">
              <div className="k" style={{ color: 'var(--gold)' }}>{t('feat.stock.k')}</div>
              <div className="d">{t('feat.stock.d')}</div>
            </div>
          </div>
        </section>

        <section className="divider" id="how">
          <div className="section-label reveal">{t('how.label')}</div>
          <h2 className="reveal" style={{ fontSize: 28, fontWeight: 600 }}>{t('how.title')}</h2>
          <div className="steps reveal-stagger">
            {[1, 2, 3].map((n) => (
              <div className="step" key={n}>
                <div className="num">0{n}</div>
                <h3>{t(`how.${n}.t`)}</h3>
                <p>{t(`how.${n}.d`)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="divider reveal">
          <div className="cta-band">
            <div>
              <h2>{t('band.title')}</h2>
              <p>{t('band.sub')}</p>
            </div>
            <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Link className="btn btn-primary" href="/login?mode=signup">{t('cta.signup')}</Link>
              {CONTACT_WHATSAPP && (
                <a className="btn btn-wa" href={waLink(CONTACT_WHATSAPP)} target="_blank" rel="noopener noreferrer">{t('cta.whatsapp')}</a>
              )}
            </span>
          </div>
        </section>

        <footer>
          <span>The Running Account · a1nnovate</span>
          <span style={{ display: 'flex', gap: 16 }}>
            <Link href="/privacy" style={{ color: 'var(--slate)' }}>{t('footer.privacy')}</Link>
            <Link href="/terms" style={{ color: 'var(--slate)' }}>{t('footer.terms')}</Link>
            <Link href="/cookies" style={{ color: 'var(--slate)' }}>{t('footer.cookies')}</Link>
          </span>
          <span>{t('footer.prices')}</span>
        </footer>
      </div>
    </>
  );
}
