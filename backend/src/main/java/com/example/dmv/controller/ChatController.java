package com.example.dmv.controller;

import com.example.dmv.dto.AuditEvent;
import com.example.dmv.dto.ChatMessageEvent;
import com.example.dmv.dto.ChatMessagePayload;
import com.example.dmv.dto.ChatRoomCloseRequest;
import com.example.dmv.dto.ChatRoomJoinRequest;
import com.example.dmv.dto.ChatRoomOpenRequest;
import com.example.dmv.dto.ChatRoomSummary;
import com.example.dmv.model.ChatMessage;
import com.example.dmv.service.AuditEventService;
import com.example.dmv.service.ChatMessagingService;
import com.example.dmv.service.ChatRoomService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
@CrossOrigin(origins = "http://localhost:4200")
@Tag(name = "Chat", description = "Client-worker chat history and messaging endpoints")
public class ChatController {

    private final ChatMessagingService chatMessagingService;
    private final ChatRoomService chatRoomService;
    private final AuditEventService auditEventService;

    public ChatController(ChatMessagingService chatMessagingService, ChatRoomService chatRoomService,
            AuditEventService auditEventService) {
        this.chatMessagingService = chatMessagingService;
        this.chatRoomService = chatRoomService;
        this.auditEventService = auditEventService;
    }

    @PostMapping("/room/open")
    @Operation(summary = "Open or resume a client chat room scoped to account ID")
    public ResponseEntity<ChatRoomSummary> openClientRoom(@RequestBody ChatRoomOpenRequest request) {
        try {
            String accountId = request == null ? null : request.getAccountId();
            String applicantName = request == null ? null : request.getApplicantName();
            ChatRoomSummary summary = chatRoomService.openClientRoom(accountId, applicantName);
            auditEventService.publish(buildChatAudit(
                    "CHAT_REQUESTED",
                    summary,
                    summary.getApplicantName(),
                    "CLIENT",
                    "Client requested support chat.",
                    "CHAT_API"));
            return ResponseEntity.ok(summary);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().build();
        }
    }

    @GetMapping("/rooms")
    @Operation(summary = "Get worker queue and assigned chat rooms")
    public ResponseEntity<List<ChatRoomSummary>> getRooms(
            @RequestParam(defaultValue = "false") boolean waitingOnly,
            @RequestParam(required = false) String workerName) {
        return ResponseEntity.ok(chatRoomService.listRooms(waitingOnly, workerName));
    }

    @PostMapping("/room/{roomId}/join")
    @Operation(summary = "Assign worker to a waiting room and notify the client")
    public ResponseEntity<ChatRoomSummary> joinRoom(
            @PathVariable String roomId,
            @RequestBody ChatRoomJoinRequest request) {
        try {
            String workerName = request == null ? null : request.getWorkerName();
            ChatRoomSummary summary = chatRoomService.joinAsWorker(roomId, workerName);
            chatMessagingService.publishSystemNotice(
                    summary.getRoomId(),
                    summary.getAssignedWorker() + " joined the chat.");
            auditEventService.publish(buildChatAudit(
                    "CHAT_JOINED",
                    summary,
                    summary.getAssignedWorker(),
                    "WORKER",
                    "Supervisor joined applicant chat.",
                    "CHAT_API"));
            return ResponseEntity.ok(summary);
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().build();
        }
    }

    @PostMapping("/room/{roomId}/close")
    @Operation(summary = "End a chat room and notify the client")
    public ResponseEntity<ChatRoomSummary> closeRoom(
            @PathVariable String roomId,
            @RequestBody ChatRoomCloseRequest request) {
        try {
            String workerName = request == null ? null : request.getWorkerName();
            ChatRoomSummary summary = chatRoomService.closeRoom(roomId, workerName);
            String endedBy = (summary.getAssignedWorker() == null || summary.getAssignedWorker().isBlank())
                    ? "a supervisor"
                    : summary.getAssignedWorker();
            chatMessagingService.publishSystemNotice(
                    summary.getRoomId(),
                    "Chat ended by " + endedBy + ". You can start a new chat when needed.");
            auditEventService.publish(buildChatAudit(
                    "CHAT_CLOSED",
                    summary,
                    endedBy,
                    "WORKER",
                    "Chat session ended by supervisor.",
                    "CHAT_API"));
            return ResponseEntity.ok(summary);
        } catch (IllegalStateException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT).build();
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().build();
        }
    }

    @GetMapping("/history")
    @Operation(summary = "Get chat history for a room")
    public ResponseEntity<List<ChatMessageEvent>> getHistory(
            @RequestParam String roomId,
            @RequestParam(defaultValue = "100") int limit) {
        try {
            return ResponseEntity.ok(chatMessagingService.getRoomHistory(roomId, limit));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().build();
        }
    }

    @PostMapping("/send")
    @Operation(summary = "Send chat message through Kafka + WebSocket bridge")
    public ResponseEntity<ChatMessageEvent> sendMessage(@RequestBody ChatMessagePayload payload) {
        try {
            return ResponseEntity.ok(chatMessagingService.handleIncomingMessage(payload, "REST_API"));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().build();
        }
    }

    @GetMapping("/attachment/{messageId}")
    @Operation(summary = "Download chat attachment by message ID")
    public ResponseEntity<byte[]> downloadAttachment(@PathVariable Long messageId) {
        try {
            ChatMessage message = chatMessagingService.getAttachmentMessage(messageId);
            String contentType = (message.getAttachmentType() == null || message.getAttachmentType().isBlank())
                    ? MediaType.APPLICATION_OCTET_STREAM_VALUE
                    : message.getAttachmentType();
            String fileName = (message.getAttachmentName() == null || message.getAttachmentName().isBlank())
                    ? "attachment.bin"
                    : message.getAttachmentName().replace("\"", "");

            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(contentType))
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                    .body(message.getAttachmentData());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.notFound().build();
        }
    }

    private AuditEvent buildChatAudit(String eventType,
            ChatRoomSummary room,
            String actor,
            String actorRole,
            String details,
            String source) {
        AuditEvent event = new AuditEvent();
        event.setEventType(eventType);
        event.setAccountNumber(room.getApplicantAccountId());
        event.setApplicantName(room.getApplicantName());
        event.setActor(actor);
        event.setActorRole(actorRole);
        event.setRoomId(room.getRoomId());
        event.setStatus(room.getStatus());
        event.setOutcome(room.getStatus());
        event.setDetails(details);
        event.setSource(source);
        return event;
    }
}
