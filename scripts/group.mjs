#!/usr/bin/env node
/* A CLIENT'S WHATSAPP GROUP, set by BB's admin (16 Dec 2026). The link is a key to a private group: it lives only on the
   server, never in this repo, and is printed nowhere. In the app, the WhatsApp button and Send to WhatsApp on a message
   open it; Send to WhatsApp copies the message first, and the person pastes it and sends it themselves.
     node scripts/group.mjs set   <slug> https://chat.whatsapp.com/<code>[?mode=...]
     node scripts/group.mjs clear <slug>
   Env: HUB_API=https://<railway address>  BB_ADMIN_SECRET=<secret>  (never in a committed file) */
const [what, slug, link] = process.argv.slice(2);
const api = (process.env.HUB_API || '').replace(/\/$/, ''), secret = process.env.BB_ADMIN_SECRET;
if (!slug || !['set', 'clear'].includes(what) || (what === 'set' && !link)) { console.error('usage: node scripts/group.mjs set <slug> <invite link> | clear <slug>'); process.exit(1); }
if (!api || !secret) { console.error('set HUB_API and BB_ADMIN_SECRET in the environment'); process.exit(1); }
const r = await fetch(`${api}/api/bb/clients`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-BB-Admin': secret }, body: JSON.stringify({ slug, group: what === 'set' ? link : null }) });
const j = await r.json().catch(() => ({}));
if (!r.ok) { console.error('FAILED', r.status, j.error || j); process.exit(1); }
console.log(j.group ? `${slug}: the WhatsApp group is set. People see it the next time the app opens.` : `${slug}: no WhatsApp group. The button reaches Business Booster directly.`);
