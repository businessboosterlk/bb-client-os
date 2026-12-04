import { Component, inject, computed, signal, OnInit } from '@angular/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CastService } from '../core/cast.service';
import { DataService, daysSince, niceDate, today, waLink } from '../core/data.service';
import { SessionService } from '../core/session.service';
import { WorkService } from '../core/work.service';
import { changeAsked } from '../core/work';
import { IconComponent } from '../ui/icon.component';
import { DrawerComponent } from '../ui/drawer.component';
import type { Enquiry, Deal, Task } from '../core/models';

/* TODAY (4 Dec 2026, from the brief "The Hub: what to build next"). The first screen after sign in: ONE list of what
   needs the owner now, each row with its action on it. Nothing else lives here: no videos, no charts.
   It is a view over records the Hub already holds (enquiries, follow ups, quiet deals, posts waiting for a yes,
   tasks for the client). No new table and no new column:
     "when will you get back" is a follow up (a Task with a due date)
     Booked  starts a deal and wins it, Lost sets the enquiry aside, Replied moves it to Talking.
   Only the owner sends a message to a customer: WhatsApp opens on the number and the owner writes there. */
function localDay(offset = 0){ const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const PROMISE = 'Get back to ';
interface Row { key: string; kind: 'due' | 'enquiry' | 'post' | 'task' | 'cold'; title: string; why: string; late: boolean; id?: string; e?: Enquiry; t?: Task; d?: Deal; }

@Component({
  selector: 'bb-today',
  standalone: true,
  imports: [RouterLink, FormsModule, IconComponent, DrawerComponent],
  template: `
    <!-- TO THE POINT (Thulaib, 4 Dec 2026): one short list. A row is a name, one line of why, and ONE button.
         Anything else that can be done to it is behind a tap on the row. Five rows show; the rest wait behind a word. -->
    <div class="ph"><div>
      <h1 class="t-h1">{{ greet() }}, {{ session.user() }}.</h1>
      <p>{{ count() ? (count() === 1 ? '1 thing needs you.' : count() + ' things need you.') : 'Nothing needs you right now.' }}</p>
    </div><div class="ph-right">
      <button class="btn" type="button" data-act="today-save-enquiry" (click)="openSave()"><bb-icon name="plus"/><span>Save {{ aWord() }}</span></button>
    </div></div>

    @if (data.loading()) { <div class="card skel" aria-busy="true" aria-label="Loading your day"><i></i><i></i><i></i></div> }

    @if (count()) {
      <div class="card rows">
        @for (r of shown(); track r.key) {
          <div class="row" [class.open]="openKey() === r.key">
            <button type="button" class="r-main" data-act="today-row" (click)="toggle(r.key)" [attr.aria-expanded]="openKey() === r.key">
              <strong>{{ r.title }}</strong>
              <span [class.late]="r.late">{{ r.why }}</span>
            </button>
            @switch (r.kind) {
              @case ('enquiry') {
                @if (wa(r.e!.phone, r.e!.name); as w) { <a class="btn ghost sm" data-act="today-whatsapp" [href]="w" target="_blank" rel="noreferrer"><bb-icon name="wa"/><span>Reply</span></a> }
                @else { <button class="btn ghost sm" type="button" data-act="today-row-more" (click)="toggle(r.key)">Mark</button> }
              }
              @case ('due') { <button class="btn ghost sm" type="button" data-act="today-task-done" [disabled]="busy()" (click)="done(r.t!)"><bb-icon name="check"/><span>Done</span></button> }
              @case ('post') { <button class="btn ghost sm" type="button" data-act="today-approve" [disabled]="busy()" (click)="approve(r.id!)"><bb-icon name="approve"/><span>Approve</span></button> }
              @case ('task') { <a class="btn ghost sm" data-act="today-task-open" routerLink="/tasks" [queryParams]="{ open: r.id }">Open</a> }
              @case ('cold') { <a class="btn ghost sm" data-act="today-cold-open" routerLink="/sales/pipeline" [queryParams]="{ open: r.id }">Open</a> }
            }
            @if (openKey() === r.key) {
              <div class="r-more">
                @switch (r.kind) {
                  @case ('enquiry') {
                    @if (r.e!.phone) { <a class="btn quiet sm" data-act="today-call" [href]="'tel:' + r.e!.phone"><bb-icon name="phone"/><span>Call</span></a> }
                    <button class="btn quiet sm" type="button" data-act="today-booked" [disabled]="busy()" (click)="booked(r.e!)">Booked</button>
                    <button class="btn quiet sm" type="button" data-act="today-replied" [disabled]="busy()" (click)="replied(r.e!)">Replied</button>
                    <button class="btn quiet sm" type="button" data-act="today-lost" [disabled]="busy()" (click)="lost(r.e!)">Lost</button>
                  }
                  @case ('due') { <button class="btn quiet sm" type="button" data-act="today-task-tomorrow" [disabled]="busy()" (click)="tomorrow(r.t!)">Move to tomorrow</button> }
                  @case ('post') { <a class="btn quiet sm" data-act="today-post-open" routerLink="/posts" [queryParams]="{ open: r.id }">Look at it first</a> }
                  @case ('cold') {
                    @if (r.d!.phone) {
                      <a class="btn quiet sm" data-act="today-cold-call" [href]="'tel:' + r.d!.phone" (click)="touched(r.d!)"><bb-icon name="phone"/><span>Call</span></a>
                      @if (wa(r.d!.phone, r.d!.name); as w) { <a class="btn quiet sm" data-act="today-cold-whatsapp" [href]="w" target="_blank" rel="noreferrer" (click)="touched(r.d!)"><bb-icon name="wa"/><span>WhatsApp</span></a> }
                    }
                  }
                }
              </div>
            }
          </div>
        }
        @if (rows().length > LIMIT) {
          <button type="button" class="all" data-act="today-show-all" (click)="all.set(!all())">{{ all() ? 'Show less' : 'Show all ' + rows().length }}</button>
        }
      </div>
    }

    @if (!count() && !data.loading()) {
      <div class="card clear">
        <span class="c-ic"><bb-icon name="check"/></span>
        <strong>All clear</strong>
        <p>{{ next() ? 'Next: ' + next()!.text + ', ' + niceDate(next()!.due) + '.' : 'Nothing is due. Save an enquiry when one comes in.' }}</p>
      </div>
    }

    <bb-drawer [open]="saving()" [title]="'New ' + word()" [message]="msg()" (closed)="saving.set(false)">
      <ng-template #body>
        <div class="form-grid">
          <div class="field span"><label for="td-wants">Paste the chat line, or type what they asked</label>
            <textarea id="td-wants" rows="3" [(ngModel)]="f.wants" (ngModelChange)="pasted()" placeholder="How much for two nights in January?" autocomplete="off"></textarea></div>
          <div class="field"><label for="td-phone">Phone number</label><input id="td-phone" type="tel" inputmode="tel" [(ngModel)]="f.phone" placeholder="077 123 4567" autocomplete="off" enterkeyhint="next"></div>
          <div class="field"><label for="td-name">Name, if you have it</label><input id="td-name" type="text" [(ngModel)]="f.name" placeholder="Nimal Perera" autocomplete="off" enterkeyhint="done"></div>
          <div class="field span"><label id="td-when">When will you get back?</label>
            <div class="seg wide" role="group" aria-labelledby="td-when">
              <button type="button" data-act="today-when-today" [class.on]="f.when === 'today'" (click)="f.when = 'today'">Today</button>
              <button type="button" data-act="today-when-tomorrow" [class.on]="f.when === 'tomorrow'" (click)="f.when = 'tomorrow'">Tomorrow</button>
              <button type="button" data-act="today-when-pick" [class.on]="f.when === 'pick'" (click)="f.when = 'pick'">Pick a day</button>
            </div>
            @if (f.when === 'pick') { <input class="pick" type="date" [(ngModel)]="f.date" [min]="day" aria-label="The day you will get back"> }
          </div>
        </div>
      </ng-template>
      <ng-template #foot>
        <button class="btn" type="button" data-act="today-enquiry-save" [disabled]="busy()" (click)="save()">Save {{ word() }}</button>
        <button class="btn quiet" type="button" data-act="today-enquiry-cancel" (click)="saving.set(false)">Cancel</button>
      </ng-template>
    </bb-drawer>`,
  styles: [`
    :host{display:block;max-width:640px}
    .rows{overflow:hidden}
    .row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 12px;padding:4px 14px 4px 0;border-top:1px solid var(--line)}
    .row:first-child{border-top:0}
    .r-main{min-width:0;min-height:60px;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:8px 0 8px 16px;border:0;background:none;text-align:left;font:inherit;color:inherit}
    .r-main strong{font-size:14px;font-weight:600;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .r-main span{font-size:12.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .r-main span.late{color:var(--red)}
    .row > .btn{min-height:38px}
    /* the rest of what can be done to a row, shown only when the row is tapped */
    .r-more{grid-column:1/-1;display:flex;gap:4px;flex-wrap:wrap;padding:0 0 10px 8px}
    .r-more .btn{min-height:38px;color:var(--ink-2)}
    .all{width:100%;min-height:44px;border:0;border-top:1px solid var(--line);background:none;font-size:13px;font-weight:600;color:var(--ink-2)}
    @media (hover:hover){.all:hover,.r-main:hover strong{color:var(--ink)}.all:hover{background:var(--surface-2)}}
    .clear{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:40px 20px;margin-top:6px}
    .c-ic{width:44px;height:44px;border-radius:50%;background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line);display:grid;place-items:center;--ico:20px;margin-bottom:4px}
    .clear strong{font-size:16px}.clear p{font-size:13.5px;color:var(--muted)}
    .upd{margin-top:14px;font-size:12px;color:var(--faint);font-variant-numeric:tabular-nums}
    .seg.wide{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}.seg.wide button{justify-content:center;min-height:40px}
    .pick{margin-top:8px}
    `]
})
export class TodayComponent implements OnInit {
  cast = inject(CastService); data = inject(DataService); session = inject(SessionService); work = inject(WorkService);
  private router = inject(Router); private route = inject(ActivatedRoute);
  niceDate = niceDate; wa = waLink;
  day = localDay();
  busy = signal(false); saving = signal(false); msg = signal('');
  readonly LIMIT = 5; all = signal(false); openKey = signal('');
  toggle(k: string){ this.openKey.set(this.openKey() === k ? '' : k); }
  f = { wants: '', phone: '', name: '', when: 'today' as 'today' | 'tomorrow' | 'pick', date: localDay(1) };

  ngOnInit(){ this.work.init();
    /* the phone bar's quick action lands here with ?add=1: open the sheet and spend the word */
    if (this.route.snapshot.queryParamMap.get('add')) { this.openSave(); this.router.navigate([], { relativeTo: this.route, queryParams: { add: null }, queryParamsHandling: 'merge', replaceUrl: true }); } }
  greet(){ const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  word(){ return this.cast.word('enquiry', 'enquiry').toLowerCase(); }
  aWord(){ const w = this.word(); return (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w; }

  /* the oldest first: the one that has waited longest is the one to answer */
  waiting = computed(() => [...this.data.waiting()].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '')));
  /* a follow up that only repeats an enquiry already on the list is said once, on the enquiry */
  private promisedNames = computed(() => new Set(this.data.dueTasks().filter(t => t.text.startsWith(PROMISE)).map(t => t.text.slice(PROMISE.length))));
  promised(e: Enquiry){ return this.promisedNames().has(e.name); }
  due = computed(() => { const names = new Set(this.waiting().map(e => PROMISE + e.name)); return this.data.dueTasks().filter(t => !names.has(t.text)).sort((a, b) => (a.due || '').localeCompare(b.due || '')); });
  posts = computed(() => this.work.available() && !this.work.isTeam() ? this.work.posts().filter(p => p.status === 'waiting' && !changeAsked(p)) : []);
  myTasks = computed(() => this.work.available() && !this.work.isTeam() ? this.work.tasks().filter(t => t.for === 'client' && t.stage !== 'done') : []);
  cold = computed(() => [...this.data.stale()].sort((a, b) => this.quiet(b) - this.quiet(a)).slice(0, 5));
  /* ONE LIST, the most pressing first: what was promised and is due, people with no reply, the agency's asks, quiet deals */
  rows = computed<Row[]>(() => [
    ...this.due().map(t => ({ key: 't' + t.id, kind: 'due' as const, title: t.text, why: t.due === this.day ? 'Due today' : 'Was due ' + niceDate(t.due), late: t.due! < this.day, t })),
    ...this.waiting().map(e => ({ key: 'e' + e.id, kind: 'enquiry' as const, title: e.name, why: (e.wants ? e.wants + ' · ' : '') + (this.promised(e) ? 'you promised today' : this.age(e) === 0 ? 'came in today' : 'waiting ' + this.age(e) + (this.age(e) === 1 ? ' day' : ' days')), late: this.age(e) >= 2, e })),
    ...this.posts().map(p => ({ key: 'p' + p.id, kind: 'post' as const, id: p.id, title: p.versions[p.versions.length - 1].head, why: p.platform + ' ' + p.kind.toLowerCase() + ' · waiting for your yes', late: false })),
    ...this.myTasks().map(t => ({ key: 'w' + t.id, kind: 'task' as const, id: t.id, title: t.title, why: t.due ? 'A task for you · by ' + niceDate(t.due) : 'A task for you', late: !!t.due && t.due < this.day })),
    ...this.cold().map(d => ({ key: 'd' + d.id, kind: 'cold' as const, id: d.id, title: d.name, why: this.quiet(d) + ' days quiet' + (d.value ? ' · ' + this.cast.money(d.value) : ''), late: true, d })),
  ]);
  shown = computed(() => this.all() ? this.rows() : this.rows().slice(0, this.LIMIT));
  count = computed(() => this.rows().length);
  next = computed(() => this.data.openTasks().filter(t => t.due && t.due > today()).sort((a, b) => a.due!.localeCompare(b.due!))[0] || null);
  updated = computed(() => { this.data.enquiries(); this.data.tasks(); this.data.deals(); this.work.book(); const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; });

  age(e: Enquiry){ return daysSince(e.createdAt); }
  quiet(d: Deal){ return daysSince(d.lastContactAt || d.stageAt || d.createdAt); }

  private async run(fn: () => Promise<void>){ if (this.busy()) return; this.busy.set(true); try { await fn(); } finally { this.busy.set(false); } }
  private async settle(e: Enquiry){ const t = this.data.tasks().find(x => !x.done && x.text === PROMISE + e.name); if (t) await this.data.toggleTask(t.id); }
  booked(e: Enquiry){ return this.run(async () => {
    const deal = await this.data.convertEnquiry(e); await this.data.moveDeal(deal.id, 'won'); await this.settle(e);
    this.data.toast(`${e.name} marked booked. Add the amount in Pipeline.`);
  }); }
  replied(e: Enquiry){ return this.run(async () => { await this.data.updateEnquiry(e.id, { status: 'contacted' }); await this.settle(e); this.data.toast(`${e.name} moved to Talking.`); }); }
  lost(e: Enquiry){ return this.run(async () => { await this.data.updateEnquiry(e.id, { status: 'closed' }); await this.settle(e); this.data.toast(`${e.name} set aside.`); }); }
  done(t: Task){ return this.run(async () => { await this.data.toggleTask(t.id); }); }
  tomorrow(t: Task){ return this.run(async () => { await this.data.updateTask(t.id, { due: localDay(1) }); this.data.toast('Moved to tomorrow.'); }); }
  touched(d: Deal){ this.data.updateDeal(d.id, { lastContactAt: new Date().toISOString() }); }
  approve(id: string){ return this.run(async () => { const p = await this.work.approve(id); if (p) this.data.toast('Approved. It goes out as planned.'); }); }

  openSave(){ this.f = { wants: '', phone: '', name: '', when: 'today', date: localDay(1) }; this.msg.set(''); this.saving.set(true); }
  /* a pasted chat line often carries the number: lift it into its own box, once, when that box is empty */
  pasted(){ if (this.f.phone) return; const m = /(?:\+?94|0)\s?7\d(?:[\s-]?\d){7}/.exec(this.f.wants); if (m) { this.f.phone = m[0].replace(/[\s-]/g, ''); this.f.wants = this.f.wants.replace(m[0], '').replace(/\s{2,}/g, ' ').trim(); } }
  save(){ return this.run(async () => {
    const wants = this.f.wants.trim(), phone = this.f.phone.trim(), name = this.f.name.trim() || phone;
    if (!name) { this.msg.set('Add a phone number or a name, so you can find them again.'); return; }
    const due = this.f.when === 'today' ? localDay() : this.f.when === 'tomorrow' ? localDay(1) : this.f.date;
    if (!due) { this.msg.set('Pick the day you will get back.'); return; }
    const src = (this.cast.cast()?.sources || []).find(s => /whatsapp/i.test(s)) || 'WhatsApp';
    await this.data.addEnquiry({ name, phone, wants, source: src });
    /* the promise is a follow up, so it is on the Follow ups screen too and comes back here on its day */
    await this.data.addTask({ text: PROMISE + name, due });
    this.saving.set(false);
    const w = waLink(phone, this.f.name.trim());
    if (w) this.data.toast('Saved. It is on Today.', w, 'Open WhatsApp'); else this.data.toast('Saved. It is on Today.');
  }); }
}
