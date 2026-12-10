/* WHO IS ON BB'S TEAM, for the Hub (end to end review, 10 Dec 2026).
   Until now the team's door took a person's NAME from their own profile (user_metadata), which every signed in user can
   edit about themselves, and matched it against team_members, which the public key can write. Anyone with an account on
   BB's database could have called themselves Thulaib. Now:
     - the EMAIL decides, and only a confirmed one: HUB_STAFF lists who may come in, comma separated, each one either
       `name@domain` or `*@domain`, optionally `=Roster Name` when the roster name is not the start of the email
       (HUB_STAFF="thulaib.ceo@example.lk=Thulaib, *@example.lk"). A whole domain never carries a name. No list means
       nobody: the door stays shut;
     - the roster still decides whether the person is ACTIVE, and gives the role. Nothing from the profile is read;
     - every request a team token makes checks both again (lib/auth.js, signedIn), so taking someone off the list or the
       roster shuts them out within a minute, not in ten days. */
import { mode, supa } from './store.js';

function list() {
  return (process.env.HUB_STAFF || '').split(',').map(s => s.trim()).filter(Boolean).map(e => {
    const i = e.indexOf('=');
    const mail = (i < 0 ? e : e.slice(0, i)).trim().toLowerCase();
    /* a name belongs to ONE address: `*@domain=Thulaib` would let everyone at that domain in as Thulaib, so a whole
       domain never carries one; its people are matched by the start of their own address */
    return { mail, name: i < 0 || mail.startsWith('*@') ? '' : e.slice(i + 1).trim() };
  });
}
/* the entry that lets this email in, or null. An exact address wins over a whole domain. */
export function allowed(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(e)) return null;
  const all = list();
  return all.find(a => a.mail === e) || all.find(a => a.mail.startsWith('*@') && e.endsWith(a.mail.slice(1))) || null;
}
/* the roster names to try for this email: the one written in HUB_STAFF, else the part before the @ and before any dot */
export function namesFor(email, entry) {
  if (entry && entry.name) return [entry.name];
  const local = String(email || '').split('@')[0];
  return [...new Set([local, local.split('.')[0]].map(v => v.replace(/[^A-Za-z ]/g, '').trim()).filter(Boolean))];
}
const roster = (globalThis.__hubRoster ||= new Map());
const TTL = 60000;
/* the active roster row for a name ({ name, role }), or null. A database that cannot answer throws. */
export async function onRoster(name) {
  const clean = String(name || '').replace(/[^A-Za-z ]/g, '').trim();
  if (!clean) return null;
  if (mode !== 'supabase') return { name: clean, role: 'SMM' };
  const hit = roster.get(clean.toLowerCase());
  if (hit && Date.now() - hit.at < TTL) return hit.row;
  const { data, error } = await (await supa()).from('team_members').select('name,role').eq('active', true).ilike('name', clean).limit(1);
  if (error) throw error;
  const row = data && data.length ? { name: data[0].name, role: data[0].role || '' } : null;
  if (roster.size > 500) roster.clear();
  roster.set(clean.toLowerCase(), { row, at: Date.now() });
  return row;
}
/* is the person a team token names still let in? */
export async function teamStillIn(email, name) {
  if (mode !== 'supabase') return true;
  return !!allowed(email) && !!(await onRoster(name));
}
