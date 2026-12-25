'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { ROLES, roleLabel, businessError, inviteLink } from '../lib/business';

const card = { border: '1px solid var(--paper-line)', borderRadius: 12, padding: 18, background: 'var(--card)', marginBottom: 18 };
const btn = { padding: '8px 14px', border: 'none', borderRadius: 4, background: 'var(--ink)', color: 'var(--paper)', fontWeight: 600, fontSize: 13 };
const ghost = { padding: '6px 10px', border: '1px solid var(--paper-line)', borderRadius: 4, background: 'transparent', color: 'var(--ink)', fontWeight: 600, fontSize: 12 };
const danger = { ...ghost, color: 'var(--coral)', borderColor: 'var(--coral)' };
const small = { fontSize: 12, color: 'var(--slate)' };

function BranchChecks({ branches, value, onChange }) {
  if (branches.length < 2) return null;
  const all = !value || value.length === 0;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 13, marginTop: 6 }}>
      <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <input type="checkbox" checked={all} onChange={() => onChange(null)} style={{ width: 'auto' }} /> All branches
      </label>
      {branches.map((b) => (
        <label key={b.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            type="checkbox" style={{ width: 'auto' }}
            checked={!all && value.includes(b.id)}
            onChange={(e) => {
              const cur = all ? [] : value;
              const next = e.target.checked ? [...cur, b.id] : cur.filter((x) => x !== b.id);
              onChange(next.length ? next : null);
            }}
          /> {b.name}
        </label>
      ))}
    </div>
  );
}

