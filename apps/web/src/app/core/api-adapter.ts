import type { Table } from './models';

/* The Hub adapter for the Sales book: every call carries the seat's token. A write that cannot reach the server is kept
   in an outbox in this browser and replayed the next time one succeeds, so a dropped signal loses nothing. A 401 means
   the seat is gone: back to the door. Kept apart from DataService, with no Angular in it, so Node can run it against the
   real API (end to end review, 10 Dec 2026). */
export interface Adapter {
  list<T>(t: Table): Promise<T[]>;
  create<T>(t: Table, row: Partial<T>): Promise<T>;
  update<T>(t: Table, id: string, patch: Partial<T>): Promise<T | null>;
  remove(t: Table, id: string): Promise<void>;
}
export const PAGE = 500;
export const now = () => new Date().toISOString();
export const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* an answer a retry can never change: the server read the write and refused it */
const permanent = (status: number) => status >= 400 && status < 500 && status !== 408 && status !== 429;
interface Queued { path: string; method: string; body?: string; local?: string; }
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export class ApiAdapter implements Adapter {
  onAuthLost?: () => void;
  onOffline?: (n: number) => void;
  /* writes the server refused for good, so the person is told instead of a count that never reaches nought */
  onDropped?: (n: number) => void;
  /* rows made offline now carry the server's ids: the screen should read the book again */
  onSynced?: () => void;
  private base: string;
  private slug: string;
  private token: () => string;
  constructor(base: string, slug: string, token: () => string) { this.base = base; this.slug = slug; this.token = token; }

  private outKey() { return 'hub_outbox_' + this.slug; }
  private outbox(): Queued[] { try { return JSON.parse(localStorage.getItem(this.outKey()) || '[]'); } catch { return []; } }
  private setOutbox(q: Queued[]) { try { localStorage.setItem(this.outKey(), JSON.stringify(q)); } catch {} this.onOffline?.(q.length); }

  /* THE DEVICE ID AND THE SERVER ID. A row made with no signal is given an id on the device; the server gives it another
     when the write lands. Until 10 Dec 2026 every later change to that row (an edit, a move to Won, the activity logged
     against it, the enquiry pointing at the deal) still named the device id, the server answered Not found, and the write
     sat in the outbox for ever. Each device id is now swapped for the server's, in the address and in the body. */
  private mapKey() { return 'hub_idmap_' + this.slug; }
  private ids(): Record<string, string> { try { return JSON.parse(localStorage.getItem(this.mapKey()) || '{}'); } catch { return {}; } }
  private remember(local: string, server: string) {
    const m = this.ids(); m[local] = server;
    const keys = Object.keys(m); for (const k of keys.slice(0, Math.max(0, keys.length - 500))) delete m[k];
    try { localStorage.setItem(this.mapKey(), JSON.stringify(m)); } catch {}
  }
  private swapPath(path: string) { const m = this.ids(); return path.split('/').map(p => m[p] || p).join('/'); }
  private swapBody(body?: string) {
    if (!body) return body;
    const m = this.ids(); if (!Object.keys(m).length) return body;
    const walk = (v: any): any => typeof v === 'string' ? (m[v] || v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
    try { return JSON.stringify(walk(JSON.parse(body))); } catch { return body; }
  }

  private async go<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.base}/api/${this.slug}/${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.token(), ...(init?.headers || {}) } });
    if (res.status === 401) { this.onAuthLost?.(); throw new HttpError(401, '401'); }
    if (res.status === 204) return null as T;
    if (!res.ok) throw new HttpError(res.status, `${res.status} on ${path}`);
    return res.json();
  }

  /* ONE FLUSH AT A TIME. Five lists are read at once when the connection returns and each one used
     to replay the outbox for itself, so one customer written offline reached the server five times
     (the data run, 28 Sep 2026). Everyone who asks while a flush is running waits on that one. */
  /* Someone who asks WHILE a flush runs gets one more after it, shared by everyone else who asks meanwhile: the running one
     read the outbox before their write was in it, or started before the signal came back. */
  private flushing: Promise<void> | null = null;
  private again: Promise<void> | null = null;
  flush(): Promise<void> {
    if (this.flushing) return this.again ||= this.flushing.then(() => { this.again = null; return this.flush(); });
    this.flushing = this.replay().finally(() => { this.flushing = null; });
    return this.flushing;
  }
  /* IN ORDER, AND STOPPING AT THE FIRST WRITE THAT CANNOT GO YET: a change must never reach the server before the row it
     changes. A write the server refuses for good is let go and counted, never retried for ever. */
  private async replay() {
    const q = this.outbox(); if (!q.length) return;
    let dropped = 0, made = 0, i = 0;
    for (; i < q.length; i++) {
      const w = q[i];
      try {
        const r = await this.go<any>(this.swapPath(w.path), { method: w.method, body: this.swapBody(w.body) });
        if (w.local && r && typeof r.id === 'string') { this.remember(w.local, r.id); made++; }
      } catch (e: any) {
        if (e?.status && e.status !== 401 && permanent(e.status)) { dropped++; continue; }
        break;
      }
    }
    /* keep what did not go, and whatever was written to the outbox while this replay was running */
    this.setOutbox([...q.slice(i), ...this.outbox().slice(q.length)]);
    if (dropped) this.onDropped?.(dropped);
    if (made) this.onSynced?.();
  }

  private queue(w: Queued) { this.setOutbox([...this.outbox(), w]); }
  private async write<T>(path: string, method: string, body?: any, fallback?: T, local?: string): Promise<T> {
    const raw = body ? JSON.stringify(body) : undefined;
    /* something is still waiting: this write joins the end of the line rather than overtaking it */
    if (this.outbox().length) { this.queue({ path, method, body: raw, local }); await this.flush(); return fallback as T; }
    try {
      const r = await this.go<T>(this.swapPath(path), { method, body: this.swapBody(raw) });
      this.flush();
      return r;
    } catch (e: any) {
      if (e?.status === 401) throw e;
      if (e?.status && permanent(e.status)) { this.onDropped?.(1); return fallback as T; }
      this.queue({ path, method, body: raw, local });
      return fallback as T;
    }
  }

  /* THE DATABASE HANDS OVER 1,000 ROWS AT MOST AND SAYS NOTHING. Every list read names a limit and
     pages with an offset until a short page comes back, so row 1,001 is never silently lost. */
  async list<T>(t: Table) {
    await this.flush();
    const out: T[] = [];
    for (let off = 0; off < 500000; off += PAGE) {
      const page = await this.go<T[]>(`${t}?limit=${PAGE}&offset=${off}`);
      if (!Array.isArray(page)) break;
      out.push(...page);
      if (page.length < PAGE) break;
    }
    return out;
  }
  create<T>(t: Table, row: Partial<T>) { const local = { ...row, id: uid(), createdAt: now(), updatedAt: now() } as T; return this.write<T>(t, 'POST', local, local, (local as any).id); }
  update<T>(t: Table, id: string, patch: Partial<T>) { return this.write<T | null>(`${t}/${id}`, 'PATCH', patch, null); }
  async remove(t: Table, id: string) { await this.write(`${t}/${id}`, 'DELETE'); }
}
