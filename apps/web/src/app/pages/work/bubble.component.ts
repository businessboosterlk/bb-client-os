import { Component, input, output, signal, computed } from '@angular/core';
import { IconComponent } from '../../ui/icon.component';
import { PhotoGridComponent } from '../../ui/photo-grid.component';
import { VoiceNoteComponent } from '../../ui/voice-note.component';
import type { Msg, MsgRef, MsgDoc } from '../../core/work-models';
import { mediaUrl } from '../../core/media';
import { timeOfDay, summary } from '../../core/work';

export interface BubbleCard {
  pill: string;
  tone: 'green' | 'amber' | 'red' | 'blue' | 'brand';
  title: string;
  line: string;
}

@Component({
  selector: 'bb-bubble',
  standalone: true,
  imports: [IconComponent, PhotoGridComponent, VoiceNoteComponent],
  host: {
    '[class.mine]': 'mine()',
    '[class.first]': 'showName()',
    '[attr.data-msg]': 'msg().id',
  },
  template: `
    <div class="row">
      <div
        class="bub"
        (click)="onBubbleClick($event)"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerUp($event)"
        (pointercancel)="onPointerUp($event)"
        [style.transform]="swipeTransform()"
      >
        @if (showName() && !mine()) {
          <div class="who" [class.bb]="msg().side === 'bb'">
            <span class="by">{{ msg().by }}</span>
            <span class="role">· {{ msg().role }}</span>
          </div>
        }
        @if (quote(); as q) {
          <button type="button" class="q" data-act="msg-quote" (click)="quoteTap.emit(q.id)" [attr.aria-label]="'Go to the message from ' + q.by">
            <strong>{{ q.by }}</strong>
            <span>{{ summary(q) }}</span>
          </button>
        }
        @if (card(); as c) {
          <div class="card-in">
            <span [class]="'pill ' + tones[c.tone]">{{ c.pill }}</span>
            <strong>{{ c.title }}</strong>
            <span class="line">{{ c.line }}</span>
            @if (msg().ref; as ref) {
              <button type="button" class="btn ghost sm" data-act="msg-open-ref" (click)="openRef.emit(ref)">
                Open
                <bb-icon name="chev" />
              </button>
            }
          </div>
        }
        @if (msg().photos && msg().photos!.length > 0) {
          <bb-photo-grid
            [slug]="slug()"
            [ids]="msg().photos!"
            (open)="openPhoto.emit({ ids: msg().photos!, index: $event })"
            class="photos"
          />
        }
        @if (msg().docs; as ds) {
          @for (d of ds; track d.media) {
            <button type="button" class="doc" data-act="msg-doc" (click)="openDoc(d)" [attr.aria-label]="'Open ' + d.name">
              <span class="doc-ic"><bb-icon name="doc"/><em>{{ ext(d) }}</em></span>
              <span class="doc-tx"><strong>{{ d.name }}</strong><span>{{ ext(d) }} · {{ size(d.size) }}</span></span>
              <bb-icon name="ext" class="doc-go"/>
            </button>
          }
        }
        @if (msg().voice; as v) {
          <bb-voice-note [slug]="slug()" [media]="v.media" [secs]="v.secs" [mine]="mine()" />
        }
        @if (msg().text; as t) {
          <p class="tx">{{ t }}</p>
        }
        <div class="meta">
          <span class="num">{{ timeOfDay(msg().at) }}</span>
          @if (mine()) {
            <span class="seen" [attr.role]="'img'" [attr.aria-label]="msg().seen ? 'Seen by the team' : 'Sent'">
              <bb-icon [name]="msg().seen ? 'ticks' : 'check'" />
            </span>
          }
        </div>
      </div>
      <button
        type="button"
        class="more"
        data-act="msg-more"
        (click)="toggle.emit()"
        [attr.aria-expanded]="open()"
        aria-label="Reply, make a task or send to WhatsApp"
      >
        <bb-icon name="more" />
      </button>
    </div>
    @if (open()) {
      <div class="acts">
        <button type="button" class="btn soft sm" data-act="msg-reply" (click)="reply.emit(msg())">
          <bb-icon name="reply" />
          Reply
        </button>
        @if (canTask()) {
          <button type="button" class="btn soft sm" data-act="msg-task" (click)="task.emit(msg())">
            <bb-icon name="tasks" />
            Make a task
          </button>
        }
        @if (canForward()) {
          <button type="button" class="btn soft sm" data-act="msg-whatsapp" (click)="wa.emit(msg())" [attr.aria-label]="waGroup() ? 'Copy this message and open the WhatsApp group' : 'Send this message on WhatsApp'">
            <bb-icon name="wa" />
            <span>{{ waGroup() ? 'To the group' : 'WhatsApp' }}</span>
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-top: 2px;
    }
    :host.mine {
      align-items: flex-end;
    }
    :host([data-msg]) {
      margin-top: 2px;
    }
    :host([data-msg]) .row {
      display: flex;
      align-items: center;
      gap: 2px;
      max-width: min(84%, 420px);
    }
    @media (min-width: 1020px) {
      :host([data-msg]) .row { max-width: min(62%, 640px); }
    }
    :host.mine .row {
      flex-direction: row-reverse;
    }
    /* a WhatsApp bubble: no border, 8px corners, a small tail on the first of a run */
    .bub {
      position: relative;
      padding: 6px 9px 5px;
      border-radius: 8px;
      background: var(--surface);
      box-shadow: 0 1px .5px var(--wa-shadow, rgba(0, 0, 0, .13));
      color: var(--ink);
      min-width: 92px;
      overflow-wrap: anywhere;
      touch-action: pan-y;
      transition: transform 160ms var(--ease);
      cursor: pointer;
    }
    :host.mine .bub {
      background: var(--wa-out, var(--brand-soft));
    }
    :host.first { margin-top: 10px; }
    :host.first .bub { border-top-left-radius: 0; }
    :host.first.mine .bub { border-top-left-radius: 8px; border-top-right-radius: 0; }
    :host.first .bub::before {
      content: "";
      position: absolute;
      top: 0;
      left: -8px;
      width: 8px;
      height: 13px;
      background: inherit;
      clip-path: polygon(100% 0, 0 0, 100% 100%);
    }
    :host.first.mine .bub::before {
      left: auto;
      right: -8px;
      clip-path: polygon(0 0, 100% 0, 0 100%);
    }
    .who {
      font-size: 12.5px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--wa-name, var(--ink-2));
    }
    .who.bb {
      color: var(--brand-text);
    }
    .who .role {
      font-weight: 500;
      color: var(--muted);
    }
    .q {
      display: block;
      width: 100%;
      text-align: left;
      border: 0;
      border-radius: 6px;
      background: var(--wa-quote, var(--surface-2));
      box-shadow: inset 4px 0 0 var(--brand);
      padding: 6px 8px 6px 12px;
      margin: 2px 0 6px;
      min-height: 44px;
      cursor: pointer;
    }
    .q strong {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: var(--brand-text);
    }
    .q span {
      display: block;
      font-size: 12.5px;
      color: var(--muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .card-in {
      border-radius: 6px;
      background: var(--wa-quote, var(--surface-2));
      padding: 10px;
      min-width: 220px;
      margin: 2px 0 6px;
      display: grid;
      gap: 4px;
    }
    .card-in .pill {
      justify-self: start;
    }
    .card-in strong {
      font-size: 14px;
      font-weight: 600;
    }
    .card-in .line {
      font-size: 12.5px;
      color: var(--muted);
    }
    .card-in .btn {
      justify-self: start;
      min-height: 44px;
    }
    .photos {
      margin-bottom: 4px;
    }
    /* a file in the chat: its kind, its own name, its size, one tap to open it */
    .doc {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-width: 220px;
      min-height: 56px;
      text-align: left;
      border: 0;
      border-radius: 6px;
      background: var(--wa-quote, var(--surface-2));
      padding: 8px 10px;
      margin: 2px 0 4px;
      color: inherit;
      cursor: pointer;
    }
    .doc-ic { position: relative; width: 36px; height: 40px; display: grid; place-items: center; flex: none; --ico: 30px; color: var(--muted); }
    .doc-ic em { position: absolute; bottom: 7px; left: 0; right: 0; text-align: center; font-style: normal; font-size: 7.5px; font-weight: 700; letter-spacing: .02em; color: var(--ink); }
    .doc-tx { flex: 1; min-width: 0; }
    .doc-tx strong { display: block; font-size: 13.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .doc-tx span { display: block; font-size: 11.5px; color: var(--muted); }
    .doc-go { --ico: 16px; color: var(--muted); flex: none; }
    .tx {
      margin: 0;
      font-size: 14.5px;
      line-height: 1.42;
      white-space: pre-wrap;
    }
    .meta {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 3px;
      margin-top: 2px;
      font-size: 11px;
      color: var(--wa-meta, var(--muted));
    }
    .meta .seen {
      display: inline-flex;
      align-items: center;
    }
    .meta .seen bb-icon {
      --ico: 15px;
      color: var(--wa-meta, var(--muted));
    }
    :host.mine .meta .seen[aria-label^="Seen"] bb-icon {
      color: var(--wa-seen, var(--ink));
    }
    .more {
      width: 44px;
      height: 44px;
      flex: none;
      border: 0;
      background: none;
      border-radius: 50%;
      color: var(--faint);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .more bb-icon {
      --ico: 16px;
    }
    .acts {
      display: flex;
      flex-wrap: wrap;   /* three actions (Reply, Make a task, To the group) do not fit one 320px row */
      gap: 8px;
      margin: 6px 0 2px;
    }
    .acts .btn {
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .acts .btn bb-icon {
      --ico: 16px;
    }
    @media (hover: hover) {
      .bub:hover {
        filter: brightness(1.08);
      }
      .more:hover {
        background: var(--surface-2);
        color: var(--ink-2);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .bub {
        transition: none;
      }
    }
  
    /* hand fix, Claude: the role carries its own ellipsis so a long one ends in a mark on a 320px phone */
    .who { display: flex; gap: 5px; min-width: 0; }
    .who .by { flex: none; max-width: 70%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .who .role { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class BubbleComponent {
  /* a card's tone to the app's pill classes (hand fix, Claude: the part bound ngClass without importing it and mapped no tone) */
  readonly tones: Record<BubbleCard['tone'], string> = { green: 'won', amber: 'quoted', red: 'over', blue: 'new', brand: 'brand' };
  msg = input.required<Msg>();
  mine = input<boolean>(false);
  slug = input.required<string>();
  quote = input<Msg | null>(null);
  card = input<BubbleCard | null>(null);
  showName = input<boolean>(true);
  canTask = input<boolean>(false);
  open = input<boolean>(false);
  /* the client's WhatsApp group is set: Send to WhatsApp copies the message and opens the group (chat.component) */
  waGroup = input<boolean>(false);
  /* a card the Hub wrote (a task made, a post approved) has nothing of a person's to pass on */
  canForward = computed(() => { const m = this.msg(); return !m.event || m.event === 'comment' ? !!(m.text || m.photos?.length || m.voice || m.docs?.length) : false; });

  toggle = output<void>();
  reply = output<Msg>();
  task = output<Msg>();
  wa = output<Msg>();
  openRef = output<MsgRef>();
  openPhoto = output<{ ids: string[]; index: number }>();
  quoteTap = output<string>();

  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeDistance = signal(0);
  private swipeEmitted = false;
  /* Thulaib, 24 Oct 2026, the chat flickered under a scrolling thumb: a scroll starts with a pixel or two of sideways
     drift and the bubble followed it. A gesture now decides its direction once, after 10px, and keeps it. */
  private swipeLock: 'x' | 'y' | null = null;

  ext(d: MsgDoc){ const e = /\.([a-z0-9]{1,5})$/i.exec(d.name)?.[1] || (d.mime.split('/')[1] || 'file'); return e.slice(0, 4).toUpperCase(); }
  size(n: number){ return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  /* a PDF opens in its own tab; anything else is handed to the phone under its own name */
  async openDoc(d: MsgDoc){
    const url = await mediaUrl(this.slug(), d.media); if (!url) return;
    const a = document.createElement('a'); a.href = url; a.rel = 'noreferrer';
    if (/pdf/i.test(d.mime) || /\.pdf$/i.test(d.name)) a.target = '_blank'; else a.download = d.name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  readonly timeOfDay = timeOfDay;
  readonly summary = summary;

  swipeTransform = computed(() => {
    const d = this.swipeDistance();
    return d > 0 ? `translateX(${d}px)` : '';
  });

  onBubbleClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (target.closest('button, a')) {
      return;
    }
    if (this.swipeEmitted) {
      this.swipeEmitted = false;
      return;
    }
    this.toggle.emit();
  }

  onPointerDown(event: PointerEvent) {
    if (event.pointerType !== 'touch') {
      return;
    }
    this.swipeStartX = event.clientX;
    this.swipeStartY = event.clientY;
    this.swipeDistance.set(0);
    this.swipeEmitted = false;
    this.swipeLock = null;
  }

  onPointerMove(event: PointerEvent) {
    if (event.pointerType !== 'touch') {
      return;
    }
    const dx = event.clientX - this.swipeStartX;
    const dy = event.clientY - this.swipeStartY;
    if (this.swipeLock === null) {
      if (Math.hypot(dx, dy) < 10) return;
      this.swipeLock = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y';
    }
    if (this.swipeLock !== 'x') return;
    this.swipeDistance.set(Math.max(0, Math.min(dx - 10, 64)));
  }

  onPointerUp(event: PointerEvent) {
    if (event.pointerType !== 'touch') {
      return;
    }
    const d = this.swipeDistance();
    if (d >= 46) {
      this.swipeEmitted = true;
      this.reply.emit(this.msg());
    }
    this.swipeDistance.set(0);
  }
}
