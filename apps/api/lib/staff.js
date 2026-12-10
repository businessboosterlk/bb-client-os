/* THE TEAM'S DOOR (Stage 2, 25 Oct 2026). BB runs every client's Hub from its own systems (Thulaib, 25 Oct: "anything that we
   need to manage, upload or anything like that, we do it from our current systems"). The system's own sign in is checked here,
   the person must be on the active team, and the answer is a Hub token for one client on Business Booster's side. */
import { mode, supa } from './store.js';
import { issue, topicFor } from './auth.js';
import { allowed, namesFor, onRoster } from './team.js';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

async function staffFrom(req) {
  const auth = req.headers.get('authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';

  if (mode === 'memory') {
    if (process.env.HUB_STAFF_TEST_TOKEN && process.env.HUB_STAFF_TEST_TOKEN === bearer) {
      return { name: 'Tiana', role: 'SMM', email: 'tiana@test.local' };
    }
    return null;
  }
  if (!bearer) return null;

  const s = await supa();
  const { data, error } = await s.auth.getUser(bearer);
  const user = data && data.user;
  if (error || !user) return null;
  /* a CONFIRMED email on the HUB_STAFF list (lib/team.js), then the active roster. The profile's own name and role, which
     the person can edit, are never read. */
  if (!user.email || !user.email_confirmed_at) return null;
  const entry = allowed(user.email);
  if (!entry) return null;
  for (const name of namesFor(user.email, entry)) {
    const member = await onRoster(name);
    if (member) return { name: member.name, role: member.role, email: user.email.toLowerCase() };
  }
  return null;
}

const ROLE_WORDS = { SMM: 'Social media manager', COO: 'Operations', CEO: 'Business Booster', Graphic: 'Design', Video: 'Video', Dev: 'Web' };
export function roleWords(role) {
  return ROLE_WORDS[role] || (/social|smm/i.test(role || '') ? 'Social media manager' : 'Business Booster');
}

async function clientsWithApp() {
  if (mode === 'memory') {
    const dir = process.env.HUB_CASTS_DIR ? path.resolve(process.env.HUB_CASTS_DIR) : path.resolve(process.cwd(), '..', '..', 'casts');
    const files = await readdir(dir);
    const clients = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const config = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
      if (config.bb && config.bb.client_id) {
        clients.push({ clientId: String(config.bb.client_id), slug: config.slug, name: config.name });
      }
    }
    return clients;
  }

  const { data } = await (await supa())
    .from('os_clients')
    .select('slug,name,config')
    .eq('active', true)
    .limit(500);
  return (data || [])
    .filter((c) => c.config?.bb?.client_id)
    .map((c) => ({ clientId: String(c.config.bb.client_id), slug: c.slug, name: c.name }));
}

export async function staffHubs(req) {
  const who = await staffFrom(req);
  if (!who) {
    return Response.json({ error: 'Sign in to the team first.' }, { status: 401 });
  }
  return Response.json(await clientsWithApp());
}

export async function staffToken(req) {
  const who = await staffFrom(req);
  if (!who) {
    return Response.json({ error: 'Sign in to the team first.' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const clientId = String(body.clientId || '');
  const hub = (await clientsWithApp()).find((c) => c.clientId === clientId);
  if (!hub) {
    return Response.json({ error: 'This client has no app yet.' }, { status: 404 });
  }

  /* the roster keeps some names in capitals (THULAIB): the client sees Thulaib */
  const w = who.name.split(' ')[0]; const first = w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  /* staff: who to check again on every request (lib/auth.js), the roster name and the email that let them in */
  const person = { id: null, name: first, role: roleWords(who.role), side: 'bb', staff: { name: who.name, email: who.email } };
  const live = process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY
    ? { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY, topic: topicFor(hub.slug) }
    : null;

  return Response.json({
    token: issue(hub.slug, person),
    slug: hub.slug,
    name: hub.name,
    me: { name: person.name, role: person.role, side: 'bb' },
    live
  });
}
