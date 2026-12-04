import {
  Component,
  OnDestroy,
  ElementRef,
  ViewChild,
  input,
  output,
  signal,
  computed,
} from '@angular/core';
import { IconComponent } from '../../ui/icon.component';
import type { Msg } from '../../core/work-models';
import { summary, voiceTime } from '../../core/work';
import { VoiceRecorder } from '../../core/media';

@Component({
  selector: 'bb-composer',
  standalone: true,
  imports: [IconComponent],
  template: `
    @if (replyTo(); as reply) {
      <div class="rp">
        <div class="rp-text">
          <strong>Replying to {{ reply.by }}</strong>
          <span>{{ summary(reply) }}</span>
        </div>
        <button
          type="button"
          class="x"
          data-act="composer-reply-cancel"
          aria-label="Stop replying"
          (click)="cancelReply.emit()"
        >
          <bb-icon name="x" />
        </button>
      </div>
    }

    @if (picks().length > 0) {
      <div class="pk">
        @for (p of picks(); track p; let i = $index) {
          <div class="pk-item" [class.file]="!p.url">
            @if (p.url) { <img [src]="p.url" alt="" /> }
            @else { <bb-icon name="doc" /><span class="pk-name">{{ p.file.name }}</span> }
            <button
              type="button"
              class="pk-x"
              data-act="composer-photo-remove"
              [attr.aria-label]="'Remove ' + (p.url ? 'photo ' : 'file ') + (i + 1)"
              (click)="removePhoto(i)"
            >
              <span class="pk-x-circle">
                <bb-icon name="x" />
              </span>
            </button>
          </div>
        }
      </div>
    }

    @if (rec()) {
      <div class="rec-row">
        <span class="dot"></span>
        <span class="rec-time num" aria-live="polite">
          {{ voiceTime(secs()) }}<span class="rec-label"> Recording</span>
        </span>
        <button
          type="button"
          class="btn quiet sm"
          data-act="composer-record-cancel"
          (click)="cancelRecording()"
        >
          Cancel
        </button>
        <button
          type="button"
          class="btn sm"
          data-act="composer-record-send"
          (click)="sendRecording()"
        >
          <bb-icon name="send" />
          <span>Send</span>
        </button>
      </div>
    } @else {
      <div class="row">
        <!-- like WhatsApp: the box carries the words, the paperclip and the camera; the round button sends or records -->
        <div class="box">
          <textarea
            #box
            id="composer-text"
            rows="1"
            placeholder="Message"
            aria-label="Write a message"
            enterkeyhint="send"
            [value]="text()"
            (input)="onInput($event)"
            (keydown)="onKeydown($event)"
            (focus)="focused.emit(true)"
            (blur)="focused.emit(false)"
          ></textarea>
          <label class="pick" data-act="composer-attach" title="Attach a file">
            <bb-icon name="clip" />
            <input
              type="file"
              [accept]="docs() ? ACCEPT : 'image/*'"
              multiple
              class="sr-only"
              [attr.aria-label]="docs() ? 'Attach photos or files' : 'Attach photos'"
              (change)="picked($event)"
            />
          </label>
          <label class="pick" data-act="composer-photo" title="Add photos">
            <bb-icon name="camera" />
            <input
              type="file"
              accept="image/*"
              multiple
              class="sr-only"
              aria-label="Add photos"
              (change)="picked($event)"
            />
          </label>
        </div>

        @if (canSend() || !canRecord) {
          <button
            type="button"
            class="go"
            data-act="composer-send"
            aria-label="Send"
            [disabled]="!canSend()"
            (click)="sendText()"
          >
            <bb-icon name="send" />
          </button>
        } @else {
          <button
            type="button"
            class="go"
            data-act="composer-mic"
            aria-label="Record a voice note"
            (click)="startRecording()"
          >
            <bb-icon name="mic" />
          </button>
        }
      </div>
    }

    @if (refused() !== '') {
      <p class="t-small" role="alert">{{ refused() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      background: var(--surface);
      padding: 8px 10px;
    }

    .rp {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 6px 6px 10px;
      margin-bottom: 6px;
      border-radius: 8px;
      background: var(--bg);
      box-shadow: inset 4px 0 0 var(--brand);
    }

    .rp-text {
      flex: 1;
      min-width: 0;
    }

    .rp-text strong {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: var(--brand-text);
    }

    .rp-text span {
      display: block;
      font-size: 12.5px;
      color: var(--muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .x {
      width: 44px;
      height: 44px;
      border: 0;
      background: none;
      display: grid;
      place-items: center;
      color: var(--muted);
      cursor: pointer;
      padding: 0;
    }

    .x bb-icon {
      --ico: 18px;
    }

    .pk {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      margin-bottom: 6px;
    }

    .pk-item {
      width: 64px;
      height: 64px;
      border-radius: 10px;
      overflow: hidden;
      position: relative;
      flex: none;
    }

    .pk-item img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .pk-x {
      width: 44px;
      height: 44px;
      position: absolute;
      top: -6px;
      right: -6px;
      border: 0;
      background: none;
      display: grid;
      place-items: center;
      cursor: pointer;
      padding: 0;
    }

    .pk-x-circle {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--ink);
      color: var(--bg);
      display: grid;
      place-items: center;
    }

    .pk-x-circle bb-icon {
      --ico: 12px;
    }

    .rec-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--red);
      flex: none;
    }

    .rec-time {
      font-size: 15px;
      font-weight: 600;
      flex: 1;
    }

    .rec-label {
      color: var(--muted);
      font-size: 13px;
      font-weight: 400;
    }

    .rec-row .btn {
      min-height: 44px;
    }

    .row {
      display: flex;
      align-items: flex-end;
      gap: 6px;
    }

    .box {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: flex-end;
      border-radius: 24px;
      background: var(--surface-2);
      padding: 0 4px 0 6px;
    }
    .pick {
      width: 40px;
      height: 46px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      color: var(--muted);
      cursor: pointer;
      flex: none;
    }
    @media (hover: hover) { .pick:hover { color: var(--ink); } }
    .pk-item.file {
      width: auto;
      max-width: 200px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 34px 0 12px;
      background: var(--surface-2);
      color: var(--ink);
      --ico: 20px;
    }
    .pk-name { font-size: 12.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .pick bb-icon {
      --ico: 22px;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    textarea {
      flex: 1;
      min-width: 0;
      min-height: 46px;
      max-height: 132px;
      resize: none;
      border: 0;
      outline: none;
      padding: 12px 6px 12px 10px;
      background: none;
      color: var(--ink);
      font: inherit;
      font-size: 15px;
      line-height: 1.4;
      box-sizing: border-box;
    }

    @media (pointer: coarse) {
      textarea {
        font-size: 16px;
      }
    }

    .go {
      width: 46px;
      height: 46px;
      border-radius: 50%;
      background: var(--brand);
      color: var(--on-accent);
      border: 0;
      display: grid;
      place-items: center;
      cursor: pointer;
      flex: none;
      padding: 0;
    }

    .go:disabled {
      opacity: 0.5;
      cursor: default;
    }

    .go bb-icon {
      --ico: 20px;
    }

    .t-small {
      margin: 6px 4px 0;
    }
  `,
})
export class ComposerComponent implements OnDestroy {
  readonly summary = summary; readonly voiceTime = voiceTime;
  replyTo = input<Msg | null>(null);
  /* files that are not photos can be attached where the workspace can keep them */
  docs = input<boolean>(false);
  readonly ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  send = output<{ text: string; files: File[] }>();
  voice = output<{ blob: Blob; secs: number }>();
  cancelReply = output<void>();
  focused = output<boolean>();

