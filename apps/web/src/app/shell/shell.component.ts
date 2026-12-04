import { Component, inject, signal, computed, HostListener, OnInit, OnDestroy, effect } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, ActivatedRoute, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { CastService } from '../core/cast.service';
import { SessionService } from '../core/session.service';
import { DataService } from '../core/data.service';
import { IconComponent } from '../ui/icon.component';
import { BottomMenuComponent, MenuTab, MenuAction } from './bottom-menu.component';
import { ThemeService } from '../core/theme.service';
import { UpdateService } from '../core/update.service';
import { AskService } from '../core/ask.service';
import { SeenService } from '../core/seen.service';
import { WorkService } from '../core/work.service';

/* one colour at the top: the status strip and the browser chrome take the colour of
   the screen they sit on. Cream inside the app, the dark ink only on the door. */
export function setTop(color: string){
  document.documentElement.style.setProperty('--top', color);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', color);
}
export function pageColour(){ return getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#faf9f5'; }
interface NavItem { path: string; link: string; label: string; icon: string; badge?: () => number; }
type Group = 'work' | 'library' | 'sales';
interface NavGroup { key: Group; label: string; items: NavItem[]; }

/* The one shell. Desktop: a 232px rail with THREE collapsible groups (the work with Business Booster, Library, Sales),
   hairline dividers, the active screen on a 3px accent rail. Phone: a 56px glass topbar and ONE floating bar of five
   places, Chat, Posts, Tasks, Sales and Library (24 Oct 2026); Sales and Library open a panel of their screens. */
@Component({
  selector: 'bb-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, BottomMenuComponent],
  template: `
    <div class="scrim" [class.on]="railOpen()" (click)="setRail(false)"></div>
    <aside class="rail" [class.open]="railOpen()" [class.mini]="mini()" aria-label="Navigation">
      <div class="r-head">
        <div class="r-top">
          <img class="r-mark bb-mark" src="assets/bb-logo-600.png" alt="Business Booster" width="834" height="338">
          <button class="x r-fold" type="button" data-act="rail-fold" (click)="fold()" [attr.aria-label]="mini() ? 'Open the side bar' : 'Close the side bar'" [attr.aria-expanded]="!mini()" [attr.title]="mini() ? 'Open the side bar' : 'Close the side bar'">
            <bb-icon name="board"/>
          </button>
        </div>
        <a class="r-client" routerLink="/chat" data-act="rail-home" (click)="setRail(false)" [attr.aria-label]="(cast.cast()?.name || '') + ', home'">
          @if (cast.cast()?.brand?.logo && !wide()) { <img [src]="cast.cast()!.brand.logo" alt="" (load)="fit($event)" (error)="wide.set(true)"> }
          @else { <span class="r-mono">{{ (cast.cast()?.name || '?').slice(0, 1) }}</span> }
          <span class="r-name"><strong>{{ cast.cast()?.name }}</strong><em>The Hub</em></span>
        </a>
      </div>
      @for (g of groups; track g.key; let last = $last) {
        <div class="grp" [class.off]="collapsed().has(g.key)">
          <button class="grp-h" type="button" [attr.data-act]="'rail-group-' + g.key" (click)="toggle(g.key)" [attr.aria-expanded]="!collapsed().has(g.key)">
            <span>{{ g.label }}</span><bb-icon name="chevd" class="chev"/>
          </button>
          <nav><div>
            @for (it of g.items; track it.path) {
              <a [routerLink]="it.link" routerLinkActive="on" ariaCurrentWhenActive="page" [attr.data-act]="'rail-' + it.link.slice(1).replace('/', '-')" (click)="setRail(false)" [attr.title]="mini() ? it.label : null">
                <bb-icon [name]="it.icon"/><span>{{ it.label }}</span>
                @if (it.badge && it.badge() > 0) { <span class="nb">{{ it.badge() }}</span> }
              </a>
            }
          </div></nav>
        </div>
      }
      <div class="r-foot">
        <span class="avatar">{{ session.initial() }}</span>
        <span class="who"><strong>{{ session.user() }}</strong><em>{{ role() }}</em></span>
        <button class="x" type="button" data-act="rail-theme" (click)="theme.toggle()" [attr.aria-label]="theme.dark() ? 'Day mode' : 'Night mode'" [attr.aria-pressed]="theme.dark()"><bb-icon [name]="theme.dark() ? 'sun' : 'moon'"/></button>
        <button class="x" type="button" data-act="rail-sign-out" (click)="out()" aria-label="Sign out"><bb-icon name="out"/></button>
      </div>
      <p class="r-build">Build {{ update.build }}</p>
    </aside>

    <div class="main">
      <header class="topbar" [class.scrolled]="scrolled()">
        <button class="x hamb" type="button" data-act="menu" (click)="setRail(true)" aria-label="Menu" [attr.aria-expanded]="railOpen()"><bb-icon name="menu"/></button>
        @if (onChat()) { <span class="t-av" aria-hidden="true"><img src="assets/bb-logo-600.png" alt=""></span> }
        <div class="tt"><strong>{{ onChat() ? 'You and Business Booster' : title() }}</strong><span>@if (onChat()) { Your team and ours, in one place · {{ cast.cast()?.name }} } @else {{{ system() === 'library' ? 'Your library' : system() === 'sales' ? 'Your sales' : 'With Business Booster' }} · {{ cast.cast()?.name }} }</span>
          @if (data.pending() > 0) { <em class="off">{{ data.pending() }} waiting to sync</em> }</div>
        <div class="tr">
          <button class="x theme" type="button" data-act="theme" (click)="theme.toggle()" [attr.aria-label]="theme.dark() ? 'Day mode' : 'Night mode'" [attr.aria-pressed]="theme.dark()"><bb-icon [name]="theme.dark() ? 'sun' : 'moon'"/></button>
          @if (wa()) { <a class="btn wa sm" [attr.data-act]="onChat() ? 'chat-whatsapp' : 'whatsapp-bb'" [href]="wa()" target="_blank" rel="noreferrer" [attr.aria-label]="waLabel()"><bb-icon name="wa"/><span class="lbl">{{ waLabel() }}</span></a> }
        </div>
      </header>
      <main class="page" [class.enter]="entering()">
        @if (data.offline()) { <p class="offline" role="status"><bb-icon name="offline"/><span>No connection. Showing what was saved on this device.</span></p> }
        <router-outlet/>
      </main>
      <bb-bottom-menu class="tabs" [items]="tabs()" [active]="activeUrl()"/>
    </div>`,
  styles: [`
    :host{display:block}
    /* THE RAIL, black and white (4 Dec 2026): a quiet column on the page's own paper, one hairline to its right.
       The mark, whose Hub this is, then three groups under small grey labels. Nothing shouts. */
    .rail{position:fixed;top:0;left:0;bottom:0;width:var(--side-w);background:var(--sidebar);color:var(--sidebar-txt);z-index:85;
      display:flex;flex-direction:column;padding:calc(18px + var(--sat)) 12px calc(12px + var(--sab));overflow-y:auto;overscroll-behavior:contain;border-right:1px solid var(--sidebar-line)}
    .r-head{display:flex;flex-direction:column;gap:14px;padding:2px 0 14px}
    .r-top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px}
    .r-mark{width:104px;height:auto;display:block;margin-left:8px}
    .r-fold{display:none;width:36px;height:36px;color:var(--sidebar-faint)}@media (hover:hover){.r-fold:hover{background:var(--sidebar-hover);color:var(--sidebar-ink)}}
    /* THE RAIL FOLDS TO ITS ICONS on a desk (4 Dec 2026): 64px wide, every screen still one tap away, a count
       becomes a dot. --side-w is set on the page, so the chat's composer and the toast move with it. */
    @media (min-width:1020px){
      .r-fold{display:grid}
      .rail.mini{padding-left:10px;padding-right:10px;overflow-x:hidden;scrollbar-width:none}.rail.mini::-webkit-scrollbar{display:none}
      .rail.mini .r-mark,.rail.mini .r-name,.rail.mini nav a>span:not(.nb),.rail.mini .r-foot .who,.rail.mini .r-build,.rail.mini .grp-h{display:none}
      .rail.mini .r-top{justify-content:center}
      .rail.mini .r-client{justify-content:center;padding:7px 0;border-color:transparent;background:none}
      .rail.mini .grp{margin-top:4px;padding-top:4px;border-top:1px solid var(--sidebar-line)}
      .rail.mini .grp>nav{grid-template-rows:1fr;opacity:1;pointer-events:auto}
      .rail.mini nav a{justify-content:center;padding:0}
      .rail.mini .nb{position:absolute;top:8px;right:9px;min-width:0;width:8px;height:8px;padding:0;font-size:0;box-shadow:0 0 0 2px var(--sidebar)}
      .rail.mini .r-foot{flex-direction:column;gap:2px;padding:6px 0 0}.rail.mini .r-foot .avatar{display:none}.rail.mini .r-head{gap:6px;padding-bottom:6px}
    }
    .r-client{display:flex;align-items:center;gap:10px;min-height:48px;padding:7px 10px;border-radius:10px;border:1px solid var(--sidebar-line);background:var(--surface);transition:border-color var(--dur) var(--ease)}
    @media (hover:hover){.r-client:hover{border-color:var(--line-2)}}
    .r-client img{width:28px;height:28px;border-radius:7px;background:#fff;padding:2px;object-fit:contain;flex-shrink:0;box-shadow:inset 0 0 0 1px var(--line)}
    .r-mono{width:28px;height:28px;border-radius:7px;background:var(--ink);color:var(--bg);display:grid;place-items:center;font-size:13px;font-weight:700;flex-shrink:0}
    .r-name{min-width:0;flex:1}
    .r-name strong{display:block;color:var(--sidebar-ink);font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3}
    .r-name em{display:block;font-style:normal;font-size:11.5px;color:var(--sidebar-faint);line-height:1.3}
    .grp{margin-top:10px}
    .grp-h{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:30px;padding:0 10px;border:0;background:none;color:var(--sidebar-faint);font-size:11.5px;font-weight:500;border-radius:8px}
    @media (hover:hover){.grp-h:hover{color:var(--sidebar-ink)}}.grp-h .chev{transition:transform var(--dur) var(--ease);--ico:13px;opacity:.7}
    .grp.off .grp-h .chev{transform:rotate(-90deg)}
    /* groups fold on a grid track, so the rail never snaps */
    .grp>nav{display:grid;grid-template-rows:1fr;transition:grid-template-rows 240ms var(--ease),opacity 200ms var(--ease)}
    .grp.off>nav{grid-template-rows:0fr;opacity:0;pointer-events:none}
    .grp>nav>div{min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:1px}
    nav a{position:relative;display:flex;align-items:center;gap:10px;min-height:40px;padding:0 10px;border-radius:8px;font-size:13.5px;font-weight:500;color:var(--sidebar-txt);transition:background var(--dur) var(--ease),color var(--dur) var(--ease)}
    @media (hover:hover){nav a:hover{background:var(--sidebar-hover);color:var(--sidebar-ink)}}
    nav a.on{background:var(--sidebar-on);color:var(--sidebar-ink);font-weight:600}
    nav a bb-icon{--ico:17px;opacity:.8}nav a.on bb-icon{opacity:1}
    .nb{margin-left:auto;min-width:20px;text-align:center;font-size:11px;font-weight:600;background:var(--ink);color:var(--bg);padding:calc(1px + .05em) 6px calc(1px - .05em);border-radius:999px;font-variant-numeric:tabular-nums}
    .r-build{margin:8px 10px 0;font-size:11px;color:var(--sidebar-faint);font-variant-numeric:tabular-nums}
    .r-foot{margin-top:auto;display:flex;align-items:center;gap:8px;padding:12px 2px 0 8px;border-top:1px solid var(--sidebar-line)}
    .r-foot .avatar{background:var(--ink);color:var(--bg);box-shadow:none}
    .r-foot .who{flex:1;min-width:0}.r-foot strong{display:block;color:var(--sidebar-ink);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.r-foot em{display:block;font-style:normal;font-size:11px;color:var(--sidebar-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .r-foot .x{width:36px;height:36px;color:var(--sidebar-faint)}@media (hover:hover){.r-foot .x:hover{background:var(--sidebar-hover);color:var(--sidebar-ink)}}
    .main{margin-left:var(--side-w);min-height:100dvh;display:flex;flex-direction:column}
    .topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:12px;height:calc(var(--top-h) + var(--sat));padding:var(--sat) 32px 0;
      background:var(--glass);backdrop-filter:saturate(160%) blur(14px);-webkit-backdrop-filter:saturate(160%) blur(14px);transition:box-shadow 160ms var(--ease)}
    /* ONE COLOUR FROM THE CLOCK TO THE BAR. The top bar is the page's own colour, so at rest there is
       no band and no line. The hairline appears only while something is passing underneath. */
    .topbar{box-shadow:inset 0 -1px var(--line)}
    /* OPTICAL: the hairline is a shadow, not a border. A 1px border left 55px inside a 56px bar, so the
       36px buttons sat at 9.5px and every icon in them snapped half a pixel low (ui-precision, 17 Sep 2026) */
    .hamb{display:none}
    /* on the chat the top bar is the contact bar: who you are talking to, once (4 Dec 2026) */
    .t-av{width:36px;height:36px;border-radius:50%;background:#111b21;box-shadow:inset 0 0 0 1px var(--line-2);display:grid;place-items:center;flex:none;overflow:hidden}.t-av img{width:25px;height:auto;display:block}
    .tt{flex:1;min-width:0}.tt strong{display:block;font-size:15px;font-weight:600;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tt span{display:block;font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tt .off{display:inline-block;font-style:normal;font-size:10.5px;font-weight:600;color:var(--ink-2);background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line);padding:1px 7px;border-radius:999px;margin-top:2px}
    .tr{display:flex;gap:6px;align-items:center}.theme{color:var(--muted)}@media (hover:hover){.theme:hover{color:var(--ink)}}
    .page{flex:1}
    /* a screen fades in and never moves: a transform on the page would, for as long as it runs, make
       the page the box that every sheet inside it is placed against */
    .page.enter{animation:pageIn 220ms var(--ease) backwards}
    @keyframes pageIn{from{opacity:0}to{opacity:1}}
    @media (prefers-reduced-motion:reduce){.page.enter{animation:none}}
    .tabs{display:none}
    @media (max-width:1019px){
      .rail{transform:translateX(-24px);opacity:0;visibility:hidden;transition:transform 240ms var(--ease),opacity 240ms var(--ease),visibility 0s 240ms;box-shadow:var(--sh-lg)}
      .rail.open{transform:none;opacity:1;visibility:visible;transition:transform 240ms var(--ease),opacity 240ms var(--ease)}
      .rail{width:264px}
      .main{margin-left:0}
      .hamb{display:grid}
      .topbar{padding:var(--sat) 16px 0 8px}
      .page{padding:12px 16px calc(84px + var(--sab))}
      /* the chat is the conversation and its composer, nothing else: the bar steps away, the menu button stays */
      :host-context(body.on-chat) .tabs{display:none}
      .btn.wa .lbl{display:none}.btn.wa.sm{width:40px;min-height:40px;padding:0;border-radius:10px}.btn.wa.sm bb-icon{--ico:18px}
      .tabs{display:block}
    }`]
})
export class ShellComponent implements OnInit, OnDestroy {
  /* a refusal from the workspace server is said on screen in its own words, never swallowed (Stage 2) */
  private saysErrors = effect(() => { const e = this.work.error(); if (e) this.data.toast(e); });
  cast = inject(CastService); session = inject(SessionService); data = inject(DataService); theme = inject(ThemeService);
  update = inject(UpdateService); private ask = inject(AskService); private seen = inject(SeenService); work = inject(WorkService);
  scrolled = signal(false);
  /* a wide wordmark squeezed into a 26px tile is a smudge: measured when it loads, never assumed */
  wide = signal(false);
  fit(e: Event){ const i = e.target as HTMLImageElement; if (!i.naturalHeight || i.naturalWidth / i.naturalHeight > 1.6) this.wide.set(true); }
  @HostListener('window:scroll') onScroll(){ if (document.body.classList.contains('sheet-open')) return; const v = scrollY > 2; if (v !== this.scrolled()) this.scrolled.set(v); }
  private route = inject(ActivatedRoute); private router = inject(Router);
  railOpen = signal(false);
  /* the folded rail is remembered on the device */
  mini = signal((() => { try { return localStorage.getItem('hub_rail') === 'mini'; } catch { return false; } })());
  private sizeRail = effect(() => { document.documentElement.style.setProperty('--side-w', this.mini() ? '64px' : '248px'); });
  fold(){ this.mini.set(!this.mini()); try { localStorage.setItem('hub_rail', this.mini() ? 'mini' : 'full'); } catch {} }
  private railLockY = 0;
  setRail(open: boolean){
    if (open === this.railOpen()) return;
    this.railOpen.set(open);
    if (innerWidth >= 1020) return;
    const b = document.body;
    if (open) { this.railLockY = scrollY; b.style.top = `-${this.railLockY}px`; b.classList.add('sheet-open', 'rail-lock'); }
    else if (b.classList.contains('rail-lock')) { b.classList.remove('sheet-open', 'rail-lock'); b.style.top = ''; scrollTo(0, this.railLockY); }
  }
  system = signal<Group>('work');
  title = signal('');
  collapsed = signal(new Set<string>());
  private sub: any;
  private I = (g: string, path: string, label: string, icon: string, badge?: () => number): NavItem => ({ path, link: g ? '/' + g + '/' + path : '/' + path, label, icon, badge });
  groups: NavGroup[] = [
    { key: 'work', label: 'With Business Booster', items: [
      this.I('', 'chat', 'Chat', 'chat', () => this.work.needCount()),
      this.I('', 'today', 'Today', 'grid'),
      this.I('', 'posts', 'Posts', 'post', () => this.work.needs().find(n => n.key === 'posts')?.count || 0),
      this.I('', 'tasks', 'Tasks', 'tasks', () => this.work.forYouOpen()) ] },
    { key: 'library', label: 'Library', items: [
      this.I('library', 'month', 'This month', 'home'), this.I('library', 'videos', 'Videos', 'video'),
      this.I('library', 'posts', 'Posts', 'post'), this.I('library', 'docs', 'Documents', 'doc'),
      this.I('library', 'business', 'Your business', 'brain') ] },
    { key: 'sales', label: 'Sales', items: [
      this.I('sales', 'dashboard', 'Dashboard', 'dash'),
      this.I('sales', 'enquiries', 'Enquiries', 'inbox', () => this.data.waiting().length),
      this.I('sales', 'pipeline', 'Pipeline', 'pipe', () => this.data.stale().length),
      this.I('sales', 'customers', 'Customers', 'users'),
      this.I('sales', 'follow-ups', 'Follow ups', 'check', () => this.data.dueTasks().length) ] }
  ];
  activeUrl = signal('');
  onChat = computed(() => this.activeUrl() === '/chat' && this.work.available());
  entering = signal(false);
  /* THE PHONE BAR, five places. A tap goes there; Sales and Library also open a panel of their screens, and every place
     offers the few quick actions that matter there. */
  tabs = computed<MenuTab[]>(() => {
    const enq = this.cast.word('enquiry', 'enquiry').toLowerCase();
    const links = (g: Group, pre: string) => this.groups.find(x => x.key === g)!.items.map(it => ({ id: pre + '-' + it.path, label: it.label, icon: it.icon, link: it.link }));
    return [
      { key: 'chat', path: '/chat', label: 'Chat', icon: 'chat', badge: () => this.work.needCount(),
        menu: this.wa() ? [{ id: 'chat-whatsapp', label: this.cast.isGroup() ? 'Our WhatsApp group, the backup' : 'WhatsApp, the backup', icon: 'wa', href: this.wa() }] : [] },
      { key: 'today', path: '/today', label: 'Today', icon: 'grid', menu: [{ id: 'today-new-enquiry', label: 'Save ' + enq, icon: 'plus', link: '/today', params: { add: 1 } }] },
      { key: 'posts', path: '/posts', label: 'Posts', icon: 'post', badge: () => this.work.needs().find(n => n.key === 'posts')?.count || 0,
        menu: [{ id: 'posts-waiting', label: 'Waiting for your yes', icon: 'approve', link: '/posts', params: { show: 'waiting' } }, { id: 'posts-board', label: 'Board', icon: 'board', link: '/posts', params: { view: 'board' } }, { id: 'posts-list', label: 'List', icon: 'list', link: '/posts', params: { view: 'list' } }] },
      { key: 'tasks', path: '/tasks', label: 'Tasks', icon: 'tasks', badge: () => this.work.forYouOpen(),
        menu: [{ id: 'tasks-new', label: 'New task', icon: 'plus', link: '/tasks', params: { add: 1 } }, { id: 'tasks-for-you', label: 'For you', icon: 'user', link: '/tasks', params: { for: 'client' } }, { id: 'tasks-for-us', label: 'For us', icon: 'users', link: '/tasks', params: { for: 'bb' } }] },
      { key: 'sales', path: '/sales/dashboard', match: '/sales', label: 'Sales', icon: 'pipe', badge: () => this.data.waiting().length + this.data.dueTasks().length,
        menu: [...links('sales', 'sales'), { id: 'sales-new-enquiry', label: 'New ' + enq, icon: 'plus', link: '/sales/enquiries', params: { add: 1 } }] },
      { key: 'library', path: '/library/month', match: '/library', label: 'Library', icon: 'video', menu: links('library', 'library') }
    ];
  });
  role = computed(() => this.cast.cast()?.users.find(u => u.name === this.session.user())?.role || '');
  wa = computed(() => this.cast.whatsapp(`Hello, this is ${this.session.user()} from ${this.cast.cast()?.name} [Hub].`));
  waLabel = computed(() => this.cast.isGroup() ? 'Our group' : 'Message BB');

  ngOnInit(){
    document.body.classList.add('in-shell'); setTop(pageColour());
    this.readTitle();
    /* the group of the screen on show is open; the work with Business Booster is always open; the other folds away */
    this.collapsed.set(new Set((['library', 'sales'] as Group[]).filter(g => g !== this.system())));
    this.work.init();
    this.seen.open(); if (/^\/library\//.test(this.activeUrl())) this.seen.view(this.activeUrl().replace('/library/', ''));
    this.theme.apply();
    this.sub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      const was = this.activeUrl(), g0 = this.system(); this.readTitle();
      /* one shell for every screen now: moving to another group opens it and folds the other, as on first open */
      if (this.system() !== g0) this.collapsed.set(new Set((['library', 'sales'] as Group[]).filter(g => g !== this.system())));
      /* the library screens a seat looks at are what BB reads in December */
      if (/^\/library\//.test(this.activeUrl())) this.seen.view(this.activeUrl().replace('/library/', ''));
      /* a screen change rises in and opens at its own top; a query-param change on the same screen does neither */
      if (was && was !== this.activeUrl()) { scrollTo(0, 0); this.scrolled.set(false); this.entering.set(false); requestAnimationFrame(() => this.entering.set(true)); }
    });
  }
  ngOnDestroy(){ this.setRail(false); document.body.classList.remove('in-shell'); document.documentElement.style.removeProperty('--side-w'); this.sub?.unsubscribe(); }
  private readTitle(){ let r = this.route; while (r.firstChild) r = r.firstChild; this.title.set(r.snapshot.data['title'] || ''); this.system.set((r.snapshot.data['group'] as Group) || 'work'); this.activeUrl.set(this.router.url.split('?')[0]); }
  toggle(k: string){ const s = new Set(this.collapsed()); s.has(k) ? s.delete(k) : s.add(k); this.collapsed.set(s); }
  /* signing out with changes still waiting to reach the server would lose them: say so first */
  async out(){
    const n = this.data.pending();
    if (n > 0 && !(await this.ask.confirm({ title: 'Sign out now?', body: `${n} ${n === 1 ? 'change has' : 'changes have'} not reached the server yet. Signing out removes ${n === 1 ? 'it' : 'them'} from this device.`, yes: 'Sign out anyway', no: 'Stay signed in', danger: true }))) return;
    this.setRail(false);
    this.work.close(); await this.data.signOut(); this.router.navigate(['/login']);
  }
  @HostListener('document:keydown.escape') esc(){ this.setRail(false); }
}
