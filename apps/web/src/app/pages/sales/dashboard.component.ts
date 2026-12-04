import { Component, inject, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CastService } from '../../core/cast.service';
import { DataService, monthName } from '../../core/data.service';
import { SessionService } from '../../core/session.service';
import { IconComponent } from '../../ui/icon.component';

/* The dashboard, to the point: the money hero (won this month against target, open pipeline),
   three counts, one line that points to Today, and six months of won revenue. */
function ymOf(d: Date){ return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
@Component({
  selector: 'bb-dashboard',
  standalone: true,
  imports: [RouterLink, IconComponent],
  template: `
    <!-- TO THE POINT (Thulaib, 4 Dec 2026): the dashboard is the numbers and nothing else. What needs doing lives on
         Today, so the going cold list and the attention queue are gone from here; one line points to them. -->
    <div class="ph"><div>
      <h1 class="t-h1">Sales</h1>
      <p>{{ monthName() }}, at a glance.</p>
    </div><div class="ph-right"><a class="btn" data-act="dashboard-new-enquiry-top" routerLink="/sales/enquiries" [queryParams]="{ add: 1 }"><bb-icon name="plus"/><span>New {{ cast.word('enquiry','enquiry').toLowerCase() }}</span></a></div></div>

    <div class="hero card grad-slab">
      <div class="h-cell">
        <span class="k-label">Won in {{ monthName() }}</span>
        <strong class="h-val">{{ cast.money(data.wonValueThisMonth()) || cast.zero() }}</strong>
        @if (target()) {
          <div class="track"><i [style.width.%]="pct()"></i></div>
          <span class="h-sub">{{ pct() }}% of the {{ cast.money(target()) }} target</span>
        } @else { <span class="h-sub">{{ data.wonThisMonth().length }} {{ data.wonThisMonth().length === 1 ? 'deal' : 'deals' }} closed</span> }
      </div>
      <div class="h-cell">
        <span class="k-label">Open pipeline</span>
        <strong class="h-val">{{ cast.money(data.pipeValue()) || cast.zero() }}</strong>
        <span class="h-sub">{{ data.openDeals().length }} open {{ data.openDeals().length === 1 ? 'deal' : 'deals' }}</span>
      </div>
    </div>

    @if (data.loading()) { <div class="card skel" aria-busy="true" aria-label="Loading your numbers"><i></i><i></i><i></i></div> }

    <div class="three">
      <a class="card" data-act="kpi-waiting" routerLink="/sales/enquiries"><span class="n">{{ data.waiting().length }}</span><span class="l">{{ cast.word('enquiries','enquiries') }} waiting</span></a>
      <a class="card" data-act="kpi-progress" routerLink="/sales/pipeline"><span class="n">{{ data.openDeals().length }}</span><span class="l">Deals in progress</span></a>
      <a class="card" data-act="kpi-customers" routerLink="/sales/customers"><span class="n">{{ data.customers().length }}</span><span class="l">Customers</span></a>
    </div>

    @if (needs() > 0) {
      <a class="card nudge" data-act="dashboard-today" routerLink="/today">
        <span><strong>{{ needs() === 1 ? '1 thing needs you' : needs() + ' things need you' }}</strong><em>{{ brief() }}</em></span>
        <span class="open">Open Today<bb-icon name="chev"/></span>
      </a>
    }

    <div class="sec"><div class="sec-head"><h3>Won, last six months</h3><span>{{ cast.word('currency','LKR') }}</span></div>
      <div class="card chart" role="img" [attr.aria-label]="chartLabel()">
        @for (b of bars(); track b.m; let last = $last) {
          <div class="bar"><span class="v">{{ b.v ? short(b.v) : '' }}</span><span class="track"><i [style.height.%]="b.pct" [class.now]="last"></i></span><span class="m">{{ b.m }}</span></div>
        }
      </div></div>`,
  styles: [`
    .hero{display:grid;grid-template-columns:1fr 1fr;border:0;margin-bottom:12px}
    .h-cell{padding:22px 24px;display:flex;flex-direction:column;gap:6px}.h-cell+.h-cell{border-left:1px solid var(--hero-line)}
    .hero .k-label{font-size:11px;font-weight:600;color:rgba(255,255,255,.7)}
    .h-val{font-size:30px;font-weight:700;letter-spacing:-.025em;font-variant-numeric:tabular-nums;line-height:1.1}
    .h-sub{font-size:12px;color:rgba(255,255,255,.7)}
    .track{height:6px;border-radius:3px;background:rgba(255,255,255,.14);margin-top:8px;overflow:hidden}.track i{display:block;height:100%;background:#fff;border-radius:3px;transition:width .7s var(--ease)}
    .three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
    .three a{display:flex;flex-direction:column;gap:2px;padding:16px 18px;color:inherit;transition:border-color var(--dur) var(--ease)}
    @media (hover:hover){.three a:hover,.nudge:hover{border-color:var(--line-2)}}
    .three .n{font-size:26px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.15}
    .three .l{font-size:12.5px;color:var(--muted)}
    .nudge{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;margin-top:12px;color:inherit;transition:border-color var(--dur) var(--ease)}
    .nudge strong{display:block;font-size:14px}.nudge em{display:block;font-style:normal;font-size:12.5px;color:var(--muted)}
    .nudge .open{display:inline-flex;align-items:center;gap:4px;font-size:13px;font-weight:600;white-space:nowrap;--ico:16px}
    /* the chart is drawn in the page's own boxes, so its words are real text at a real size */
    .chart{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;height:180px;padding:16px 14px 12px}
    .bar{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;height:100%}
    .bar .v{height:16px;font-size:11px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
    /* the chart's column is not the hero's meter: it carries no ground of its own (4 Dec 2026: an empty month drew a full grey bar at night) */
    .bar .track{flex:1;width:100%;height:auto;margin-top:0;border-radius:0;background:none;overflow:visible;display:flex;align-items:flex-end;justify-content:center;min-height:0}
    .bar i{display:block;width:100%;max-width:56px;min-height:2px;border-radius:4px;background:var(--line-2);transition:height .6s var(--ease)}
    .bar i.now{background:var(--brand)}
    .bar .m{font-size:12px;color:var(--muted)}
    @media (max-width:900px){.hero{grid-template-columns:1fr}.h-cell+.h-cell{border-left:0;border-top:1px solid var(--hero-line)}.h-val{font-size:26px}}
    @media (max-width:520px){.three{gap:8px}.three a{padding:12px 12px}.three .n{font-size:22px}.three .l{font-size:11.5px}.nudge{flex-direction:column;align-items:flex-start}}`]
})
export class DashboardComponent {
  cast = inject(CastService); data = inject(DataService); session = inject(SessionService);
  monthName(){ return monthName(); }
  target = computed(() => this.cast.cast()?.target?.month || 0);
  pct = computed(() => this.target() ? Math.min(100, Math.round(this.data.wonValueThisMonth() / this.target() * 100)) : 0);
  brief = computed(() => {
    const w = this.data.waiting().length, due = this.data.dueTasks().length, cold = this.data.stale().length;
    const bits = [w ? `${w} waiting` : '', due ? `${due} due today` : '', cold ? `${cold} going cold` : ''].filter(Boolean);
    return bits.join(', ') + '.';
  });
  short(n: number){ return n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }
  chartLabel = computed(() => 'Won revenue by month. ' + this.bars().map(b => `${b.m}: ${b.v ? this.cast.money(b.v) : 'nothing'}`).join('. ') + '.');
  bars = computed(() => {
    const out: { m: string; v: number; h: number; pct: number }[] = []; const now = new Date();
    for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); /* the month is read in the person's own time: in UTC a deal won on the 1st in Colombo fell into the month before */
      const ym = ymOf(d);
      out.push({ m: d.toLocaleDateString('en-GB', { month: 'short' }), v: this.data.deals().filter(x => x.stage === 'won' && !!x.updatedAt && ymOf(new Date(x.updatedAt)) === ym).reduce((a, x) => a + (Number(x.value) || 0), 0), h: 0, pct: 0 }); }
    const max = Math.max(1, ...out.map(b => b.v)); out.forEach(b => b.pct = b.v ? Math.max(5, Math.round(b.v / max * 100)) : 0); return out;
  });
  needs = computed(() => this.data.waiting().length + this.data.dueTasks().length + this.data.stale().length);
}
