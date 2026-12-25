'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useLang } from '../lib/i18n';

// Lets the account owner delete their own account and all of its data.
// The password is checked again first, then the delete_my_account database
// function (supabase/migrations/20261225b_delete_my_account_admin_check.sql)
// checks the Admin PIN on shared accounts and removes the rows and the sign-in.
export default function DeleteAccountDialog({ email, shared, onClose, onDeleted }) {
  const { t } = useLang();
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const ready = password.length > 0 && (!shared || pin.trim().length > 0) && word.trim().toUpperCase() === t('del.confirmWord');

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) { setBusy(false); setError(t('del.wrongPassword')); return; }
    // The database checks the Admin PIN itself on shared accounts.
    const { error: rpcError } = await supabase.rpc('delete_my_account', { p_admin_pin: shared ? pin.trim() : null });
    if (rpcError) {
      setBusy(false);
      if (/admin_pin/.test(rpcError.message || '')) { setError(t('del.wrongPin')); return; }
      const missing = /function|does not exist|not find/i.test(rpcError.message || '');
      setError(missing ? t('del.notReady') : rpcError.message);
      return;
    }
    await supabase.auth.signOut().catch(() => {});
    onDeleted();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={() => { if (!busy) onClose(); }} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} />
      <form
        onSubmit={submit}
        role="dialog"
        aria-label={t('del.title')}
        style={{ position: 'relative', width: '100%', maxWidth: 400, background: 'var(--card)', border: '1px solid var(--paper-line)', borderRadius: 20, padding: 22, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}
      >
        <h3 style={{ fontSize: 18, margin: '0 0 8px', color: 'var(--coral)' }}>{t('del.title')}</h3>
        <p style={{ color: 'var(--ink)', fontSize: 13.5, lineHeight: 1.55, margin: '0 0 8px' }}>{t('del.body')}</p>
        {shared && <p style={{ color: 'var(--slate)', fontSize: 13, lineHeight: 1.5, margin: '0 0 8px' }}>{t('del.shared')}</p>}

        <label style={{ display: 'block', fontSize: 12, color: 'var(--slate)', fontWeight: 500, marginTop: 12 }}>
          {t('del.password')}
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ marginTop: 6 }} />
        </label>
        {shared && (
          <label style={{ display: 'block', fontSize: 12, color: 'var(--slate)', fontWeight: 500, marginTop: 12 }}>
            {t('del.adminPin')}
            <input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} style={{ marginTop: 6 }} />
          </label>
        )}
        <label style={{ display: 'block', fontSize: 12, color: 'var(--slate)', fontWeight: 500, marginTop: 12 }}>
          {t('del.type')}
          <input value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" style={{ marginTop: 6 }} />
        </label>

        {error && <div style={{ color: 'var(--coral)', fontSize: 13, marginTop: 10 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button type="button" onClick={onClose} disabled={busy} style={{ flex: 1, padding: 11, borderRadius: 4, border: '1px solid var(--paper-line)', background: 'transparent', color: 'var(--ink)', fontWeight: 600 }}>
            {t('del.cancel')}
          </button>
          <button type="submit" disabled={!ready || busy} style={{ flex: 1, padding: 11, borderRadius: 4, border: 'none', background: 'var(--coral)', color: '#fff', fontWeight: 600, opacity: !ready || busy ? 0.5 : 1 }}>
            {busy ? t('del.working') : t('del.submit')}
          </button>
        </div>
      </form>
    </div>
  );
}
