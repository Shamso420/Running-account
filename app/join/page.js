'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';
import { businessError, roleLabel, writeStored, ACTIVE_BUSINESS_KEY, ACTIVE_BRANCH_KEY } from '../../lib/business';

// Opened from an invite link: /join?code=...
// Not signed in: go to sign up or log in first, then come back here.
export default function JoinPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [state, setState] = useState('loading'); // loading | ready | error
  const [info, setInfo] = useState(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('code') || '';
    setCode(c);
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) {
        router.replace(`/login?mode=signup&next=${encodeURIComponent(`/join?code=${c}`)}`);
        return;
      }
      setEmail(sess.session.user.email || '');
      const { data, error: err } = await supabase.rpc('invite_info', { p_token: c });
      if (err || !data || data.length === 0) { setError(businessError('invite_not_found')); setState('error'); return; }
      setInfo(data[0]);
      setState('ready');
    })();
  }, [router]);

  const accept = async () => {
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.rpc('accept_invite', { p_token: code });
    setBusy(false);
    if (err) { setError(businessError(err)); return; }
    writeStored(ACTIVE_BUSINESS_KEY, data);
    writeStored(ACTIVE_BRANCH_KEY, null);
    router.replace('/dashboard');
  };

  const signOutAndRetry = async () => {
    await supabase.auth.signOut();
    router.replace(`/login?next=${encodeURIComponent(`/join?code=${code}`)}`);
  };

  const wrongEmail = info && email && info.email.toLowerCase() !== email.toLowerCase();
  const btn = { width: '100%', padding: '11px 16px', border: 'none', borderRadius: 4, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600 };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ maxWidth: 400, width: '100%', border: '1px solid var(--paper-line)', borderRadius: 12, padding: 24, background: 'var(--card)' }}>
        {state === 'loading' && <p>Loading…</p>}
        {state === 'error' && (
          <>
            <h1 style={{ fontSize: 20, marginBottom: 8 }}>Invite not found</h1>
            <p style={{ color: 'var(--slate)', fontSize: 14 }}>{error}</p>
            <Link href="/dashboard">Go to your dashboard</Link>
          </>
        )}
        {state === 'ready' && info && (
          <>
            <h1 style={{ fontSize: 20, marginBottom: 8 }}>Join {info.business_name}</h1>
            <p style={{ color: 'var(--slate)', fontSize: 14 }}>
              You have been invited as {roleLabel(info.role)}. You are signed in as {email}.
            </p>
            {info.accepted ? (
              <p style={{ fontSize: 14 }}>This invite has already been used. <Link href="/dashboard">Open your dashboard</Link></p>
            ) : info.expired ? (
              <p style={{ fontSize: 14 }}>{businessError('invite_expired')}</p>
            ) : wrongEmail ? (
              <>
                <p style={{ fontSize: 14 }}>This invite was sent to {info.email}. Sign in with that email to accept it.</p>
                <button type="button" onClick={signOutAndRetry} style={{ ...btn, background: 'transparent', color: 'var(--ink)', border: '1px solid var(--paper-line)' }}>
                  Sign in with another email
                </button>
              </>
            ) : (
              <button type="button" disabled={busy} onClick={accept} style={{ ...btn, opacity: busy ? 0.6 : 1 }}>
                {busy ? 'Joining…' : 'Join'}
              </button>
            )}
            {error && <div style={{ color: 'var(--coral)', fontSize: 13, marginTop: 10 }}>{error}</div>}
          </>
        )}
      </div>
    </div>
  );
}