  @ViewChild('box') box!: ElementRef<HTMLTextAreaElement>;

  text = signal('');
  /* what is waiting to go: a photo carries a preview address, any other file carries none */
  picks = signal<{ file: File; url: string }[]>([]);
  rec = signal(false);
  secs = signal(0);
  refused = signal('');

  canSend = computed(() => this.text().trim().length > 0 || this.picks().length > 0);

  readonly canRecord = VoiceRecorder.supported();

  private recorder: VoiceRecorder | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private finePointer = window.matchMedia('(pointer:fine)');

  picked(event: Event) {
    const input = event.target as HTMLInputElement;
    const room = 10 - this.picks().length;
    const kept = Array.from(input.files ?? []).slice(0, Math.max(0, room));
    this.picks.set([...this.picks(), ...kept.map(file => ({ file, url: file.type.startsWith('image/') ? URL.createObjectURL(file) : '' }))]);
    input.value = '';
  }

  removePhoto(index: number) {
    const p = this.picks()[index];
    if (p?.url) URL.revokeObjectURL(p.url);
    this.picks.set(this.picks().filter((_, i) => i !== index));
  }

  onInput(event: Event) {
    const textarea = event.target as HTMLTextAreaElement;
    this.text.set(textarea.value);
    this.growBox();
  }

  onKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && this.finePointer.matches) {
      event.preventDefault();
      this.sendText();
    }
  }

  private growBox() {
    const textarea = this.box?.nativeElement;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 132) + 'px';
  }

  sendText() {
    if (!this.canSend()) return;
    this.send.emit({ text: this.text().trim(), files: this.picks().map(p => p.file) });
    this.clearComposer();
  }

  private clearComposer() {
    this.text.set('');
    this.picks().forEach(p => { if (p.url) URL.revokeObjectURL(p.url); });
    this.picks.set([]);
    const textarea = this.box?.nativeElement;
    if (textarea) {
      textarea.style.height = 'auto';
    }
  }

  async startRecording() {
    this.refused.set('');
    const recorder = new VoiceRecorder();
    this.recorder = recorder;
    try {
      await recorder.start();
      this.rec.set(true);
      this.secs.set(0);
      this.timer = setInterval(() => {
        this.secs.set(recorder.elapsed());
      }, 250);
    } catch {
      this.refused.set(
        'The microphone is off for this app. Allow it in Settings to send a voice note.'
      );
    }
  }

  async sendRecording() {
    const recorder = this.recorder;
    if (!recorder) return;
    this.clearTimer();
    try {
      const { blob, secs } = await recorder.stop();
      this.rec.set(false);
      this.secs.set(0);
      if (secs >= 0.5) {
        this.voice.emit({ blob, secs });
      }
    } catch {
      this.rec.set(false);
      this.secs.set(0);
    }
    this.recorder = null;
  }

  cancelRecording() {
    const recorder = this.recorder;
    if (!recorder) return;
    this.clearTimer();
    recorder.cancel();
    this.rec.set(false);
    this.secs.set(0);
    this.recorder = null;
  }

  private clearTimer() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy() {
    this.clearTimer();
    this.picks().forEach(p => { if (p.url) URL.revokeObjectURL(p.url); });
    if (this.recorder && this.recorder.recording) {
      this.recorder.cancel();
    }
  }
}
