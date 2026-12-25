'use client';

import { roleLabel } from '../lib/business';

// The strip at the top of the dashboard: which business, which branch, and
// the person's role. Hidden parts: the business picker when there is only
// one business, the branch picker when there is only one branch.
export default function BusinessBar({ memberships, businessId, onBusiness, branches, branchId, onBranch, canSeeAll, role, writeBranchName }) {
  const multiBusiness = memberships.length > 1;
  const multiBranch = branches.length > 1;
  const current = memberships.find((m) => m.business_id === businessId);
  const sel = { width: 'auto', padding: '6px 10px', fontSize: 13, borderRadius: 8 };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 20, fontSize: 13, color: 'var(--slate)' }}>
      {multiBusiness ? (
        <select aria-label="Business" value={businessId || ''} onChange={(e) => onBusiness(e.target.value)} style={sel}>
          {memberships.map((m) => <option key={m.business_id} value={m.business_id}>{m.businesses?.name || 'Business'}</option>)}
        </select>
      ) : (
        <strong style={{ color: 'var(--ink)', fontSize: 14 }}>{current?.businesses?.name}</strong>
      )}
      {multiBranch && (
        <select aria-label="Branch" value={branchId} onChange={(e) => onBranch(e.target.value)} style={sel}>
          {canSeeAll && <option value="all">All branches</option>}
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      <span>{roleLabel(role)}</span>
      {multiBranch && branchId === 'all' && writeBranchName && (
        <span>New records go to {writeBranchName}.</span>
      )}
    </div>
  );
}
