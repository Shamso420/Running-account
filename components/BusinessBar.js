'use client';

import { useState } from 'react';
import { roleLabel } from '../lib/business';
import AddBusinessDialog from './AddBusinessDialog';

const ADD_BUSINESS = '__add_business__';

// The strip at the top of the dashboard: which business, which branch, and
// the person's role. The business picker always ends with "Add business".
// The branch picker is hidden when there is only one branch.
export default function BusinessBar({ memberships, businessId, onBusiness, onBusinessCreated, branches, branchId, onBranch, canSeeAll, role, writeBranchName }) {
  const [adding, setAdding] = useState(false);
  const multiBranch = branches.length > 1;
  const sel = { width: 'auto', padding: '6px 10px', fontSize: 13, borderRadius: 8 };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 20, fontSize: 13, color: 'var(--slate)' }}>
      <select
        aria-label="Business"
        value={businessId || ''}
        onChange={(e) => {
          if (e.target.value === ADD_BUSINESS) setAdding(true);
          else onBusiness(e.target.value);
        }}
        style={{ ...sel, fontWeight: 600, color: 'var(--ink)' }}
      >
        {memberships.map((m) => <option key={m.business_id} value={m.business_id}>{m.businesses?.name || 'Business'}</option>)}
        <option value={ADD_BUSINESS}>+ Add business</option>
      </select>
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
      {adding && (
        <AddBusinessDialog
          onClose={() => setAdding(false)}
          onCreated={(id) => { setAdding(false); onBusinessCreated(id); }}
        />
      )}
    </div>
  );
}
