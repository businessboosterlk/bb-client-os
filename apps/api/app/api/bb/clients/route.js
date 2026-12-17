/* BB's own door for onboarding. X-BB-Admin header. Creates or updates a client with its config.
   SINCE STAGE 2 (24 Oct 2026) IT MINTS NO CODES: the door reads people from os_people, one named person per code, added
   through /api/bb/people. The old two seat codes would never have opened the door, so none are minted. */
import { isAdmin, deny } from '../../../../lib/auth.js';
import { mode, supa } from '../../../../lib/store.js';
import { hashCode, newCode, norm, groupLink } from '../../../../lib/clients.js';
export const dynamic = 'force-dynamic';
export async function POST(req){
  if (!isAdmin(req)) return deny('BB admin only', 403);
  if (mode !== 'supabase') return Response.json({ error: 'Onboarding needs supabase mode' }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const slug = norm(b.slug); if (!/^[a-z0-9-]{2,40}$/.test(slug) || !b.name || !b.cast) return Response.json({ error: 'slug, name and cast are required' }, { status: 400 });
  const s = await supa();
  const { data: existing } = await s.from('os_clients').select('seats,config').eq('slug', slug).maybeSingle();
  /* re-running onboarding to update a client's settings must NEVER lock their team out:
     codes are kept unless rotate is asked for, or the client is new */
  const seats = existing?.seats || [];
  /* a WhatsApp group invite is a key: it lives only here, never in the public repo */
  const bb = { ...(b.cast.bb || {}) };
  if (b.group) {
    const g = groupLink(b.group);
    if (!g) return Response.json({ error: 'group must be a chat.whatsapp.com invite link' }, { status: 400 });
    bb.group = g;
  } else if (existing?.config?.bb?.group) bb.group = existing.config.bb.group;
  const aliases = [...new Set([slug, ...(Array.isArray(b.aliases) ? b.aliases : []).map(norm)].filter(Boolean))];
  /* the door matches what a person types against every client's names: one name must open one client only
     (end to end review, 10 Dec 2026: two clients sharing a name opened whichever the database happened to return) */
  const odd = aliases.filter(a => !/^[a-z0-9.-]{1,80}$/.test(a));
  if (odd.length) return Response.json({ error: 'a name may hold letters, digits, dots and hyphens only: ' + odd.join(', ') }, { status: 400 });
  const { data: clash, error: clashErr } = await s.from('os_clients').select('slug,aliases').neq('slug', slug)
    .or(`slug.in.(${aliases.join(',')}),aliases.ov.{${aliases.join(',')}}`).limit(20);
  if (clashErr) return Response.json({ error: clashErr.message }, { status: 500 });
  if (clash && clash.length) {
    const taken = aliases.filter(a => clash.some(c => c.slug === a || (c.aliases || []).includes(a)));
    return Response.json({ error: 'already the name of another client: ' + taken.join(', ') + ' (' + clash.map(c => c.slug).join(', ') + ')' }, { status: 409 });
  }
  const { error } = await s.from('os_clients').upsert({ slug, name: b.name, aliases, config: { ...b.cast, slug, name: b.name, bb }, seats, active: true, updated_at: new Date().toISOString() });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ slug, aliases, people: 'add them with POST /api/bb/people', group: !!bb.group });
}
export async function GET(req){
  if (!isAdmin(req)) return deny('BB admin only', 403);
  if (mode !== 'supabase') return Response.json([]);
  const db = await supa(), data = [];
  for (let off = 0; off < 100000; off += 1000) {
    const { data: page, error } = await db.from('os_clients').select('slug,name,aliases,active,updated_at,seats').order('slug', { ascending: true }).range(off, off + 999);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    data.push(...page);
    if (page.length < 1000) break;
  }
  return Response.json(data.map(c => ({ ...c, seats: (c.seats || []).map(s => ({ label: s.label, issued_at: s.issued_at, revoked: !!s.revoked })) })));
}
/* THE GROUP ONLY (16 Dec 2026), so BB's admin sets or clears a client's WhatsApp group without sending the whole settings
   again: PATCH {slug, group} with an invite link, or group: null to take it away. The app's WhatsApp button and Send to
   WhatsApp on a message both open it. Used by scripts/group.mjs. */
export async function PATCH(req){
  if (!isAdmin(req)) return deny('BB admin only', 403);
  if (mode !== 'supabase') return Response.json({ error: 'Groups need supabase mode' }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const slug = norm(b.slug);
  if (!/^[a-z0-9-]{2,40}$/.test(slug) || !('group' in b)) return Response.json({ error: 'slug and group (an invite link, or null) are required' }, { status: 400 });
  const g = b.group === null ? '' : groupLink(b.group);
  if (b.group !== null && !g) return Response.json({ error: 'group must be a chat.whatsapp.com invite link' }, { status: 400 });
  const s = await supa();
  const { data: c, error: readErr } = await s.from('os_clients').select('config').eq('slug', slug).maybeSingle();
  if (readErr) return Response.json({ error: readErr.message }, { status: 500 });
  if (!c) return Response.json({ error: 'No client called ' + slug }, { status: 404 });
  const bb = { ...(c.config?.bb || {}) };
  if (g) bb.group = g; else delete bb.group;
  const { error } = await s.from('os_clients').update({ config: { ...(c.config || {}), bb }, updated_at: new Date().toISOString() }).eq('slug', slug);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ slug, group: !!g });
}
