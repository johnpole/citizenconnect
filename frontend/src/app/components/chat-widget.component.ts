import { CommonModule } from '@angular/common';
import {
  AfterViewChecked,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ChatMessageEvent, ChatService } from '../services/chat.service';

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

@Component({
  selector: 'app-chat-widget',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="chat-shell" [class.open]="isOpen">
      <button type="button" class="chat-toggle" [disabled]="isPreparingRoom && !isOpen" (click)="toggleOpen()">
        {{ isOpen ? 'Close Chat' : (isPreparingRoom ? 'Connecting...' : 'Chat Now') }}
      </button>

      <section class="chat-panel" *ngIf="isOpen">
        <header class="chat-header">
          <div>
            <h3>{{ title }}</h3>
            <small>Room: {{ activeRoom || 'Not connected' }}</small>
            <small class="session-note" *ngIf="sessionNote">{{ sessionNote }}</small>
          </div>
          <div class="header-actions">
            <span class="role-pill">{{ role }}</span>
          </div>
        </header>

        <div class="room-row" *ngIf="allowRoomSwitch">
          <input [(ngModel)]="roomDraft" placeholder="Enter room ID (ex: acct-acc-1234abcd)" />
          <button type="button" class="secondary" (click)="switchRoom()">Join</button>
        </div>

        <small class="mic-error" *ngIf="micError">{{ micError }}</small>

        <div class="messages" #messageContainer>
          <div
            class="message-row"
            *ngFor="let entry of messages"
            [class.worker]="isWorker(entry)"
            [class.client]="isClient(entry)"
            [class.system]="!isWorker(entry) && !isClient(entry)">
            <div class="message">
              <div class="meta">
                <div class="sender-meta">
                  <strong>{{ entry.sender }}</strong>
                  <span class="sender-pill" [class.worker]="isWorker(entry)" [class.client]="isClient(entry)">
                    {{ roleLabel(entry.senderRole) }}
                  </span>
                </div>
                <span>{{ formatTime(entry.sentAt) }}</span>
              </div>
              <p *ngIf="entry.message">{{ entry.message }}</p>
              <div class="attachment-pill" *ngIf="entry.hasAttachment">
                <span>{{ entry.attachmentName || 'Attached document' }}</span>
                <button type="button" class="download-btn" (click)="downloadAttachment(entry)">Download</button>
              </div>
            </div>
          </div>
          <p class="empty-state" *ngIf="messages.length === 0">No messages yet.</p>
        </div>

        <div class="composer">
          <textarea
            [(ngModel)]="draftMessage"
            placeholder="Type your message..."
            rows="2">
          </textarea>

          <div class="attachment-row">
            <input
              #attachmentInput
              type="file"
              class="file-input"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt,.csv"
              (change)="onAttachmentSelected($event)" />
            <div class="attachment-controls">
              <button
                type="button"
                class="attach-icon-btn"
                title="Attach document"
                aria-label="Attach document"
                (click)="openAttachmentPicker()">
                <svg class="icon clip-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.5 6.5v8.75a4.75 4.75 0 1 1-9.5 0V5.75a3.25 3.25 0 1 1 6.5 0V14a1.75 1.75 0 1 1-3.5 0V7.5a1 1 0 1 0-2 0V14a3.75 3.75 0 1 0 7.5 0V5.75a5.25 5.25 0 1 0-10.5 0v9.5a6.75 6.75 0 0 0 13.5 0V6.5a1 1 0 1 0-2 0Z"/>
                </svg>
              </button>
              <small *ngIf="attachmentName; else attachmentHint" class="attachment-selected">
                {{ attachmentName }} ({{ formatAttachmentSize(attachmentSizeBytes) }})
                <button type="button" class="clear-link" (click)="clearAttachment()">Remove</button>
              </small>
              <ng-template #attachmentHint>
                <small class="attachment-hint">Attach file (max 2 MB)</small>
              </ng-template>
            </div>
            <small class="mic-error" *ngIf="attachmentError">{{ attachmentError }}</small>
          </div>

          <div class="composer-footer">
            <div class="mic-strip">
              <button
                type="button"
                class="mic-fab"
                [class.recording]="micActive"
                [attr.aria-pressed]="micActive"
                [attr.aria-label]="micActive ? 'Stop recording' : 'Start microphone typing'"
                (click)="toggleMic()">
                <svg *ngIf="!micActive" class="icon mic-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 1 0 6 0V6a3 3 0 0 0-3-3Zm5 8a1 1 0 1 0-2 0 3 3 0 1 1-6 0 1 1 0 1 0-2 0 5 5 0 0 0 4 4.9V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-3.1A5 5 0 0 0 17 11Z"/>
                </svg>
                <svg *ngIf="micActive" class="icon stop-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="7" y="7" width="10" height="10" rx="2"/>
                </svg>
              </button>
              <span class="recording-pill" *ngIf="micActive">
                <span class="record-dot"></span>
                Recording
              </span>
            </div>
            <button type="button" (click)="sendMessage()" [disabled]="sendDisabled()">Send</button>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .chat-shell {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 1600;
      width: min(360px, calc(100vw - 24px));
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
    }

    .chat-panel {
      width: 100%;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      box-shadow: 0 16px 40px rgba(15, 23, 42, 0.25);
      overflow: hidden;
    }

    .chat-toggle {
      border: none;
      border-radius: 999px;
      padding: 10px 14px;
      background: #0f172a;
      color: #fff;
      font-weight: 700;
      cursor: pointer;
    }

    .chat-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 12px;
      background: #e2e8f0;
      border-bottom: 1px solid #cbd5e1;
    }

    .chat-header h3 {
      margin: 0;
      font-size: 0.95rem;
      color: #0f172a;
    }

    .chat-header small {
      color: #334155;
      font-size: 0.72rem;
      display: block;
      margin-top: 2px;
    }

    .session-note {
      color: #1d4ed8;
      font-weight: 600;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .role-pill {
      border-radius: 999px;
      background: #0f172a;
      color: #fff;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.4px;
      padding: 4px 8px;
    }

    .room-row {
      display: flex;
      gap: 6px;
      padding: 10px 12px 0 12px;
    }

    .room-row input {
      flex: 1;
      min-width: 0;
    }

    .mic-error {
      display: block;
      padding: 4px 12px 0 12px;
      font-size: 0.72rem;
      color: #b91c1c;
    }

    .messages {
      display: grid;
      gap: 8px;
      max-height: 250px;
      overflow-y: auto;
      background: #f8fafc;
      padding: 10px 12px;
      border-top: 1px solid #e2e8f0;
      border-bottom: 1px solid #e2e8f0;
    }

    .message-row {
      display: flex;
      width: 100%;
    }

    .message-row.client {
      justify-content: flex-start;
    }

    .message-row.worker {
      justify-content: flex-end;
    }

    .message-row.system {
      justify-content: center;
    }

    .message {
      width: min(86%, 320px);
      background: #fff;
      border: 1px solid #dbeafe;
      border-radius: 10px;
      padding: 8px;
    }

    .message-row.worker .message {
      border-color: #bfdbfe;
      background: #eff6ff;
    }

    .message-row.system .message {
      background: #f1f5f9;
      border-color: #cbd5e1;
    }

    .meta {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      margin-bottom: 4px;
    }

    .sender-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex-wrap: wrap;
    }

    .meta strong {
      font-size: 0.82rem;
      color: #1e293b;
      max-width: 180px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sender-pill {
      font-size: 0.65rem;
      font-weight: 700;
      border-radius: 999px;
      padding: 2px 6px;
      letter-spacing: 0.3px;
      background: #e2e8f0;
      color: #334155;
      text-transform: uppercase;
    }

    .sender-pill.client {
      background: #dbeafe;
      color: #1d4ed8;
    }

    .sender-pill.worker {
      background: #dcfce7;
      color: #166534;
    }

    .meta span {
      font-size: 0.7rem;
      color: #64748b;
    }

    .message p {
      margin: 0;
      color: #1f2937;
      font-size: 0.84rem;
      white-space: pre-wrap;
    }

    .attachment-pill {
      margin-top: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      border-radius: 8px;
      padding: 6px 8px;
      font-size: 0.74rem;
      color: #1e3a8a;
    }

    .download-btn {
      border: none;
      background: #1d4ed8;
      color: #fff;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 0.72rem;
      cursor: pointer;
    }

    .empty-state {
      margin: 0;
      font-size: 0.82rem;
      color: #64748b;
      text-align: center;
      padding: 8px 0;
    }

    .composer {
      padding: 10px 12px;
      display: grid;
      gap: 8px;
    }

    .attachment-row {
      display: grid;
      gap: 6px;
    }

    .attachment-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 34px;
    }

    .attach-icon-btn {
      width: 34px;
      height: 34px;
      min-width: 34px;
      border-radius: 999px;
      padding: 0;
      display: grid;
      place-items: center;
      background: #475569;
      color: #fff;
      border: none;
      cursor: pointer;
    }

    .attach-icon-btn:hover {
      background: #334155;
    }

    .clip-icon {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }

    .file-input {
      display: none;
    }

    .attachment-row small {
      color: #334155;
      font-size: 0.74rem;
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .attachment-selected {
      justify-content: flex-start;
    }

    .attachment-hint {
      color: #64748b;
    }

    .clear-link {
      border: none;
      background: transparent;
      color: #b91c1c;
      font-size: 0.72rem;
      font-weight: 700;
      cursor: pointer;
      padding: 0;
    }

    .composer-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .mic-strip {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .mic-fab {
      width: 34px;
      height: 34px;
      min-width: 34px;
      border-radius: 999px;
      padding: 0;
      display: grid;
      place-items: center;
      background: #111827;
      color: #fff;
    }

    .mic-fab.recording {
      background: #dc2626;
    }

    .icon {
      width: 17px;
      height: 17px;
      fill: currentColor;
      display: block;
    }

    .recording-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border-radius: 999px;
      border: 1px solid #fecaca;
      background: #fff1f2;
      color: #9f1239;
      padding: 3px 8px;
      font-size: 0.7rem;
      font-weight: 700;
      white-space: nowrap;
    }

    .record-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #ef4444;
    }

    textarea,
    input {
      width: 100%;
      box-sizing: border-box;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      padding: 8px;
      font-size: 0.82rem;
      font-family: inherit;
      resize: vertical;
    }

    textarea:focus,
    input:focus {
      outline: none;
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.16);
    }

    button {
      border: none;
      border-radius: 8px;
      padding: 8px 10px;
      background: #2563eb;
      color: white;
      font-weight: 600;
      cursor: pointer;
    }

    button:disabled {
      background: #94a3b8;
      cursor: not-allowed;
    }

    button.secondary {
      background: #475569;
    }

    @media (max-width: 640px) {
      .chat-shell {
        right: 12px;
        left: 12px;
        width: auto;
      }

      .message {
        width: min(90%, 320px);
      }
    }
  `]
})
export class ChatWidgetComponent implements OnInit, OnChanges, OnDestroy, AfterViewChecked {
  @Input() role: 'CLIENT' | 'WORKER' = 'CLIENT';
  @Input() displayName = 'User';
  @Input() roomId = '';
  @Input() clientAccountId = '';
  @Input() title = 'Live Support Chat';
  @Input() allowRoomSwitch = false;

  @ViewChild('messageContainer') messageContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('attachmentInput') attachmentInput?: ElementRef<HTMLInputElement>;

  isOpen = false;
  activeRoom = '';
  roomDraft = '';
  draftMessage = '';
  attachmentName = '';
  attachmentType = '';
  attachmentBase64 = '';
  attachmentSizeBytes = 0;
  attachmentError = '';
  micActive = false;
  micError = '';
  messages: ChatMessageEvent[] = [];
  isPreparingRoom = false;
  sessionNote = '';

  private messagesSub?: Subscription;
  private speechRecognition: any;
  private shouldScrollToBottom = false;
  private readonly openChatHandler = () => {
    if (!this.isOpen) {
      this.openPanel();
      return;
    }
    if (!this.activeRoom) {
      this.activateChat();
    }
  };

  constructor(private readonly chatService: ChatService) { }

  ngOnInit() {
    window.addEventListener('citizenconnect-open-chat', this.openChatHandler);
    this.messagesSub = this.chatService.messages$.subscribe(items => {
      this.messages = items;
      const latest = items.length ? items[items.length - 1] : null;
      if (latest && (latest.senderRole || '').toUpperCase() === 'SYSTEM' && latest.message) {
        this.sessionNote = latest.message;
      }
      this.shouldScrollToBottom = true;
    });
    this.activeRoom = this.normalizeRoom(this.roomId);
    this.roomDraft = this.activeRoom;
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['roomId']) {
      const normalizedRoom = this.normalizeRoom(this.roomId);
      this.activeRoom = normalizedRoom;
      this.roomDraft = normalizedRoom;

      if (this.isOpen && !this.allowRoomSwitch && this.role === 'WORKER') {
        this.joinRoom(this.roomId);
      }
    }
  }

  ngAfterViewChecked() {
    if (!this.shouldScrollToBottom || !this.messageContainer) {
      return;
    }
    this.shouldScrollToBottom = false;
    const element = this.messageContainer.nativeElement;
    element.scrollTop = element.scrollHeight;
  }

  ngOnDestroy() {
    window.removeEventListener('citizenconnect-open-chat', this.openChatHandler);
    this.stopMic();
    this.messagesSub?.unsubscribe();
    this.chatService.disconnect();
  }

  toggleOpen() {
    if (this.isOpen) {
      this.isOpen = false;
      this.isPreparingRoom = false;
      this.chatService.disconnect();
      return;
    }
    this.openPanel();
  }

  switchRoom() {
    this.joinRoom(this.roomDraft);
  }

  sendDisabled(): boolean {
    return this.isPreparingRoom || !this.activeRoom || (!this.draftMessage.trim() && !this.attachmentBase64);
  }

  sendMessage() {
    if (this.sendDisabled()) {
      return;
    }

    this.chatService.sendMessage({
      roomId: this.activeRoom,
      sender: this.displayName,
      senderRole: this.role,
      message: this.draftMessage,
      attachmentName: this.attachmentName || undefined,
      attachmentType: this.attachmentType || undefined,
      attachmentBase64: this.attachmentBase64 || undefined
    });

    this.draftMessage = '';
    this.micError = '';
    this.clearAttachment();
  }

  isWorker(entry: ChatMessageEvent): boolean {
    return (entry.senderRole || '').toUpperCase() === 'WORKER';
  }

  isClient(entry: ChatMessageEvent): boolean {
    return (entry.senderRole || '').toUpperCase() === 'CLIENT';
  }

  roleLabel(role?: string): string {
    const normalized = (role || '').toUpperCase();
    if (normalized === 'WORKER') return 'Worker';
    if (normalized === 'CLIENT') return 'Client';
    return 'System';
  }

  formatTime(timestamp?: string): string {
    if (!timestamp) {
      return '';
    }
    const parsed = new Date(timestamp);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  toggleMic() {
    if (this.micActive) {
      this.stopMic();
      return;
    }
    this.startMic();
  }

  openAttachmentPicker() {
    this.attachmentInput?.nativeElement.click();
  }

  onAttachmentSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    this.attachmentError = '';
    const maxBytes = 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      this.attachmentError = 'Attachment must be 2 MB or smaller.';
      this.clearAttachment();
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex < 0) {
        this.attachmentError = 'Could not read attachment.';
        this.clearAttachment();
        return;
      }

      this.attachmentBase64 = dataUrl.substring(commaIndex + 1);
      this.attachmentName = file.name;
      this.attachmentType = file.type || 'application/octet-stream';
      this.attachmentSizeBytes = file.size;
    };
    reader.onerror = () => {
      this.attachmentError = 'Could not read attachment.';
      this.clearAttachment();
    };
    reader.readAsDataURL(file);
  }

  clearAttachment() {
    this.attachmentName = '';
    this.attachmentType = '';
    this.attachmentBase64 = '';
    this.attachmentSizeBytes = 0;
    if (this.attachmentInput?.nativeElement) {
      this.attachmentInput.nativeElement.value = '';
    }
  }

  formatAttachmentSize(bytes: number): string {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  }

  downloadAttachment(entry: ChatMessageEvent) {
    if (!entry.id) return;
    this.chatService.downloadAttachment(entry.id).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = entry.attachmentName || `attachment-${entry.id}`;
        anchor.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => {
        this.attachmentError = 'Could not download attachment.';
      }
    });
  }

  private joinRoom(roomId: string) {
    const normalizedRoom = this.normalizeRoom(roomId);
    if (!normalizedRoom) {
      this.activeRoom = '';
      this.roomDraft = '';
      this.sessionNote = 'No chat room selected.';
      this.chatService.disconnect();
      return;
    }
    this.activeRoom = normalizedRoom;
    this.roomDraft = normalizedRoom;
    this.chatService.joinRoom(normalizedRoom);
  }

  private openPanel() {
    this.isOpen = true;
    this.activateChat();
  }

  private activateChat() {
    this.micError = '';
    this.attachmentError = '';

    if (this.role === 'CLIENT') {
      this.openClientSession();
      return;
    }

    const preferredRoom = this.normalizeRoom(this.roomId || this.activeRoom || this.roomDraft);
    if (!preferredRoom) {
      this.sessionNote = 'Select a chat from queue to start.';
      return;
    }
    this.joinRoom(preferredRoom);
  }

  private openClientSession() {
    const accountId = (this.clientAccountId || '').trim();
    if (!accountId) {
      this.sessionNote = 'Create your applicant profile before starting chat.';
      return;
    }

    this.isPreparingRoom = true;
    this.chatService.openClientRoom(accountId, this.displayName).subscribe({
      next: summary => {
        this.isPreparingRoom = false;
        this.sessionNote = summary.assignedWorker
          ? `${summary.assignedWorker} is connected to your room.`
          : 'Waiting for an available supervisor to join...';
        this.joinRoom(summary.roomId || this.roomId);
      },
      error: () => {
        this.isPreparingRoom = false;
        this.attachmentError = 'Unable to start chat session right now.';
      }
    });
  }

  private normalizeRoom(roomId: string): string {
    return (roomId || '').trim().toLowerCase();
  }

  private startMic() {
    this.micError = '';
    const RecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      this.micError = 'Mic typing is not supported in this browser.';
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      this.speechRecognition = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event: any) => {
        let finalChunk = '';
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          if (event.results[index].isFinal) {
            finalChunk += `${event.results[index][0].transcript} `;
          }
        }
        if (finalChunk.trim()) {
          this.draftMessage = `${this.draftMessage} ${finalChunk}`.trim();
        }
      };
      recognition.onerror = () => {
        this.micError = 'Could not use microphone. Check browser permission.';
        this.stopMic();
      };
      recognition.onend = () => {
        this.micActive = false;
      };
      recognition.start();
      this.micActive = true;
    } catch {
      this.micError = 'Could not start microphone.';
      this.speechRecognition = null;
      this.micActive = false;
    }
  }

  private stopMic() {
    if (!this.speechRecognition) {
      this.micActive = false;
      return;
    }
    try {
      this.speechRecognition.stop();
    } catch {
      // no-op
    }
    this.speechRecognition = null;
    this.micActive = false;
  }
}
