// Business context: which business and branch the signed-in person is working in,
// and what their role lets them do. The database enforces the same rules
// (supabase/migrations/20261226_businesses_staff_branches.sql); these helpers
// only decide what the screens show.

export const ROLES = [
  { key: 'owner', label: 'Owner', help: 'Everything, including deleting the business.' },
  { key: 'manager', label: 'Manager', help: 'Everything except deleting the business or changing owners.' },
  { key: 'staff', label: 'Staff', help: 'Adds sales, expenses, debts and stock. Deletes only what they entered.' },
  { key: 'viewer', label: 'Viewer', help: 'Can look, cannot change anything.' },
];

export const roleLabel = (key) => ROLES.find((r) => r.key === key)?.label || key || '';

export const ACTIVE_BUSINESS_KEY = 'ra_business';
export const ACTIVE_BRANCH_KEY = 'ra_branch';

export function permissions(role) {
  const isOwner = role === 'owner';
  const isManager = role === 'owner' || role === 'manager';
  const canAdd = isManager || role === 'staff';
  return { isOwner, isManager, canAdd, canEdit: isManager, canDelete: canAdd };
}

// Branches this member may work in. Owners and managers, and members with no
// branch limit, see every branch.
export function allowedBranches(branches, membership) {
  if (!membership) return [];
  const limit = membership.branch_ids;
  if (membership.role === 'owner' || membership.role === 'manager' || !limit || limit.length === 0) return branches;
  return branches.filter((b) => limit.includes(b.id));
}

// Records with no branch are business-wide and always shown.
export function inBranch(row, branchId) {
  return branchId === 'all' || !row.branch_id || row.branch_id === branchId;
}

export function readStored(key) {
  try { return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null; } catch { return null; }
}

export function writeStored(key, value) {
  try {
    if (typeof window === 'undefined') return;
    if (value) window.localStorage.setItem(key, value); else window.localStorage.removeItem(key);
  } catch { /* private mode */ }
}

// Turns a database error code from the business functions into a sentence.
export function businessError(err) {
  const m = String(err?.message || err || '');
  const map = {
    not_allowed: 'Your role does not allow that.',
    last_owner: 'A business needs at least one owner. Make someone else owner first.',
    already_member: 'That person is already in this business.',
    bad_email: 'Enter a valid email address.',
    invite_not_found: 'This invite link is not valid.',
    invite_used: 'This invite has already been used.',
    invite_expired: 'This invite has expired. Ask for a new one.',
    invite_other_email: 'This invite was sent to a different email. Sign in with that email to accept it.',
    name_mismatch: 'The name you typed does not match the business name.',
    owns_shared_business: 'You are the only owner of a business that has other people in it. Make someone else owner, or delete that business, first.',
    business_name_required: 'Enter a name for the business.',
    too_many_businesses: 'You already own 10 businesses.',
    unknown_branch: 'One of those branches no longer exists.',
  };
  for (const [code, text] of Object.entries(map)) if (m.includes(code)) return text;
  if (/violates foreign key|still referenced/i.test(m)) return 'This branch still has records, so it cannot be deleted.';
  if (/duplicate key/i.test(m)) return 'That name is already used.';
  if (/function|does not exist|not find/i.test(m)) return 'This feature is not switched on yet.';
  return m;
}

export function inviteLink(token) {
  if (typeof window === 'undefined') return `/join?code=${token}`;
  return `${window.location.origin}/join?code=${token}`;
}
