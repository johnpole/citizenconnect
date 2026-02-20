import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';

declare var SockJS: any;
declare var Stomp: any;

export interface ChatMessageEvent {
  id?: number;
  roomId: string;
  sender: string;
  senderRole: string;
  recipient?: string;
  message?: string;
  transcript?: string;
  hasAudio?: boolean;
  hasAttachment?: boolean;
  attachmentName?: string;
  attachmentType?: string;
  attachmentSizeBytes?: number;
  attachmentBase64?: string;
  sentAt?: string;
  source?: string;
}

export interface ChatRoomSummary {
  roomId: string;
  applicantAccountId?: string;
  applicantName?: string;
  assignedWorker?: string;
  status?: string;
  waitingForWorker?: boolean;
  unreadForWorker?: number;
  lastMessagePreview?: string;
  lastMessageAt?: string;
}

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  private readonly apiUrl = 'http://localhost:8080/api/chat';
  private stompClient: any;
  private roomSubscription: any;
  private connected = false;
  private activeRoom = '';
  private readonly messageStore = new BehaviorSubject<ChatMessageEvent[]>([]);
  readonly messages$ = this.messageStore.asObservable();

  constructor(private http: HttpClient) { }

  connect(roomId: string) {
    const normalizedRoom = this.normalizeRoomId(roomId);
    if (!normalizedRoom) {
      return;
    }
    this.activeRoom = normalizedRoom;
    if (this.connected && this.stompClient) {
      this.subscribeToRoom(this.activeRoom);
      return;
    }

    const socket = new SockJS('http://localhost:8080/modern-serve-ws');
    this.stompClient = Stomp.over(socket);
    this.stompClient.reconnect_delay = 5000;
    this.stompClient.connect(
      {},
      () => {
        this.connected = true;
        this.subscribeToRoom(this.activeRoom);
      },
      () => {
        this.connected = false;
      }
    );
  }

  disconnect() {
    if (this.roomSubscription) {
      this.roomSubscription.unsubscribe();
      this.roomSubscription = null;
    }
    if (this.stompClient && this.connected) {
      this.stompClient.disconnect(() => undefined);
    }
    this.connected = false;
    this.stompClient = null;
    this.activeRoom = '';
    this.messageStore.next([]);
  }

  openClientRoom(accountId: string, applicantName: string) {
    return this.http.post<ChatRoomSummary>(`${this.apiUrl}/room/open`, {
      accountId: (accountId || '').trim(),
      applicantName: (applicantName || '').trim()
    });
  }

  getWorkerRooms(waitingOnly = false, workerName?: string) {
    let params = new HttpParams().set('waitingOnly', waitingOnly ? 'true' : 'false');
    const normalizedWorker = (workerName || '').trim();
    if (normalizedWorker) {
      params = params.set('workerName', normalizedWorker);
    }
    return this.http.get<ChatRoomSummary[]>(`${this.apiUrl}/rooms`, { params });
  }

  joinRoomAsWorker(roomId: string, workerName: string) {
    const encodedRoom = encodeURIComponent((roomId || '').trim().toLowerCase());
    return this.http.post<ChatRoomSummary>(`${this.apiUrl}/room/${encodedRoom}/join`, {
      workerName: (workerName || '').trim()
    });
  }

  endRoomAsWorker(roomId: string, workerName: string) {
    const encodedRoom = encodeURIComponent((roomId || '').trim().toLowerCase());
    return this.http.post<ChatRoomSummary>(`${this.apiUrl}/room/${encodedRoom}/close`, {
      workerName: (workerName || '').trim()
    });
  }

  joinRoom(roomId: string) {
    const nextRoom = this.normalizeRoomId(roomId);
    if (!nextRoom) {
      this.activeRoom = '';
      this.messageStore.next([]);
      return;
    }
    this.activeRoom = nextRoom;
    this.connect(nextRoom);
    this.loadHistory(nextRoom);
  }

  sendMessage(payload: Partial<ChatMessageEvent>) {
    if (!this.activeRoom) {
      return;
    }

    const normalizedPayloadRoom = this.normalizeRoomId(payload.roomId || this.activeRoom);
    const data: ChatMessageEvent = {
      roomId: normalizedPayloadRoom || this.activeRoom,
      sender: (payload.sender || 'Anonymous User').trim(),
      senderRole: (payload.senderRole || 'UNKNOWN').trim(),
      recipient: payload.recipient?.trim(),
      message: payload.message?.trim(),
      transcript: payload.transcript?.trim(),
      hasAudio: !!payload.hasAudio,
      attachmentName: payload.attachmentName?.trim(),
      attachmentType: payload.attachmentType?.trim(),
      attachmentBase64: payload.attachmentBase64?.trim()
    };

    if (!data.message && !data.transcript && !data.attachmentBase64) {
      return;
    }

    // Attachments are sent via REST to avoid websocket frame-size issues.
    if (data.attachmentBase64 || !this.connected || !this.stompClient) {
      this.http.post<ChatMessageEvent>(`${this.apiUrl}/send`, data).subscribe({
        next: message => this.upsertMessage(message),
        error: () => undefined
      });
      return;
    }

    this.stompClient.send('/app/chat.send', {}, JSON.stringify(data));
  }

  private subscribeToRoom(roomId: string) {
    if (!this.stompClient || !this.connected) {
      return;
    }

    if (this.roomSubscription) {
      this.roomSubscription.unsubscribe();
    }

    this.roomSubscription = this.stompClient.subscribe(`/topic/chat/${roomId}`, (messageFrame: any) => {
      const parsed = this.parseEvent(messageFrame?.body);
      if (!parsed) {
        return;
      }
      this.upsertMessage(parsed);
    });
  }

  private loadHistory(roomId: string) {
    if (!roomId) {
      this.messageStore.next([]);
      return;
    }

    const params = new HttpParams()
      .set('roomId', roomId)
      .set('limit', '100');

    this.http.get<ChatMessageEvent[]>(`${this.apiUrl}/history`, { params }).subscribe({
      next: history => this.messageStore.next(history || []),
      error: () => this.messageStore.next([])
    });
  }

  private parseEvent(rawBody: string | undefined): ChatMessageEvent | null {
    if (!rawBody) {
      return null;
    }

    try {
      const parsed = JSON.parse(rawBody) as Partial<ChatMessageEvent>;
      const normalizedRoomId = this.normalizeRoomId(parsed.roomId || this.activeRoom);
      if (!normalizedRoomId) {
        return null;
      }
      return {
        roomId: normalizedRoomId,
        sender: parsed.sender || 'Unknown',
        senderRole: parsed.senderRole || 'UNKNOWN',
        recipient: parsed.recipient,
        message: parsed.message,
        transcript: parsed.transcript,
        hasAudio: parsed.hasAudio,
        hasAttachment: parsed.hasAttachment,
        attachmentName: parsed.attachmentName,
        attachmentType: parsed.attachmentType,
        attachmentSizeBytes: parsed.attachmentSizeBytes,
        sentAt: parsed.sentAt,
        source: parsed.source,
        id: parsed.id
      };
    } catch {
      if (!this.activeRoom) {
        return null;
      }
      return {
        roomId: this.activeRoom,
        sender: 'System',
        senderRole: 'SYSTEM',
        message: rawBody
      };
    }
  }

  private normalizeRoomId(roomId: string): string {
    return (roomId || '').trim().toLowerCase();
  }

  downloadAttachment(messageId: number) {
    return this.http.get(`${this.apiUrl}/attachment/${messageId}`, { responseType: 'blob' });
  }

  private upsertMessage(message: ChatMessageEvent | null | undefined) {
    if (!message) return;
    const next = [...this.messageStore.value];
    if (message.id != null) {
      const existingIndex = next.findIndex(item => item.id === message.id);
      if (existingIndex >= 0) {
        next[existingIndex] = { ...next[existingIndex], ...message };
        this.messageStore.next(next);
        return;
      }
    }
    next.push(message);
    this.messageStore.next(next);
  }
}
