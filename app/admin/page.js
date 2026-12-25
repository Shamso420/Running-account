
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '../../lib/supabaseClient';
import { TYPES, fmtUSD, fmtLBP } from '../../lib/ledgerUtils';

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [entries, setEntries] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [error, setError] = useState('');
  const [businesses, setBusinesses] = useState([]);
  const [members, setMembers] = useState([]);
  const [savingId, setSavingId] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) { router.replace('/login'); return; }

      const { data: profile } = await supabase
        .from('profiles')
        .select('is_admin')
        .eq('id', sessionData.session.user.id)
        .single();

      if (!profile?.is_admin) {
        // Not an admin — RLS would block the data anyway, but redirect for a clean UX.
        router.replace('/dashboard');
        return;
      }
      setAllowed(true);

      const [entriesRes, profilesRes, businessesRes, membersRes] = await Promise.all([
        supabase.from('entries').select('*').order('entry_date', { ascending: false }),
        supabase.from('profiles').select('id, email'),
        supabase.from('businesses').select('id, name, plan, created_at').order('created_at', { ascending: true }),
        supabase.from('business_members').select('business_id, user_id, role'),
      ]);
      if (entriesRes.error) setError(entriesRes.error.message);
      setEntries(entriesRes.data || []);
      setProfiles(profilesRes.data || []);
      setBusinesses(businessesRes.data || []);
      setMembers(membersRes.data || []);
      setLoading(false);
    })();
  }, [router]);

  const emailFor = (userId) => profiles.find((p) => p.id === userId)?.email || userId;

  const businessName = (id) => businesses.find((b) => b.id === id)?.name || '—';
  const ownersOf = (id) => members.filter((m) => m.business_id === id && m.role === 'owner').map((m) => emailFor(m.user_id)).join(', ');
  const peopleIn = (id) => members.filter((m) => m.business_id === id).length;

  // Plans now belong to a business, not to one sign-in.
  const setPlan = async (biz, plan) => {
    setSavingId(biz.id);
    setNotice('');
    const { error: err } = await supabase.rpc('admin_set_business_plan', { p_business_id: biz.id, p_plan: plan });
    setSavingId(null);
    if (err) { setNotice('Could not update plan: ' + err.message); return; }
    setBusinesses((prev) => prev.map((b) => (b.id === biz.id ? { ...b, plan } : b)));
    setNotice(`${biz.name} is now on the ${plan} plan.`);
  };

  const byUser = useMemo(() => {
    const m = {};
    entries.forEach((e) => {
      const key = e.business_id || e.user_id;
      if (!m[key]) m[key] = { income: 0, expense: 0, investment: 0, profit: 0, debtOwedToMe: 0, debtIOwe: 0, count: 0 };
      if (e.type === 'debt') {
        if (e.status !== 'settled') {
          if (e.debt_direction === 'i_owe') m[key].debtIOwe += Number(e.usd);
          else m[key].debtOwedToMe += Number(e.usd);
        }
      } else {
        m[key][e.type] += Number(e.usd);
      }
      m[key].count += 1;
    });
    return Object.entries(m).map(([userId, t]) => {
      const netDebt = t.debtOwedToMe - t.debtIOwe;
      return {
        userId,
        email: businesses.some((b) => b.id === userId) ? businessName(userId) : emailFor(userId),
        ...t,
        netDebt,
        net: t.income + t.profit - t.expense - t.investment + netDebt,
      };
    });
  }, [entries, profiles, businesses]);

  if (loading || !allowed) {
    return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading…</div>;
  }

  return (
    <div style={{ minHeight: '100vh' }}>
      <div style={{ height: 4, background: 'linear-gradient(90deg, var(--green), var(--gold), var(--coral), var(--blue))' }} />
      <header style={{ borderBottom: '1px solid var(--paper-line)', padding: '26px 24px 18px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: '0.14em', color: 'var(--gold)', textTransform: 'uppercase', marginBottom: 6 }}>
              Admin
            </div>
            <h1 style={{ fontSize: 28 }}>All accounts</h1>
          </div>
          <Link href="/dashboard" style={{ color: 'var(--slate)', fontSize: 13 }}>&larr; Back to your ledger</Link>
        </div>
      </header>

      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '28px 24px 80px' }}>
        {error && (
          <div style={{ background: 'rgba(229,83,75,0.1)', border: '1px solid var(--coral)', color: 'var(--coral)', borderRadius: 4, padding: '12px 16px', fontSize: 13, marginBottom: 24 }}>
            {error}
          </div>
        )}

        <h3 style={{ fontSize: 16, marginBottom: 12 }}>Businesses</h3>
        <p style={{ color: 'var(--slate)', fontSize: 13, marginTop: 0, marginBottom: 12 }}>
          Set a business's plan here; it applies right away. Owners invite their own staff from Staff and branches.
        </p>
        {notice && <div style={{ fontSize: 13, marginBottom: 12, color: notice.startsWith('Could not') ? 'var(--coral)' : 'var(--green)' }}>{notice}</div>}
        <div style={{ border: '1px solid var(--paper-line)', borderRadius: 4, overflow: 'auto', marginBottom: 36 }}>
          <table>
            <thead>
              <tr>
                {['Business', 'Owners', 'People', 'Plan'].map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {businesses.map((b) => (
                <tr key={b.id}>
                  <td>{b.name}</td>
                  <td>{ownersOf(b.id)}</td>
                  <td>{peopleIn(b.id)}</td>
                  <td>
                    <span style={{ display: 'flex', gap: 6 }}>
                      {['free', 'business'].map((p) => (
                        <button key={p} disabled={savingId === b.id} onClick={() => b.plan !== p && setPlan(b, p)} style={{
                          padding: '3px 10px', borderRadius: 3, fontSize: 12, fontWeight: 600, textTransform: 'capitalize', cursor: 'pointer',
                          border: `1.5px solid ${b.plan === p ? 'var(--gold)' : 'var(--paper-line)'}`,
                          background: b.plan === p ? 'var(--gold)1a' : 'transparent',
                          color: b.plan === p ? 'var(--gold)' : 'var(--slate)',
                        }}>{p}</button>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 style={{ fontSize: 16, marginBottom: 12 }}>Summary by business</h3>
        <div style={{ border: '1px solid var(--paper-line)', borderRadius: 4, overflow: 'auto', marginBottom: 36 }}>
          <table>
            <thead>
              <tr>
                {['Business', 'Entries', 'Income', 'Expenses', 'Invested', 'Sale profit', 'Debt (net)', 'Net'].map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {byUser.map((u) => (
                <tr key={u.userId}>
                  <td>{u.email}</td>
                  <td>{u.count}</td>
                  <td style={{ color: 'var(--green)' }}>{fmtUSD(u.income)}</td>
                  <td style={{ color: 'var(--coral)' }}>{fmtUSD(u.expense)}</td>
                  <td style={{ color: 'var(--gold)' }}>{fmtUSD(u.investment)}</td>
                  <td style={{ color: 'var(--blue)' }}>{fmtUSD(u.profit)}</td>
                  <td style={{ color: u.netDebt >= 0 ? 'var(--green)' : 'var(--coral)' }}>{fmtUSD(u.netDebt)}</td>
                  <td style={{ fontWeight: 600, color: u.net >= 0 ? 'var(--green)' : 'var(--coral)' }}>{fmtUSD(u.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 style={{ fontSize: 16, marginBottom: 12 }}>Every entry, all users</h3>
        <div style={{ border: '1px solid var(--paper-line)', borderRadius: 4, overflow: 'auto' }}>
          <table>
            <thead>
              <tr>
                {['Business', 'Entered by', 'Date', 'Type', 'Category', 'Where', 'LBP', 'USD', 'Notes'].map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const typeInfo = TYPES.find((t) => t.key === e.type);
                return (
                  <tr key={e.id}>
                    <td>{businessName(e.business_id)}</td>
                    <td>{e.user_id ? emailFor(e.user_id) : '—'}</td>
                    <td>{e.entry_date}</td>
                    <td><span style={{ color: typeInfo?.color || 'var(--slate)', fontWeight: 600 }}>{typeInfo?.label || e.type}</span></td>
                    <td>{e.category}</td>
                    <td>{e.where_text || '—'}</td>
                    <td style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{fmtLBP(e.lbp)}</td>
                    <td style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{fmtUSD(e.usd)}</td>
                    <td style={{ color: 'var(--slate)' }}>{e.notes || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>

      <footer style={{ maxWidth: 1080, margin: '0 auto', padding: '0 24px 40px', display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, color: 'var(--slate)' }}>
        <Link href="/privacy" style={{ color: 'var(--slate)' }}>Privacy Policy</Link>
        <Link href="/terms" style={{ color: 'var(--slate)' }}>Terms &amp; Conditions</Link>
        <Link href="/cookies" style={{ color: 'var(--slate)' }}>Cookie Policy</Link>
      </footer>

    </div>
  );
}
