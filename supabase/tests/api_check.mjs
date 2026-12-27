// Calls the database the way the app does (supabase-js through PostgREST),
// as different people, after run_tests.sh-style setup of a database named
// ra_e2e. Needs a local PostgREST on port 3001 with jwt-secret below and
// db-uri pointing at ra_e2e as the authenticator role. Never point this at
// the live project.
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { createClient } = require('@supabase/supabase-js');

const SECRET = 'test-secret-test-secret-test-secret-1234';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, email) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64({ sub, email, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 });
  const sig = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
};
const server = http.createServer((req, res) => {
  const path = req.url.replace(/^\/rest\/v1/, '');
  const up = http.request({ host: '127.0.0.1', port: 3001, path, method: req.method, headers: { ...req.headers, host: 'localhost:3001' } }, (r) => {
    res.writeHead(r.statusCode, r.headers); r.pipe(res);
  });
  req.pipe(up);
});
await new Promise((r) => server.listen(54321, r));

const U = (c) => `00000000-0000-0000-0000-00000000000${c}`;
const emails = { a: 'owner@test.lb', b: 'shop@test.lb', c: 'staff@test.lb', d: 'viewer@test.lb', e: 'manager@test.lb' };
const as = (c) => createClient('http://localhost:54321', 'anon-key', {
  global: { headers: { Authorization: `Bearer ${jwt(U(c), emails[c])}` } },
  auth: { persistSession: false, autoRefreshToken: false },
});
let fails = 0;
const ok = (cond, msg, extra) => { if (!cond) { fails++; console.log('FAIL', msg, extra ? JSON.stringify(extra) : ''); } else console.log('ok  ', msg); };

// Owner b, as the dashboard loads it
const b = as('b');
const mem = await b.from('business_members').select('business_id, role, branch_ids, created_at, businesses(id, name, plan)').eq('user_id', U('b')).order('created_at', { ascending: true });
ok(!mem.error && mem.data.length === 1 && mem.data[0].businesses.name === "shop's business" && mem.data[0].businesses.plan === 'business', 'memberships with business embed', mem);
const biz = mem.data[0].business_id;
const br = await b.from('branches').select('*').eq('business_id', biz).order('is_main', { ascending: false }).order('created_at', { ascending: true });
ok(!br.error && br.data[0].is_main, 'branches', br.error);
const main = br.data[0].id;
for (const t of ['entries', 'customers', 'sale_payments', 'inventory', 'goals']) {
  const r = await b.from(t).select('*').eq('business_id', biz);
  ok(!r.error && r.data.length >= (t === 'customers' ? 0 : 1), `load ${t}`, r.error);
}
const ins = await b.from('entries').insert({ user_id: U('b'), business_id: biz, branch_id: main, entry_date: '2026-12-10', type: 'sale', category: 'Devices', where_text: '', notes: '', currency: 'USD', amount_raw: 250, usd: 250, lbp: 22250000, product: 'Phone X', cost_raw: 180, cost_usd: 180, cost_lbp: 16020000, received_usd: 100, payment_method: 'Cash', quantity: 1, private: false, customer_id: null }).select().single();
ok(!ins.error, 'insert sale', ins.error);
const pay = await b.from('sale_payments').insert({ user_id: U('b'), entry_id: ins.data.id, payment_date: '2026-12-10', amount_raw: 100, currency: 'USD', usd: 100, lbp: 8900000, payment_method: 'Cash' }).select().single();
ok(!pay.error && pay.data.business_id === biz && pay.data.branch_id === main, 'payment gets business and branch from its sale', pay.error);
const cust = await b.from('customers').insert({ user_id: U('b'), business_id: biz, code: '00001', name: 'Maya', phone: null, type: 'customer' }).select().single();
ok(!cust.error, 'insert customer', cust.error);
const goal = await b.from('goals').insert({ user_id: U('b'), business_id: biz, label: 'Month', period: 'monthly', metric: 'income_plus_profit', target_usd: 1000 }).select().single();
ok(!goal.error, 'insert goal', goal.error);
const nb = await b.from('branches').insert({ business_id: biz, name: 'Hamra' }).select().single();
ok(!nb.error, 'add branch', nb.error);
const ren = await b.from('businesses').update({ name: 'Shop Hamra' }).eq('id', biz);
ok(!ren.error, 'rename business', ren.error);
const inv = await b.rpc('create_invite', { p_business_id: biz, p_email: 'staff@test.lb', p_role: 'staff', p_branch_ids: [main] });
ok(!inv.error && typeof inv.data === 'string', 'create invite', inv.error);
const invList = await b.from('business_invites').select('*').eq('business_id', biz).is('accepted_at', null).order('created_at', { ascending: false });
ok(!invList.error && invList.data.length === 1, 'list invites', invList.error);
const tb = await b.rpc('trial_balance', { p_business_id: biz, p_branch_id: null, p_to: null });
const sum = (k) => tb.data.reduce((s, r) => s + Number(r[k]), 0);
ok(!tb.error && Math.abs(sum('debit') - sum('credit')) < 1e-9 && sum('debit') > 0, 'trial balance balances', tb.error || [sum('debit'), sum('credit')]);
const je = await b.from('journal_entries').select('id, entry_date, memo, journal_lines(debit, credit, accounts(code, name))').eq('business_id', biz).order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(40);
ok(!je.error && je.data.length > 0 && je.data[0].journal_lines[0].accounts.name, 'journal with lines and account names', je.error);
const sale = je.data.filter((j) => j.memo.includes('Phone X'));
ok(sale.length === 3, 'sale posts revenue, cost and nothing else (payment separate)', sale.map((s) => s.memo));

