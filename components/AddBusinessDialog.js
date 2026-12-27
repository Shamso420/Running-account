'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { businessError } from '../lib/business';

// Small form for starting another business. The create_business database
// function makes the business, its Main branch and its owner membership;
// the database then gives it its own chart of accounts. Its records are
// kept apart from every other business by business_id.
export default function AddBusinessDialog({ onCreated, onClose }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError(businessError('business_name_required')); return; }
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.rpc('create_business', { p_name: name.trim() });
    setBusy(false);
    if (err || !data) { setError(businessError(err || 'Could not create the business.')); return; }
    onCreated(data);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={() => { if (!busy) onClose(); }} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} />
      <form
        onSubmit={submit}
        role="dialog"
        aria-label="Add business"
        style={{ position: 'relative', width: '100%', maxWidth: 360, background: 'var(--card)', border: '1px solid var(--paper-line)', borderRadius: 20, padding: 22, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}
      >
        <h3 style={{ fontSize: 18, margin: '0 0 6px' }}>Add a business</h3>
        <p style={{ color: 'var(--slate)', fontSize: 13, margin: '0 0 16px' }}>
          You will be its owner. It starts with a Main branch and empty books, separate from your other businesses.
        </p>
        <input
          autoFocus
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          placeholder="Business name, e.g. Corner Bakery"
          aria-label="Business name"
        />
        {error && <div style={{ color: 'var(--coral)', fontSize: 13, marginTop: 10 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button type="button" onClick={onClose} disabled={busy} style={{ flex: 1, padding: 11, borderRadius: 4, border: '1px solid var(--paper-line)', background: 'transparent', color: 'var(--ink)', fontWeight: 600 }}>
            Cancel
          </button>
          <button type="submit" disabled={busy} style={{ flex: 1, padding: 11, borderRadius: 4, border: 'none', background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600, opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Creating…' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  );
}
