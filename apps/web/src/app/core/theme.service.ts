import { Injectable, signal, effect } from '@angular/core';

/* Day and night. Auto follows the phone, and one tap overrides it. The choice is
   remembered on the device. The door is always night: that is where the mark lives. */
export type Theme = 'auto' | 'light' | 'dark';
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly mode = signal<Theme>('auto');
  readonly dark = signal(false);
  onChange?: (dark: boolean) => void;
  private mq = matchMedia('(prefers-color-scheme: dark)');
  constructor(){
    try { const t = localStorage.getItem('hub_theme') as Theme | null; if (t === 'light' || t === 'dark' || t === 'auto') this.mode.set(t); } catch {}
    this.mq.addEventListener('change', () => this.apply());
    effect(() => { this.apply(); });
  }
  apply(){
    const m = this.mode();
    const dark = m === 'dark' || (m === 'auto' && this.mq.matches);
    this.dark.set(dark);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    this.onChange?.(dark);
    /* the browser chrome and the status strip follow the page, unless the door owns them */
    if (!document.body.classList.contains('on-door')) {
      /* the chat wears WhatsApp's colours, so it keeps its own colour under the clock */
      const bg = document.body.classList.contains('on-chat') ? (dark ? '#202c33' : '#f0f2f5') : dark ? '#262624' : '#faf9f5';
      document.documentElement.style.setProperty('--top', bg);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
    }
  }
  toggle(){ this.mode.set(this.dark() ? 'light' : 'dark'); try { localStorage.setItem('hub_theme', this.mode()); } catch {} }
}