// Staff c joins with the link code
const c = as('c');
const info = await c.rpc('invite_info', { p_token: inv.data });
ok(!info.error && info.data[0].business_name === 'Shop Hamra', 'invite info', info.error);
const acc = await c.rpc('accept_invite', { p_token: inv.data });
ok(!acc.error && acc.data === biz, 'accept invite', acc.error);
const cEntries = await c.from('entries').select('*').eq('business_id', biz);
ok(!cEntries.error && cEntries.data.length >= 2, 'staff loads entries', cEntries.error);
const cJe = await c.from('journal_entries').select('id').eq('business_id', biz);
ok(!cJe.error && cJe.data.length === 0, 'staff cannot read the ledger', cJe.error);
const del = await c.from('entries').delete().eq('id', ins.data.id).select('id');
ok(!del.error && del.data.length === 0, "staff delete of owner's row returns nothing (app shows a message)", del);
const mine = await c.from('entries').insert({ user_id: U('c'), business_id: biz, branch_id: main, entry_date: '2026-12-11', type: 'expense', category: 'Tea', currency: 'USD', amount_raw: 3, usd: 3, lbp: 267000, private: false }).select().single();
ok(!mine.error, 'staff adds expense', mine.error);
const del2 = await c.from('entries').delete().eq('id', mine.data.id).select('id');
ok(!del2.error && del2.data.length === 1, 'staff deletes own row', del2.error);
const wrongBranch = await c.from('entries').insert({ user_id: U('c'), business_id: biz, branch_id: nb.data.id, entry_date: '2026-12-11', type: 'expense', category: 'x', currency: 'USD', amount_raw: 1, usd: 1, lbp: 89000 }).select().single();
ok(wrongBranch.error, 'staff cannot write to a branch they are not in');
const members = await c.rpc('list_members', { p_business_id: biz });
ok(!members.error && members.data.length === 2 && members.data[0].email === 'shop@test.lb', 'list members with emails', members);
const cMem = await c.from('business_members').select('business_id, role, branch_ids, created_at, businesses(id, name, plan)').eq('user_id', U('c')).order('created_at', { ascending: true });
ok(!cMem.error && cMem.data.length === 2, 'staff now has own business + shop', cMem.error);

