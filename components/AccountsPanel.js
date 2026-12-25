'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { fmtUSD } from '../lib/ledgerUtils';

const TYPE_ORDER = [
  { key: 'asset', label: 'What the business has' },
  { key: 'liability', label: 'What the business owes' },
  { key: 'equity', label: 'Owner' },
  { key: 'income', label: 'Money earned' },
  { key: 'expense', label: 'Money spent' },
];

const cell = { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid var(--paper-line)' };
const num = { ...cell, textAlign: 'right', fontFamily: "'IBM Plex Mono', monospace", whiteSpace: 'nowrap' };

// Double-entry view for owners and managers. The database posts every
// entry and payment as equal debits and credits; this screen reads the
// trial balance and the latest journal entries. Nothing here can be edited.
export default function AccountsPanel({ businessId, branchId }) {
  const [rows, setRows] = useState([]);
  const [journal, setJournal] = useState([]);
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    (async () => {
      setLoading(true);
      setError('');
      const branch = branchId && branchId !== 'all' ? branchId : null;
      const { data, error: err } = await supabase.rpc('trial_balance', {
        p_business_id: businessId, p_branch_id: branch, p_to: toDate || null,
      });
      let q = supabase
        .from('journal_entries')
        .select('id, entry_date, memo, journal_lines(debit, credit, accounts(code, name))')
        .eq('business_id', businessId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(40);
      if (branch) q = q.eq('branch_id', branch);
      if (toDate) q = q.lte('entry_date', toDate);
      const { data: je } = await q;
      if (!live) return;
      if (err) setError(/function|does not exist|not find/i.test(err.message || '') ? 'The ledger is not switched on yet.' : err.message);
      setRows(data || []);
      setJournal(je || []);
      setLoading(false);
    })();
    return () => { live = false; };
  }, [businessId, branchId, toDate]);

  const totals = useMemo(() => rows.reduce(
    (t, r) => ({ debit: t.debit + Number(r.debit || 0), credit: t.credit + Number(r.credit || 0) }),
    { debit: 0, credit: 0 }
  ), [rows]);
  const balanced = Math.abs(totals.debit - totals.credit) < 0.005;
  const used = rows.filter((r) => Number(r.debit) !== 0 || Number(r.credit) !== 0);

  return (
    <div style={{ maxWidth: 860 }}>
      <p style={{ color: 'var(--slate)', fontSize: 14, marginTop: 0 }}>
        Every sale, expense, debt and payment you enter is also written into the accounts below as equal debits and credits, so the totals must always match. Amounts are in USD.
      </p>
      <label style={{ fontSize: 12, color: 'var(--slate)', display: 'inline-block', marginBottom: 14 }}>
        Up to date
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={{ marginTop: 4, width: 'auto', display: 'block' }} />
      </label>

      {error && <div style={{ color: 'var(--coral)', fontSize: 13, marginBottom: 12 }}>{error}</div>}
      {loading ? <p>Loading…</p> : (
        <>
          <div style={{
            padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontSize: 14, fontWeight: 600,
            background: balanced ? 'rgba(34,176,125,0.12)' : 'rgba(229,83,75,0.12)',
            color: balanced ? 'var(--green)' : 'var(--coral)',
          }}>
            {balanced
              ? `Balanced: total debits ${fmtUSD(totals.debit)} equal total credits ${fmtUSD(totals.credit)}.`
              : `Not balanced: debits ${fmtUSD(totals.debit)}, credits ${fmtUSD(totals.credit)}. Please contact support.`}
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid var(--paper-line)', borderRadius: 8, marginBottom: 24 }}>
            <table>
              <thead>
                <tr><th>Account</th><th style={{ textAlign: 'right' }}>Debit</th><th style={{ textAlign: 'right' }}>Credit</th></tr>
              </thead>
              <tbody>
                {TYPE_ORDER.map((g) => {
                  const list = used.filter((r) => r.type === g.key);
                  if (list.length === 0) return null;
                  return [
                    <tr key={g.key}><td colSpan={3} style={{ ...cell, fontWeight: 700, color: 'var(--slate)', fontSize: 12, textTransform: 'uppercase' }}>{g.label}</td></tr>,
                    ...list.map((r) => (
                      <tr key={r.account_id}>
                        <td style={cell}><span style={{ color: 'var(--slate)', marginInlineEnd: 8 }}>{r.code}</span>{r.name}</td>
                        <td style={num}>{Number(r.debit) ? fmtUSD(r.debit) : ''}</td>
                        <td style={num}>{Number(r.credit) ? fmtUSD(r.credit) : ''}</td>
                      </tr>
                    )),
                  ];
                })}
                <tr>
                  <td style={{ ...cell, fontWeight: 700 }}>Total</td>
                  <td style={{ ...num, fontWeight: 700 }}>{fmtUSD(totals.debit)}</td>
                  <td style={{ ...num, fontWeight: 700 }}>{fmtUSD(totals.credit)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 style={{ fontSize: 16, marginBottom: 10 }}>Latest journal entries</h3>
          {journal.length === 0 && <p style={{ color: 'var(--slate)', fontSize: 13 }}>Nothing posted yet.</p>}
          {journal.map((j) => (
            <div key={j.id} style={{ border: '1px solid var(--paper-line)', borderRadius: 8, padding: '10px 12px', marginBottom: 10, background: 'var(--card)' }}>
              <div style={{ fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: 'var(--slate)', marginInlineEnd: 8 }}>{j.entry_date}</span>{j.memo}
              </div>
              {(j.journal_lines || []).slice().sort((a, b) => Number(b.debit) - Number(a.debit)).map((l, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingInlineStart: Number(l.credit) ? 24 : 0 }}>
                  <span>{Number(l.debit) ? 'Dr' : 'Cr'} {l.accounts?.name}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace" }}>{fmtUSD(Number(l.debit) || Number(l.credit))}</span>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
