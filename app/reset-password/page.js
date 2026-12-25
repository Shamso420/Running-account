'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';
import { useLang, LanguageToggle } from '../../lib/i18n';

// The "forgot password" email links here. Supabase signs the person in with a
// short-lived recovery session, and this page lets them pick a new password.
export default function ResetPasswordPage() {
  const router = useRouter();
  const { t } = useLang();
  const [state, setState] = useState('checking'); // checking | ready | invalid | done
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let settled = false;
    const markReady = () => { settled = true; setState('ready'); };

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (session && event === 'SIGNED_IN')) markReady();
    });

    (async () => {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get('token_hash');
      const code = params.get('code');
      if (tokenHash) {
        const { error: otpError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
        if (!otpError) markReady();
      } else if (code) {
        const { error: codeError } = await supabase.auth.exchangeCodeForSession(code);
        if (!codeError) markReady();
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) markReady();
    })();

    const timer = setTimeout(() => { if (!settled) setState('invalid'); }, 4000);
    return () => { clearTimeout(timer); sub.subscription.unsubscribe(); };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError(t('reset.mismatch')); return; }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    setState('done');
    setTimeout(() => router.replace('/dashboard'), 1500);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, position: 'relative' }}>
      <div style={{ position: 'absolute', top: 18, insetInlineEnd: 18 }}>
        <LanguageToggle />
      </div>
      <div style={{ width: '100%', maxWidth: 380 }}>
        <h1 style={{ fontSize: 28, textAlign: 'center', marginBottom: 28 }}>The Running Account</h1>
        <h2 style={{ fontSize: 18, marginBottom: 16 }}>{t('reset.title')}</h2>

        {state === 'checking' && <p style={{ color: 'var(--slate)', fontSize: 14 }}>{t('reset.waiting')}</p>}

        {state === 'invalid' && (
          <>
            <p style={{ color: 'var(--coral)', fontSize: 14, lineHeight: 1.5 }}>{t('reset.invalid')}</p>
            <Link href="/login?mode=reset" style={{ color: 'var(--gold)', fontSize: 14, fontWeight: 600 }}>{t('login.forgot')}</Link>
          </>
        )}

        {state === 'done' && <p style={{ color: 'var(--green)', fontSize: 14 }}>{t('reset.done')}</p>}

        {state === 'ready' && (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ fontSize: 12, color: 'var(--slate)', fontWeight: 500 }}>
              {t('reset.new')}
              <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ marginTop: 6 }} />
            </label>
            <label style={{ fontSize: 12, color: 'var(--slate)', fontWeight: 500 }}>
              {t('reset.confirm')}
              <input type="password" required minLength={6} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={{ marginTop: 6 }} />
            </label>
            {error && <div style={{ color: 'var(--coral)', fontSize: 13 }}>{error}</div>}
            <button type="submit" disabled={busy} style={{ marginTop: 6, padding: 12, border: 'none', borderRadius: 4, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600, opacity: busy ? 0.6 : 1 }}>
              {busy ? t('login.wait') : t('reset.submit')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
