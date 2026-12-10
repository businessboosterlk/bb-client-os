#!/usr/bin/env node
/* THE PEOPLE ON A CLIENT'S HUB, from BB's side (10 Dec 2026: until now this meant hand written requests carrying the admin
   secret). One named person per code. A code is printed ONCE, here; the server keeps only its hash.
     node scripts/people.mjs list   <slug>
     node scripts/people.mjs add    <slug> client|bb "<name>" ["<role>"]
     node scripts/people.mjs rotate <slug> "<name>"        a new code; the old one stops at once
     node scripts/people.mjs revoke <slug> "<name>"        their code stops and they are signed out within a minute
   Env: HUB_API=https://<railway address>  BB_ADMIN_SECRET=<secret>  (never in a committed file) */
const [what, slug, ...rest] = process.argv.slice(2);
const api = (process.env.HUB_API || '').replace(/\/$/, ''), secret = process.env.BB_ADMIN_SECRET;
const usage = () => { console.error('usage: node scripts/people.mjs list|add|rotate|revoke <slug> ...  (see the top of this file)'); process.exit(1); };
if (!what || !slug) usage();
if (!api || !secret) { console.error('set HUB_API and BB_ADMIN_SECRET in the environment'); process.exit(1); }
const call = async (method, body) => {
  const r = await fetch(`${api}/api/bb/people${method === 'GET' ? '?slug=' + encodeURIComponent(slug) : ''}`, { method, headers: { 'Content-Type': 'application/json', 'X-BB-Admin': secret }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('FAILED', r.status, j.error || j); process.exit(1); }
  return j;
};
const find = async name => {
  const all = await call('GET'), hits = all.filter(p => p.name.toLowerCase() === String(name || '').toLowerCase());
  const live = hits.filter(p => !p.revoked_at);
  if (!hits.length) { console.error(`nobody called "${name}" on ${slug}. Run: node scripts/people.mjs list ${slug}`); process.exit(1); }
  return live[0] || hits[0];
};
const showCode = (name, code) => console.log(`\n  ${name}: ${code}\n\nShown once. Send it to ${name} directly; it is not stored anywhere readable.\n`);

if (what === 'list') {
  const all = await call('GET');
  if (!all.length) console.log(`${slug}: nobody yet`);
  for (const p of all) console.log(`${p.revoked_at ? 'REVOKED' : 'active '}  ${(p.side === 'bb' ? 'BB' : 'client').padEnd(6)} ${p.name.padEnd(24)} ${(p.role || '').padEnd(24)} last in: ${p.last_in_at ? p.last_in_at.slice(0, 16).replace('T', ' ') : 'never'}`);
} else if (what === 'add') {
  const [side, name, role = ''] = rest;
  if (!['client', 'bb'].includes(side) || !name) usage();
  const p = await call('POST', { slug, side, name, role });
  showCode(p.name, p.code);
} else if (what === 'rotate') {
  const p = await find(rest[0]);
  const j = await call('PATCH', { slug, id: p.id, rotate: true });
  showCode(p.name, j.code);
} else if (what === 'revoke') {
  const p = await find(rest[0]);
  const j = await call('PATCH', { slug, id: p.id, revoke: true });
  console.log(`${p.name} is revoked${j.since ? ' (since ' + j.since.slice(0, 10) + ')' : ''}. Their code no longer opens ${slug}.`);
} else usage();
