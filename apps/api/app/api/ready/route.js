/* READY, NOT JUST RUNNING (end to end review, 10 Dec 2026). /api/health says the process answers; this says the Hub can
   actually let someone in: a session secret, a mode this build knows, the database answering with the server's key, and
   the team roster readable. The host's deploy check points HERE (scripts/deploy-railway.sh writes railway.json), so a deploy
   with a wrong or missing key never replaces the copy that works. It names no client and returns no row. */
import { mode, supa } from '../../../lib/store.js';
import { SECRET } from '../../../lib/auth.js';
import { oops } from '../../../lib/log.js';
export const dynamic = 'force-dynamic';
export async function GET(){
  const out = { ok: false, data: mode, secret: process.env.HUB_SECRET ? 'hub' : SECRET ? 'derived' : 'none', staff: !!process.env.HUB_STAFF, at: new Date().toISOString() };
  if (!SECRET) return Response.json({ ...out, why: 'no session secret' }, { status: 503 });
  if (mode !== 'supabase') return Response.json({ ...out, ok: true });
  try {
    const t0 = Date.now(), s = await supa();
    const [c, t] = await Promise.all([
      s.from('os_clients').select('slug', { head: true, count: 'exact' }).limit(1),
      s.from('team_members').select('id', { head: true, count: 'exact' }).limit(1)]);
    if (c.error) throw c.error;
    if (t.error) throw t.error;
    return Response.json({ ...out, ok: true, db_ms: Date.now() - t0 });
  } catch (e) {
    oops('ready', e);
    return Response.json({ ...out, why: 'the database did not answer' }, { status: 503 });
  }
}
