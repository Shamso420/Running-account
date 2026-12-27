'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { businessError, roleLabel } from '../lib/business';

// Shown when the signed-in person is not in any business yet: accept an
// invite sent to their email, or start their own business.
export default function BusinessOnboarding({ email, onReady, onSignOut }) {
  const [invites, setInvites] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.rpc('my_invites').then(({ data }) => setInvites(data || []));
  }, []);

  const accept = async (id) => {
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('accept_invite', { p_invite_id: id });
    setBusy(false);
    if (err) { setError(businessError(err)); return; }
    onReady(data);
  };

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError(businessError('business_name_required')); return; }
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('create_business', { p_name: name.trim() });
    setBusy(false);
    if (err) { setError(businessError(err)); return; }
    onReady(data);
  };

  const card = { border: '1px solid var(--paper-line)', borderRadius: 12, padding: 22, background: 'var(--card)' };
  const btn = { padding: '11px 16px', border: 'none', borderRadius: 4, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600 };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ maxWidth: 420, width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ fontSize: 24 }}>Set up your business</h1>
        <p style={{ color: 'var(--slate)', fontSize: 14, margin: 0 }}>Signed in as {email}.</p>

        {invites.length > 0 && (
          <div style={card}>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>You have been invited</h3>
            {invites.map((i) => (
              <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '8px 0', borderTop: '1px solid var(--paper-line)' }}>
                <div style={{ fontSize: 14 }}>
                  <div style={{ fontWeight: 600 }}>{i.business_name}</div>
                  <div style={{ color: 'var(--slate)', fontSize: 12 }}>as {roleLabel(i.role)}{i.invited_by_email ? `, from ${i.invited_by_email}` : ''}</div>
                </div>
                <button type="button" disabled={busy} onClick={() => accept(i.id)} style={btn}>Join</button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={create} style={card}>
          <h3 style={{ fontSize: 16, marginBottom: 6 }}>{invites.length > 0 ? 'Or start your own business' : 'Start your business'}</h3>
          <p style={{ color: 'var(--slate)', fontSize: 13, marginTop: 0 }}>You will be its owner, and you can invite staff and add branches later.</p>
          <input placeholder="Business name, e.g. Corner Bakery" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <button type="submit" disabled={busy} style={{ ...btn, width: '100%', marginTop: 12, opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Please wait…' : 'Create business'}
          </button>
        </form>

        {error && <div style={{ color: 'var(--coral)', fontSize: 13 }}>{error}</div>}
        <p style={{ color: 'var(--slate)', fontSize: 13, margin: 0 }}>
          Waiting for an invite? Ask the shop owner to invite {email}, then open the link they send.
        </p>
        <button type="button" onClick={onSignOut} style={{ background: 'none', border: 'none', color: 'var(--slate)', fontSize: 12, textDecoration: 'underline', alignSelf: 'flex-start' }}>
          Sign out
        </button>
      </div>
    </div>
  );
}
