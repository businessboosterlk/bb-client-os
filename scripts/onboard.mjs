#!/usr/bin/env node
/* Puts a client on the Hub, or updates one, through the API's BB door.
     node scripts/onboard.mjs casts/private/clove-beach.json
     node scripts/onboard.mjs casts/private/clove-beach.json --group https://chat.whatsapp.com/XXXX
   Env: HUB_API=https://<railway address>  BB_ADMIN_SECRET=<secret>  (never in a committed file)
   SINCE STAGE 2 THIS MAKES NO CODES (rewritten 10 Dec 2026: it still printed "Codes unchanged." for a brand new client, who
   had no codes at all). Every code belongs to one named person: add them with scripts/people.mjs, which prints each code once.
   --group sets the client's WhatsApp group invite; it is stored only on the server, never in this repo. */
import { readFile } from 'node:fs/promises';
const args = process.argv.slice(2);
const file = args.find(a => a.endsWith('.json'));
const gi = args.indexOf('--group'); const group = gi >= 0 ? args[gi + 1] : undefined;
const extra = args.filter((a, i) => a !== file && a !== '--group' && i !== gi + 1);
if (!file || extra.length) {
  console.error('usage: node scripts/onboard.mjs casts/private/<slug>.json [--group <invite link>]');
  if (extra.length) console.error('not understood: ' + extra.join(' ') + (extra.includes('--rotate') ? '  (codes are per person now: node scripts/people.mjs rotate <slug> <name>)' : ''));
  process.exit(1);
}
const api = process.env.HUB_API, secret = process.env.BB_ADMIN_SECRET;
if (!api || !secret) { console.error('set HUB_API and BB_ADMIN_SECRET in the environment'); process.exit(1); }
const cast = JSON.parse(await readFile(file, 'utf8'));
if (cast.data?.mode !== 'api') { console.error(`STOP: ${file} is not a server client (data.mode must be "api"). Run node scripts/check-casts.mjs.`); process.exit(1); }
if (cast.pin) { console.error(`STOP: ${file} carries a pin. A server client signs in with each person's own code; remove "pin".`); process.exit(1); }
const res = await fetch(`${api.replace(/\/$/, '')}/api/bb/clients`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-BB-Admin': secret },
  body: JSON.stringify({ slug: cast.slug, name: cast.name, aliases: cast.aliases || [], cast, group }) });
const j = await res.json().catch(() => ({}));
if (!res.ok) { console.error('FAILED', res.status, j.error || j); process.exit(1); }
console.log(`\n${cast.name} is on the Hub. They type any of: ${j.aliases.join(', ')}`);
console.log(`WhatsApp button opens: ${j.group ? 'their group' : 'Business Booster directly (no group link set)'}`);
const people = await fetch(`${api.replace(/\/$/, '')}/api/bb/people?slug=${encodeURIComponent(cast.slug)}`, { headers: { 'X-BB-Admin': secret } }).then(r => r.ok ? r.json() : []).catch(() => []);
const active = people.filter(p => !p.revoked_at);
if (!active.length) console.log(`\nNOBODY CAN SIGN IN YET. Add each person:\n  node scripts/people.mjs add ${cast.slug} client "Owner name" "Owner"\n  node scripts/people.mjs add ${cast.slug} bb "Tiana" "Social media manager"\n`);
else console.log(`\nPeople who can sign in: ${active.map(p => `${p.name} (${p.side === 'bb' ? 'BB' : 'client'})`).join(', ')}. Codes are unchanged.\n`);