// Owners and managers manage people, invites and branches here. Everyone
// can see who is in the business and can leave it.
export default function StaffPanel({ businessId, businessName, myRole, myUserId, branches, onBranchesChanged, onBusinessRenamed, onLeft, onDeleted }) {
  const isOwner = myRole === 'owner';
  const isManager = isOwner || myRole === 'manager';
  const [members, setMembers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [invite, setInvite] = useState({ email: '', role: 'staff', branchIds: null });
  const [newLink, setNewLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [rename, setRename] = useState(businessName || '');
  const [confirmName, setConfirmName] = useState('');
  const [showDelete, setShowDelete] = useState(false);

  const load = useCallback(async () => {
    const { data: m } = await supabase.rpc('list_members', { p_business_id: businessId });
    setMembers(m || []);
    if (isManager) {
      const { data: inv } = await supabase
        .from('business_invites').select('*')
        .eq('business_id', businessId).is('accepted_at', null)
        .order('created_at', { ascending: false });
      setInvites(inv || []);
    }
  }, [businessId, isManager]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setRename(businessName || ''); }, [businessName]);

  const run = async (fn, okText) => {
    setBusy(true); setError(''); setNotice('');
    const { error: err } = await fn();
    setBusy(false);
    if (err) { setError(businessError(err)); return false; }
    if (okText) setNotice(okText);
    await load();
    return true;
  };

  const sendInvite = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setNotice(''); setNewLink('');
    const { data, error: err } = await supabase.rpc('create_invite', {
      p_business_id: businessId, p_email: invite.email.trim(), p_role: invite.role, p_branch_ids: invite.branchIds,
    });
    setBusy(false);
    if (err) { setError(businessError(err)); return; }
    setNewLink(inviteLink(data));
    setInvite({ email: '', role: 'staff', branchIds: null });
    load();
  };

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setNotice('Link copied.'); } catch { setNotice(text); }
  };
  const whatsapp = (text) => `https://wa.me/?text=${encodeURIComponent(`You're invited to ${businessName} on The Running Account: ${text}`)}`;

  const canChange = (m) => {
    if (m.user_id === myUserId) return false;
    if (isOwner) return true;
    return myRole === 'manager' && (m.role === 'staff' || m.role === 'viewer');
  };
  const roleChoices = isOwner ? ROLES : ROLES.filter((r) => r.key === 'staff' || r.key === 'viewer');
  const inviteRoles = ROLES.filter((r) => r.key !== 'owner' && (isOwner || r.key !== 'manager'));
  const ownerCount = members.filter((m) => m.role === 'owner').length;
  const branchNames = (ids) => (!ids || ids.length === 0 ? 'All branches' : branches.filter((b) => ids.includes(b.id)).map((b) => b.name).join(', '));

  return (
    <div style={{ maxWidth: 760 }}>
      {error && <div style={{ color: 'var(--coral)', fontSize: 13, marginBottom: 12 }}>{error}</div>}
      {notice && <div style={{ color: 'var(--green)', fontSize: 13, marginBottom: 12, wordBreak: 'break-all' }}>{notice}</div>}

      <div style={card}>
        <h3 style={{ fontSize: 16, marginBottom: 12 }}>People in {businessName}</h3>
        {members.map((m) => (
          <div key={m.user_id} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: '1px solid var(--paper-line)' }}>
            <div style={{ minWidth: 200 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{m.email || 'Deleted account'}{m.user_id === myUserId ? ' (you)' : ''}</div>
              <div style={small}>{roleLabel(m.role)}{(m.role === 'staff' || m.role === 'viewer') && branches.length > 1 ? ` · ${branchNames(m.branch_ids)}` : ''}</div>
            </div>
            {canChange(m) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    aria-label="Role" value={m.role} disabled={busy}
                    onChange={(e) => run(() => supabase.rpc('update_member', { p_business_id: businessId, p_user_id: m.user_id, p_role: e.target.value, p_branch_ids: m.branch_ids }), 'Role changed.')}
                    style={{ width: 'auto', padding: '5px 8px', fontSize: 13 }}
                  >
                    {(roleChoices.some((r) => r.key === m.role) ? roleChoices : [...roleChoices, ROLES.find((r) => r.key === m.role)]).map((r) => (
                      <option key={r.key} value={r.key}>{r.label}</option>
                    ))}
                  </select>
                  <button type="button" disabled={busy || (m.role === 'owner' && ownerCount <= 1)} style={danger}
                    onClick={() => { if (window.confirm(`Remove ${m.email} from ${businessName}? Records they entered stay.`)) run(() => supabase.rpc('remove_member', { p_business_id: businessId, p_user_id: m.user_id }), 'Removed.'); }}>
                    Remove
                  </button>
                </div>
                {(m.role === 'staff' || m.role === 'viewer') && (
                  <BranchChecks branches={branches} value={m.branch_ids}
                    onChange={(ids) => run(() => supabase.rpc('update_member', { p_business_id: businessId, p_user_id: m.user_id, p_role: m.role, p_branch_ids: ids }), 'Branches changed.')} />
                )}
              </div>
            )}
          </div>
        ))}
        <p style={{ ...small, marginBottom: 0 }}>{ROLES.map((r) => `${r.label}: ${r.help}`).join(' ')}</p>
      </div>

      {isManager && (
        <form onSubmit={sendInvite} style={card}>
          <h3 style={{ fontSize: 16, marginBottom: 6 }}>Invite someone</h3>
          <p style={{ ...small, marginTop: 0 }}>They sign up or log in with this email, then open the link you send them. Each person gets their own login.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input type="email" required placeholder="Their email" value={invite.email} onChange={(e) => setInvite((f) => ({ ...f, email: e.target.value }))} style={{ flex: '1 1 220px' }} />
            <select aria-label="Role" value={invite.role} onChange={(e) => setInvite((f) => ({ ...f, role: e.target.value }))} style={{ width: 'auto' }}>
              {inviteRoles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </div>
          {invite.role !== 'manager' && (
            <BranchChecks branches={branches} value={invite.branchIds} onChange={(ids) => setInvite((f) => ({ ...f, branchIds: ids }))} />
          )}
          <button type="submit" disabled={busy} style={{ ...btn, marginTop: 12 }}>Create invite link</button>
          {newLink && (
            <div style={{ marginTop: 12, fontSize: 13 }}>
              <div style={{ wordBreak: 'break-all', marginBottom: 8 }}>{newLink}</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" style={ghost} onClick={() => copy(newLink)}>Copy link</button>
                <a href={whatsapp(newLink)} target="_blank" rel="noreferrer" style={{ ...ghost, textDecoration: 'none' }}>Send on WhatsApp</a>
              </div>
            </div>
          )}

          {invites.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ ...small, fontWeight: 600, marginBottom: 6 }}>Waiting to join</div>
              {invites.map((i) => (
                <div key={i.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--paper-line)', fontSize: 13 }}>
                  <span>{i.email} · {roleLabel(i.role)}{new Date(i.expires_at) < new Date() ? ' · expired' : ''}</span>
                  <span style={{ display: 'flex', gap: 8 }}>
                    <button type="button" style={ghost} onClick={() => copy(inviteLink(i.token))}>Copy link</button>
                    <button type="button" style={danger} disabled={busy} onClick={() => run(() => supabase.from('business_invites').delete().eq('id', i.id), 'Invite cancelled.')}>Cancel</button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      )}

      <div style={card}>
        <h3 style={{ fontSize: 16, marginBottom: 12 }}>Branches</h3>
        {branches.map((b) => (
          <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: '1px solid var(--paper-line)', fontSize: 14 }}>
            <span>{b.name}{b.is_main ? ' (main)' : ''}</span>
            {isManager && !b.is_main && (
              <button type="button" style={danger} disabled={busy}
                onClick={async () => {
                  if (!window.confirm(`Delete the ${b.name} branch? This only works if it has no records.`)) return;
                  const ok = await run(() => supabase.from('branches').delete().eq('id', b.id).select(), 'Branch deleted.');
                  if (ok) onBranchesChanged(branches.filter((x) => x.id !== b.id));
                }}>
                Delete
              </button>
            )}
          </div>
        ))}
        {isManager && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!branchName.trim()) return;
              setBusy(true); setError(''); setNotice('');
              const { data, error: err } = await supabase.from('branches').insert({ business_id: businessId, name: branchName.trim() }).select().single();
              setBusy(false);
              if (err) { setError(businessError(err)); return; }
              setBranchName('');
              setNotice('Branch added.');
              onBranchesChanged([...branches, data]);
            }}
            style={{ display: 'flex', gap: 10, marginTop: 10 }}
          >
            <input placeholder="New branch name, e.g. Hamra" value={branchName} maxLength={60} onChange={(e) => setBranchName(e.target.value)} />
            <button type="submit" disabled={busy} style={btn}>Add</button>
          </form>
        )}
      </div>

      {isOwner && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rename.trim() || rename.trim() === businessName) return;
            setBusy(true); setError(''); setNotice('');
            const { error: err } = await supabase.from('businesses').update({ name: rename.trim() }).eq('id', businessId);
            setBusy(false);
            if (err) { setError(businessError(err)); return; }
            setNotice('Business renamed.');
            onBusinessRenamed(rename.trim());
          }}
          style={card}
        >
          <h3 style={{ fontSize: 16, marginBottom: 10 }}>Business name</h3>
          <div style={{ display: 'flex', gap: 10 }}>
            <input value={rename} maxLength={80} onChange={(e) => setRename(e.target.value)} />
            <button type="submit" disabled={busy} style={btn}>Save</button>
          </div>
        </form>
      )}

      <div style={card}>
        {!(myRole === 'owner' && ownerCount <= 1) && (
          <button type="button" style={danger} disabled={busy}
            onClick={async () => {
              if (!window.confirm(`Leave ${businessName}? You will lose access to it.`)) return;
              const ok = await run(() => supabase.rpc('remove_member', { p_business_id: businessId, p_user_id: myUserId }));
              if (ok) onLeft();
            }}>
            Leave this business
          </button>
        )}
        {isOwner && (
          <div style={{ marginTop: 12 }}>
            {!showDelete ? (
              <button type="button" style={danger} onClick={() => setShowDelete(true)}>Delete this business</button>
            ) : (
              <div>
                <p style={{ fontSize: 13, color: 'var(--coral)' }}>
                  This deletes {businessName} and everything in it for everyone: entries, customers, debts, stock, goals and the ledger. It cannot be undone. Export a CSV first if you want a copy.
                </p>
                <input placeholder={`Type ${businessName} to confirm`} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button type="button" style={ghost} onClick={() => { setShowDelete(false); setConfirmName(''); }}>Cancel</button>
                  <button type="button" style={{ ...btn, background: 'var(--coral)' }} disabled={busy || confirmName.trim().toLowerCase() !== (businessName || '').trim().toLowerCase()}
                    onClick={async () => {
                      const ok = await run(() => supabase.rpc('delete_business', { p_business_id: businessId, p_confirm_name: confirmName }));
                      if (ok) onDeleted();
                    }}>
                    Delete business
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