// Site admin a reads businesses for the admin page
const a = as('a');
const ab = await a.from('businesses').select('id, name, plan, created_at');
ok(!ab.error && ab.data.length === 5, 'admin sees every business', ab.error || ab.data.length);
const am = await a.from('business_members').select('business_id, user_id, role');
ok(!am.error && am.data.length >= 6, 'admin sees memberships', am.error);
const ap = await a.rpc('admin_set_business_plan', { p_business_id: biz, p_plan: 'free' });
ok(!ap.error, 'admin sets plan', ap.error);
const aOwn = await a.from('entries').select('*').eq('business_id', biz);
ok(!aOwn.error && aOwn.data.length > 0, 'admin page can read all entries', aOwn.error);

// New sign-up with nothing
await (async () => {
  const x = createClient('http://localhost:54321', 'anon-key', { global: { headers: { Authorization: `Bearer ${jwt(U('d'), emails.d)}` } }, auth: { persistSession: false } });
  const mi = await x.rpc('my_invites');
  ok(!mi.error && Array.isArray(mi.data), 'my invites', mi.error);
  const cb = await x.rpc('create_business', { p_name: 'Viewer Cafe' });
  ok(!cb.error && cb.data, 'create business', cb.error);
  const acct = await x.from('accounts').select('id').eq('business_id', cb.data);
  ok(!acct.error && acct.data.length === 19, 'new business gets its chart of accounts', acct.error || acct.data.length);
})();

// Owner adds a second business from the picker: own Main branch, own books, nothing shared.
const nb2 = await b.rpc('create_business', { p_name: 'Shop Two' });
ok(!nb2.error && nb2.data && nb2.data !== biz, 'owner adds a second business', nb2.error);
const mem2 = await b.from('business_members').select('business_id, role, branch_ids, created_at, businesses(id, name, plan)').eq('user_id', U('b')).order('created_at', { ascending: true });
ok(!mem2.error && mem2.data.length === 2 && mem2.data.some((m) => m.business_id === nb2.data && m.role === 'owner'), 'memberships now list both, owner of the new one', mem2.error);
const br2 = await b.from('branches').select('*').eq('business_id', nb2.data);
ok(!br2.error && br2.data.length === 1 && br2.data[0].is_main && br2.data[0].name === 'Main', 'new business has its own Main branch', br2.data);
const acc2 = await b.from('accounts').select('id').eq('business_id', nb2.data);
ok(!acc2.error && acc2.data.length === 19, 'new business has its own chart of accounts', acc2.error);
for (const t of ['entries', 'customers', 'sale_payments', 'inventory', 'goals', 'journal_entries']) {
  const r = await b.from(t).select('id').eq('business_id', nb2.data);
  ok(!r.error && r.data.length === 0, `new business starts with no ${t}`, r.error);
}
const e2 = await b.from('entries').insert({ user_id: U('b'), business_id: nb2.data, branch_id: br2.data[0].id, entry_date: '2026-12-27', type: 'income', category: 'First', currency: 'USD', amount_raw: 10, usd: 10, lbp: 890000 }).select().single();
ok(!e2.error, 'entry in the new business', e2.error);
const oldCount = await b.from('entries').select('id').eq('business_id', biz);
ok(!oldCount.data.some((r) => r.id === e2.data.id), 'old business does not see it');
const crossBranch = await b.from('entries').insert({ user_id: U('b'), business_id: nb2.data, branch_id: main, entry_date: '2026-12-27', type: 'income', category: 'x', currency: 'USD', amount_raw: 1, usd: 1, lbp: 89000 }).select().single();
ok(crossBranch.error, "can't save into the new business with the old business's branch");
const tb2 = await b.rpc('trial_balance', { p_business_id: nb2.data, p_branch_id: null, p_to: null });
const s2 = (k) => tb2.data.reduce((x, r) => x + Number(r[k]), 0);
ok(!tb2.error && s2('debit') === 10 && s2('credit') === 10, 'new business books balance on their own', [s2('debit'), s2('credit')]);
const staffSees = await c.from('entries').select('id').eq('business_id', nb2.data);
ok(!staffSees.error && staffSees.data.length === 0, "staff of the first business can't see the new one");

const da = await b.rpc('delete_my_account');
ok(da.error && /owns_shared_business/.test(da.error.message), 'owner with staff cannot delete account yet', da.error);

server.close();
console.log(fails ? `${fails} FAILED` : 'E2E PASSED');
process.exit(fails ? 1 : 0);
