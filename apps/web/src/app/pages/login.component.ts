import { Component, inject, signal, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CastService } from '../core/cast.service';
import { SessionService } from '../core/session.service';
import { DataService, longDate } from '../core/data.service';
import { ThemeService } from '../core/theme.service';
import { UpdateService } from '../core/update.service';

/* The door. Black and white only: the mark, the name, the date, two fields, one
   button. No accent, no glow, no decoration. Everything premium here comes from
   the ground being properly black, the type being properly spaced and the one
   white button carrying all the weight on the screen. */
const GROUND = '#08080a';

@Component({
  selector: 'bb-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="door">
      <div class="stack">
        <img class="mark" src="assets/bb-logo-600.png" alt="Business Booster" width="834" height="338">
        <div class="card">
          <p class="sys">The Hub</p>
          <h1 class="title">Sign in to your workspace</h1>
          <p class="date">{{ today }}</p>
          <form (submit)="go($event)" autocomplete="off">
            <label class="f" for="biz"><span>Business name</span>
              <input id="biz" class="big" type="text" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false"
                enterkeyhint="next" [(ngModel)]="business" name="business" placeholder="yourbusiness.lk" aria-label="Business name"
                [attr.aria-invalid]="!!session.error()" (input)="session.error.set('')"></label>
            <label class="f" for="pin"><span>Code</span>
              <input id="pin" class="big code" type="password" autocapitalize="characters" autocorrect="off" spellcheck="false"
                enterkeyhint="go" [(ngModel)]="code" name="code" placeholder="••••" aria-label="Code"
                [attr.aria-invalid]="!!session.error()" (input)="session.error.set('')"></label>
            <!-- the message sits beside the button it explains: directly above it, never under it -->
            @if (session.error()) { <p class="err" role="alert">{{ session.error() }}</p> }
            <button class="enter" type="submit" data-act="enter" [disabled]="busy()">{{ busy() ? 'Opening' : 'Enter' }}</button>
          </form>
          @if (!cast.apiMode()) { <p class="demo">Demo: <b>cinnamon.lk</b> with code <b>1111</b></p> }
        </div>
        <p class="foot">Lost your code? <a data-act="lost-code" [href]="lost" target="_blank" rel="noreferrer">Message Business Booster</a> and a new one is issued in a minute.</p>
        <p class="build">Build {{ update.build }}</p>
      </div>
    </div>`,
  styles: [`
    :host{display:block}
    /* THE DOOR, clean cut (4 Dec 2026). One flat black, a faint grid that fades out behind the card, the mark
       above a hairline card, labels over quiet fields, one white button. Nothing is centred in capitals any
       more: it reads like a sign in, not a poster. Still an ordinary page, so a short phone scrolls it. */
    .door{position:relative;min-height:100dvh;display:flex;flex-direction:column;background:#08080a;
      padding:calc(24px + var(--sat)) 20px calc(max(24px,20dvh) + var(--sab));overflow:hidden}
    .door::before{content:"";position:absolute;inset:0;pointer-events:none;
      background-image:radial-gradient(circle,rgba(255,255,255,.13) 1px,transparent 1.6px);background-size:22px 22px;background-position:center top}
    /* THE BLACK TO WHITE GRADIENT (Thulaib, 4 Dec 2026): white light rising from under the page, the black
       ground above it, the dots riding through both. The card's edge and the button carry the same fall. */
    .door::after{content:"";position:absolute;left:0;right:0;bottom:0;height:min(46dvh,460px);pointer-events:none;
      background:radial-gradient(75% 100% at 50% 100%,#fff 0%,rgba(255,255,255,.72) 14%,rgba(255,255,255,.3) 38%,rgba(255,255,255,.08) 62%,transparent 82%);
      mix-blend-mode:screen}
    .stack{position:relative;z-index:1;margin:clamp(8px,8dvh,90px) auto auto;width:100%;max-width:400px;display:flex;flex-direction:column;align-items:center;gap:18px}
    .mark{width:148px;height:auto;display:block;margin-bottom:10px}
    .card{position:relative;width:100%;background:#0f0f11;border:1px solid transparent;border-radius:14px;padding:30px 28px 24px;text-align:left;
      background-image:linear-gradient(#0f0f11,#0f0f11),linear-gradient(160deg,rgba(255,255,255,.55) 0%,rgba(255,255,255,.1) 30%,rgba(255,255,255,.06) 70%,rgba(255,255,255,.4) 100%);background-origin:border-box;background-clip:padding-box,border-box;
      box-shadow:0 30px 80px rgba(0,0,0,.55)}
    .sys{font-size:12px;font-weight:500;color:#8a8d96;line-height:1.4}
    .title{margin-top:4px;color:#fafafa;background:linear-gradient(90deg,#fff 0%,#fff 35%,#8a8d96 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;font-size:21px;font-weight:600;letter-spacing:-.02em;line-height:1.25}
    .date{color:#8a8d96;font-size:13px;margin:6px 0 24px}
    form{display:grid;gap:14px}
    .f{display:grid;gap:7px}.f span{font-size:12.5px;font-weight:500;color:#c9cbd2}
    .big{width:100%;min-height:46px;padding:10px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.12);
      background:#08080a;color:#fafafa;font-size:14.5px;font-weight:500;transition:border-color 160ms var(--ease),box-shadow 160ms var(--ease)}
    .big::placeholder{color:#55585f;font-weight:400}
    .big.code{letter-spacing:.3em}.big.code::placeholder{letter-spacing:.2em}
    @media (hover:hover){.big:hover{border-color:rgba(255,255,255,.22)}}
    .big:focus{outline:none;border-color:rgba(255,255,255,.6);box-shadow:0 0 0 3px rgba(255,255,255,.08)}
    .big[aria-invalid="true"]{border-color:rgba(248,113,113,.6)}
    /* the browser paints its own wash on a remembered field: hold the dark ground */
    .big:-webkit-autofill,.big:-webkit-autofill:focus{
      -webkit-text-fill-color:#fafafa;-webkit-box-shadow:0 0 0 1000px #08080a inset;transition:background-color 9999s ease-out}@media (hover:hover){.big:-webkit-autofill:hover{
      -webkit-text-fill-color:#fafafa;-webkit-box-shadow:0 0 0 1000px #08080a inset;transition:background-color 9999s ease-out}}
    .enter{width:100%;min-height:46px;margin-top:4px;border:0;border-radius:9px;background:#fafafa linear-gradient(90deg,#ffffff 0%,#f1f1ee 45%,#a9a9a4 100%);color:#0a0a0a;
      font-weight:600;font-size:14.5px;transition:transform 160ms var(--ease),background 160ms var(--ease)}
    @media (hover:hover){.enter:hover{filter:brightness(1.06)}}
    .enter:active{transform:scale(.985)}
    .enter:disabled{opacity:.55;transform:none}
    .enter:focus-visible{outline:2px solid #fafafa;outline-offset:2px}
    .err{margin:0;padding:10px 12px;border-radius:9px;background:rgba(248,113,113,.12);font-size:13px;font-weight:500;line-height:1.4;color:#fca5a5}
    .demo{margin-top:18px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08);font-size:12.5px;color:#8a8d96}.demo b{color:#d4d4d8;font-weight:600}
    .foot{color:#b9bbc2;font-size:12.5px;text-align:center;max-width:340px;line-height:1.55}
    .foot a{color:#d4d4d8;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(255,255,255,.25)}
    @media (hover:hover){.foot a:hover{color:#fafafa}}
    .build{font-size:11px;color:#b9bbc2;font-variant-numeric:tabular-nums}
    @media (max-width:480px){.card{padding:24px 20px 20px}.mark{width:132px}}
    @media (prefers-reduced-motion:reduce){.enter,.big{transition:none}}`]
})
export class LoginComponent implements OnDestroy {
  cast = inject(CastService); session = inject(SessionService); data = inject(DataService);
  theme = inject(ThemeService); update = inject(UpdateService); private router = inject(Router);
  business = ''; code = ''; busy = signal(false);
  get lost(){ return `https://wa.me/${this.cast.config().bbWa || '94767412531'}?text=${encodeURIComponent('Hello, I need a new code for The Hub.')}`; }
  today = longDate(new Date(), true);
  constructor(){
    document.body.classList.add('on-door');
    document.documentElement.style.setProperty('--top', GROUND);
    document.documentElement.style.setProperty('--door-ground', GROUND);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', GROUND);
    if (this.session.user() && this.cast.cast()) this.router.navigate(['/today']);
    const c = new URLSearchParams(location.search).get('c'); if (c) this.business = c;
  }
  ngOnDestroy(){ document.body.classList.remove('on-door'); this.theme.apply(); }
  async go(e: Event){
    e.preventDefault(); if (this.busy()) return; this.busy.set(true);
    try { if (await this.session.login(this.business, this.code)) { await this.data.arrive(this.cast.slug()); await this.data.init(); this.router.navigate(['/today']); } }
    finally { this.busy.set(false); }
  }
}
