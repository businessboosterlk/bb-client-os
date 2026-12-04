import { Component, inject, computed, signal, OnInit } from '@angular/core';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CastService } from '../core/cast.service';
import { DataService, daysSince, niceDate, longDate, today, waLink } from '../core/data.service';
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

@Component({
  selector: 'bb-today',
  standalone: true,
  imports: [RouterLink, FormsModule, IconComponent, DrawerComponent],
  template: `
    <div class="ph"><div>
      <p class="t-small">{{ dateLine }}</p>
      <h1 class="t-h1">{{ greet() }}, {{ session.user() }}.</h1>
      <p>{{ count() ? (count() === 1 ? '1 thing needs you.' : count() + ' things need you.') : 'Nothing needs you right now.' }}</p>
    </div><div class="ph-right">
      <button class="btn" type="button" data-act="today-save-enquiry" (click)="openSave()"><bb-icon name="plus"/><span>Save {{ aWord() }}</span></button>
    </div></div>

    @if (data.loading()) { <div class="card skel" aria-busy="true" aria-label="Loading your day"><i></i><i></i><i></i></div> }

    @if (waiting().length) {
      <section class="grp" aria-label="No reply yet">
        <h2 class="lab">No reply yet <em>{{ waiting().length }}</em></h2>
        @for (e of waiting(); track e.id) {
          <article class="row card">
            <div class="r-main">
              <strong>{{ e.name }}</strong>
              <span>{{ e.wants || 'New ' + word() }}</span>
              <span class="when" [class.late]="age(e) >= 2">{{ promised(e) ? 'You promised today' : age(e) === 0 ? 'Came in today' : 'Waiting ' + age(e) + (age(e) === 1 ? ' day' : ' days') }}{{ e.source ? ' · ' + e.source : '' }}</span>
            </div>
            <div class="r-acts">
              @if (e.phone) {
                <a class="btn ghost sm" data-act="today-call" [href]="'tel:' + e.phone"><bb-icon name="phone"/><span>Call</span></a>
                @if (wa(e.phone, e.name); as w) { <a class="btn ghost sm" data-act="today-whatsapp" [href]="w" target="_blank" rel="noreferrer"><bb-icon name="wa"/><span>WhatsApp</span></a> }
              }
            </div>
            <div class="r-out" role="group" [attr.aria-label]="'What happened with ' + e.name">
              <button type="button" data-act="today-booked" [disabled]="busy()" (click)="booked(e)">Booked</button>
              <button type="button" data-act="today-replied" [disabled]="busy()" (click)="replied(e)">Replied</button>
              <button type="button" data-act="today-lost" [disabled]="busy()" (click)="lost(e)">Lost</button>
            </div>
          </article>
        }
      </section>
    }

    @if (due().length) {
      <section class="grp" aria-label="Due today">
        <h2 class="lab">Due today <em>{{ due().length }}</em></h2>
        @for (t of due(); track t.id) {
          <article class="row card">
            <div class="r-main">
              <strong>{{ t.text }}</strong>
              <span class="when" [class.late]="t.due! < day">{{ t.due === day ? 'Due today' : 'Was due ' + niceDate(t.due) }}</span>
            </div>
            <div class="r-acts">
              <button class="btn sm" type="button" data-act="today-task-done" (click)="done(t)"><bb-icon name="check"/><span>Done</span></button>
              <button class="btn ghost sm" type="button" data-act="today-task-tomorrow" (click)="tomorrow(t)">Tomorrow</button>
            </div>
          </article>
        }
      </section>
    }

    @if (posts().length || myTasks().length) {
      <section class="grp" aria-label="From the agency">
        <h2 class="lab">From Business Booster <em>{{ posts().length + myTasks().length }}</em></h2>
        @for (p of posts(); track p.id) {
          <article class="row card">
            <div class="r-main">
              <strong>{{ p.versions[p.versions.length - 1].head }}</strong>
              <span>{{ p.platform }} {{ p.kind.toLowerCase() }}</span>
              <span class="when">Waiting for your yes</span>
            </div>
            <div class="r-acts">
              <button class="btn sm" type="button" data-act="today-approve" [disabled]="busy()" (click)="approve(p.id)"><bb-icon name="approve"/><span>Approve</span></button>
              <a class="btn ghost sm" data-act="today-post-open" routerLink="/posts" [queryParams]="{ open: p.id }">Look</a>
            </div>
          </article>
        }
        @for (t of myTasks(); track t.id) {
          <article class="row card">
            <div class="r-main">
              <strong>{{ t.title }}</strong>
              <span class="when" [class.late]="!!t.due && t.due < day">{{ t.due ? 'By ' + niceDate(t.due) : 'A task for you' }}</span>
            </div>
            <div class="r-acts">
              <a class="btn ghost sm" data-act="today-task-open" routerLink="/tasks" [queryParams]="{ open: t.id }">Open</a>
            </div>
          </article>
        }
      </section>
    }

    @if (cold().length) {
      <section class="grp" aria-label="Going cold">
        <h2 class="lab">Going cold <em>{{ cold().length }}</em></h2>
        @for (d of cold(); track d.id) {
          <article class="row card">
            <div class="r-main">
              <strong>{{ d.name }}</strong>
              <span>{{ d.nextStep || d.wants || 'No next step written' }}</span>
              <span class="when late">{{ quiet(d) }} days quiet{{ d.value ? ' · ' + cast.money(d.value) : '' }}</span>
            </div>
            <div class="r-acts">
              @if (d.phone) {
                <a class="btn ghost sm" data-act="today-cold-call" [href]="'tel:' + d.phone" (click)="touched(d)"><bb-icon name="phone"/><span>Call</span></a>
                @if (wa(d.phone, d.name); as w) { <a class="btn ghost sm" data-act="today-cold-whatsapp" [href]="w" target="_blank" rel="noreferrer" (click)="touched(d)"><bb-icon name="wa"/><span>WhatsApp</span></a> }
              }
              <a class="btn ghost sm" data-act="today-cold-open" routerLink="/sales/pipeline" [queryParams]="{ open: d.id }">Open</a>
            </div>
          </article>
        }
      </section>
    }

    @if (!count() && !data.loading()) {
      <div class="card clear">
        <span class="c-ic"><bb-icon name="check"/></span>
        <strong>All clear</strong>
        <p>{{ next() ? 'Next: ' + next()!.text + ', ' + niceDate(next()!.due) + '.' : 'Nothing is due. Save an enquiry when one comes in.' }}</p>
      </div>
    }

    <p class="upd">Updated {{ updated() }}</p>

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
    :host{display:block;max-width:760px}
    .grp{margin-top:22px}.grp:first-of-type{margin-top:6px}
    .lab{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--muted);margin-bottom:8px}
    .lab em{font-style:normal;font-size:11px;font-weight:600;color:var(--ink-2);background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line);border-radius:999px;padding:1px 7px;font-variant-numeric:tabular-nums}
    .row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 14px;align-items:center;padding:14px 16px;margin-bottom:8px}
    .r-main{min-width:0;display:flex;flex-direction:column;gap:2px}
    .r-main strong{font-size:14.5px;font-weight:600;letter-spacing:-.01em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
    .r-main span{font-size:13px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .r-main .when{font-size:12px;font-weight:500;color:var(--ink-2)}.r-main .when.late{color:var(--red)}
    .r-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
    .r-acts .btn{min-height:40px}
    /* what happened: three equal answers under the row, one tap each */
    .r-out{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding-top:10px;border-top:1px solid var(--line)}
    .r-out button{min-height:40px;border:1px solid var(--line-2);border-radius:8px;background:var(--surface);font-size:12.5px;font-weight:600;color:var(--ink-2);transition:background var(--dur) var(--ease),color var(--dur) var(--ease)}
    @media (hover:hover){.r-out button:hover{background:var(--surface-2);color:var(--ink)}}
    .r-out button:disabled{opacity:.5}
    .clear{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:40px 20px;margin-top:6px}
    .c-ic{width:44px;height:44px;border-radius:50%;background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line);display:grid;place-items:center;--ico:20px;margin-bottom:4px}
    .clear strong{font-size:16px}.clear p{font-size:13.5px;color:var(--muted)}
    .upd{margin-top:18px;font-size:12px;color:var(--faint);font-variant-numeric:tabular-nums}
    .seg.wide{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}.seg.wide button{justify-content:center;min-height:40px}
    .pick{margin-top:8px}
    @media (max-width:640px){
      .row{grid-template-columns:minmax(0,1fr)}
      .r-acts{justify-content:flex-start}.r-acts .btn{flex:1 1 0}
    }`]
})
export class TodayComponent implements OnInit {
  cast = inject(CastService); data = inject(DataService); session = inject(SessionService); work = inject(WorkService);
  private router = inject(Router); private route = inject(ActivatedRoute);
  niceDate = niceDate; wa = waLink;
  day = localDay(); dateLine = longDate();
  busy = signal(false); saving = signal(false); msg = signal('');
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
  count = computed(() => this.waiting().length + this.due().length + this.posts().length + this.myTasks().length + this.cold().length);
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
