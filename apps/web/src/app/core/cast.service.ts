import { Injectable, signal, computed } from '@angular/core';
import { Cast } from './models';

/* The cast is the only thing that differs between clients. In the Hub it arrives with
   the login (the API sends it beside the session token). The static demo still loads
   casts/<slug>.json. The page itself is black and white for every client. */
export interface HubConfig { api: string; bbWa?: string; }
@Injectable({ providedIn: 'root' })
export class CastService {
  readonly cast = signal<Cast | null>(null);
  readonly config = signal<HubConfig>({ api: '', bbWa: '94767412531' });
  readonly slug = computed(() => this.cast()?.slug || '');
  readonly words = computed(() => this.cast()?.words || {});
  readonly apiMode = computed(() => !!this.config().api);

  async loadConfig(){
    try { const r = await fetch('config.json', { cache: 'no-cache' }); if (r.ok) this.config.set({ api: '', bbWa: '94767412531', ...(await r.json()) }); } catch {}
    /* the address may name another API ONLY on a developer's own machine. Anywhere else a link could
       point the door at a stranger's server, and the door sends the business name and the code. */
    const q = new URLSearchParams(location.search).get('api');
    if (q && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(q) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) this.config.set({ ...this.config(), api: q.replace(/\/$/, '') });
  }
  /* static demo path: the cast file named in the address, or the last one used */
  async loadStatic(slug?: string): Promise<Cast | null> {
    const s = slug || new URLSearchParams(location.search).get('c') || '';
    if (!/^[a-z0-9-]{2,40}$/.test(s)) return null;
    try {
      const res = await fetch(`casts/${s}.json`, { cache: 'no-cache' });
      if (!res.ok) return null;
      const cast = await res.json() as Cast; this.use(cast); return cast;
    } catch { return null; }
  }
  use(cast: Cast){ this.apply(cast); this.cast.set(cast); }
  clear(){ this.cast.set(null); }

  apply(cast: Cast) {
    /* BLACK AND WHITE (4 Dec 2026): the Hub no longer takes a colour from the client. brand.hex stays in the
       cast for the client's own logo tile and is not read here; every colour lives in styles.css. */
    document.title = `${cast.name} · The Hub`;
    const m = document.getElementById('manifest') as HTMLLinkElement | null;
    if (m) {
      const man = { name: `${cast.name} · The Hub`, short_name: cast.short || cast.name, start_url: `./?src=app`, display: 'standalone', background_color: '#08080a', theme_color: '#faf9f5',
        icons: [{ src: new URL('icon-192.png', location.href).href, sizes: '192x192', type: 'image/png' }, { src: new URL('icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }, { src: new URL('icon-maskable-512.png', location.href).href, sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
      m.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(man));
    }
  }
  /* the client's group with BB when one is set, else BB's own line with a first line
     written for them. Never the client's own number. */
  whatsapp(text: string): string {
    const c = this.cast(); if (!c) return '';
    if (c.bb?.group && /^https:\/\/chat\.whatsapp\.com\//.test(c.bb.group)) return c.bb.group;
    const n = c.bb?.wa || this.config().bbWa; if (!n) return '';
    return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
  }
  isGroup(){ return !!this.cast()?.bb?.group; }
  /* the client's WhatsApp group as BB's admin set it (scripts/group.mjs), its invite address only; '' when none is set */
  group(): string { const m = /^https:\/\/chat\.whatsapp\.com\/([A-Za-z0-9]{10,})/.exec(this.cast()?.bb?.group || ''); return m ? 'https://chat.whatsapp.com/' + m[1] : ''; }
  word(k: string, fallback: string) { return this.words()[k] || fallback; }
  /* nothing yet, written with its currency and never split from it */
  zero() { return `${this.word('currency', 'LKR')}\u00a00`; }
  money(n: number) { const cur = this.word('currency', 'LKR'); return n ? `${cur}\u00a0${Math.round(n).toLocaleString('en-GB')}` : ''; }
  moneyShort(n: number) { const cur = this.word('currency', 'LKR'); if (!n) return ''; if (n >= 1e6) return `${cur}\u00a0${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M`; if (n >= 1e3) return `${cur}\u00a0${Math.round(n / 1e3)}K`; return `${cur}\u00a0${Math.round(n)}`; }
}
