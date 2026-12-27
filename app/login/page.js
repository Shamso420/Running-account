'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';
import { USERNAME_MAX, validateUsername } from '../../lib/username';
import { useLang, LanguageToggle } from '../../lib/i18n';

// Only same-site paths, so a link can't send people elsewhere after login.
function nextPath() {
  if (typeof window === 'undefined') return '/dashboard';
  const next = new URLSearchParams(window.location.search).get('next') || '';
  return /^\/(join|dashboard)(\?|$)/.test(next) ? next : '/dashboard';
}

export default function LoginPage() {
  const router = useRouter();
  const { t } = useLang();
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'reset'
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace(nextPath());
    });
    // "Create an account" links open this page with ?mode=signup.
    const wanted = new URLSearchParams(window.location.search).get('mode');
    if (wanted === 'signup' || wanted === 'reset') setMode(wanted);
  }, [router]);

  const switchMode = (next) => { setMode(next); setError(''); setInfo(''); };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'reset') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setInfo(t('login.reset.sent'));
      } else if (mode === 'signup') {
        const name = username.trim();
        if (name) {
          const problem = validateUsername(name);
          if (problem) throw new Error(problem);
        }
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + nextPath(), ...(name ? { data: { username: name } } : {}) },
        });
        if (signUpError) throw signUpError;
        setInfo(t('login.created'));
        setMode('login');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        router.replace(nextPath());
      }
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const tabStyle = (active) => ({
    flex: 1, padding: 10, border: 'none', background: active ? 'var(--ink)' : 'transparent',
    color: active ? 'var(--paper)' : 'var(--slate)', fontWeight: 600,
  });
  const linkButton = { background: 'none', border: 'none', padding: 0, color: 'var(--gold)', fontSize: 13, fontWeight: 600, cursor: 'pointer' };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, position: 'relative' }}>
      <div style={{ position: 'absolute', top: 18, insetInlineEnd: 18 }}>
        <LanguageToggle />
      </div>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <Link href="/" style={{ display: 'block', textDecoration: 'none', color: 'var(--ink)' }}>
          <h1 style={{ fontSize: 28, textAlign: 'center', marginBottom: 28 }}>The Running Account</h1>
        </Link>

        {mode === 'reset' ? (
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ fontSize: 18, marginBottom: 6 }}>{t('login.reset.title')}</h2>
            <p style={{ color: 'var(--slate)', fontSize: 13, lineHeight: 1.5, margin: 0 }}>{t('login.reset.sub')}</p>
          </div>
        ) : (
          <div style={{ display: 'flex', border: '1px solid var(--paper-line)', borderRadius: 4, overflow: 'hidden', marginBottom: 20 }}>
            <button type="button" onClick={() => switchMode('login')} style={tabStyle(mode === 'login')}>{t('login.tab.login')}</button>
            <button type="button" onClick={() => switchMode('signup')} style={tabStyle(mode === 'signup')}>{t('login.tab.signup')}</button>
          </div>
        )}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'signup' && (
            <label style={{ fontSize: 12, color: 'var(--slate)', fontWeight: 500 }}>
              {t('login.username')} <span style={{ fontWeight: 400 }}>{t('login.username.hint')}</span>
              <input type="text" maxLength={USERNAME_MAX} value={username} onChange={(e) => setUsername(e.target.value)} style={{ marginTop: 6 }} />
            </label>
          )}
          <label style={{ fontSize: 12, color: 'var(--slate)', fontWeight: 500 }}>
            {t('login.email')}
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={{ marginTop: 6 }} />
          </label>
          {mode !== 'reset' && (
            <label style={{ fontSize: 12, color: 'var(--slate)', fontWeight: 500 }}>
              {t('login.password')}
              <input type="password" required minLength={6} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password} onChange={(e) => setPassword(e.target.value)} style={{ marginTop: 6 }} />
            </label>
          )}
          {mode === 'login' && (
            <div style={{ marginTop: -4, textAlign: 'end' }}>
              <button type="button" onClick={() => switchMode('reset')} style={linkButton}>{t('login.forgot')}</button>
            </div>
          )}

          {error && <div style={{ color: 'var(--coral)', fontSize: 13 }}>{error}</div>}
          {info && <div style={{ color: 'var(--green)', fontSize: 13 }}>{info}</div>}

          <button
            type="submit"
            disabled={busy}
            style={{ marginTop: 6, padding: 12, border: 'none', borderRadius: 4, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600, opacity: busy ? 0.6 : 1 }}
          >
            {busy ? t('login.wait') : mode === 'signup' ? t('login.submit.signup') : mode === 'reset' ? t('login.reset.submit') : t('login.submit.login')}
          </button>
          {mode === 'reset' && (
            <button type="button" onClick={() => switchMode('login')} style={{ ...linkButton, alignSelf: 'center' }}>{t('login.reset.back')}</button>
          )}
        </form>

        <p style={{ fontSize: 12, color: 'var(--slate)', textAlign: 'center', marginTop: 20 }}>
          {t('login.footnote')}
        </p>

        <p style={{ fontSize: 12, color: 'var(--slate)', textAlign: 'center', marginTop: 12, display: 'flex', gap: 14, justifyContent: 'center' }}>
          <a href="/privacy" style={{ color: 'var(--slate)' }}>{t('footer.privacy')}</a>
          <a href="/terms" style={{ color: 'var(--slate)' }}>{t('footer.terms')}</a>
          <a href="/cookies" style={{ color: 'var(--slate)' }}>{t('footer.cookies')}</a>
        </p>
      </div>
    </div>
  );
}
