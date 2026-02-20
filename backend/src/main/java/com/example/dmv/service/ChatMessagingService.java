package com.example.dmv.service;

import com.example.dmv.dto.ChatMessageEvent;
import com.example.dmv.dto.ChatMessagePayload;
import com.example.dmv.model.ChatMessage;
import com.example.dmv.repository.ChatMessageRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Base64;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Service
public class ChatMessagingService {
    private static final Logger log = LoggerFactory.getLogger(ChatMessagingService.class);
    private static final int MAX_HISTORY_LIMIT = 200;
    private static final int MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

    private final ChatMessageRepository chatMessageRepository;
    private final ChatRoomService chatRoomService;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final SimpMessagingTemplate messagingTemplate;

    @Value("${app.kafka.topic.chat:client-worker-chat}")
    private String chatTopic;

    public ChatMessagingService(ChatMessageRepository chatMessageRepository,
            ChatRoomService chatRoomService,
            KafkaTemplate<String, Object> kafkaTemplate,
            SimpMessagingTemplate messagingTemplate) {
        this.chatMessageRepository = chatMessageRepository;
        this.chatRoomService = chatRoomService;
        this.kafkaTemplate = kafkaTemplate;
        this.messagingTemplate = messagingTemplate;
    }

    public ChatMessageEvent handleIncomingMessage(ChatMessagePayload payload, String source) {
        ChatMessage normalized = normalize(payload);
        ChatMessage saved = chatMessageRepository.save(normalized);
        chatRoomService.trackMessage(saved);
        ChatMessageEvent event = toEvent(saved, source);

        publishToKafka(event);
        return event;
    }

    public List<ChatMessageEvent> getRoomHistory(String roomId, int limit) {
        String normalizedRoom = normalizeRoomId(roomId);
        int safeLimit = Math.min(Math.max(limit, 1), MAX_HISTORY_LIMIT);

        List<ChatMessage> newestFirst = chatMessageRepository.findByRoomIdOrderBySentAtDesc(
                normalizedRoom,
                PageRequest.of(0, safeLimit));

        List<ChatMessageEvent> events = new ArrayList<>();
        for (ChatMessage message : newestFirst) {
            events.add(toEvent(message, "HISTORY"));
        }
        Collections.reverse(events);
        return events;
    }

    public ChatMessage getAttachmentMessage(Long messageId) {
        ChatMessage message = chatMessageRepository.findById(messageId)
                .orElseThrow(() -> new IllegalArgumentException("Chat message not found."));

        byte[] attachment = message.getAttachmentData();
        if (attachment == null || attachment.length == 0) {
            throw new IllegalArgumentException("No attachment found for this message.");
        }
        return message;
    }

    public ChatMessagePayload toPayloadFromLegacyMessage(String rawMessage) {
        ChatMessagePayload payload = new ChatMessagePayload();
        payload.setRoomId("legacy-room");
        payload.setSender("Legacy Client");
        payload.setSenderRole("UNKNOWN");
        payload.setMessage(rawMessage);
        payload.setHasAudio(false);
        return payload;
    }

    public ChatMessageEvent publishSystemNotice(String roomId, String message) {
        ChatMessagePayload payload = new ChatMessagePayload();
        payload.setRoomId(roomId);
        payload.setSender("CitizenConnect System");
        payload.setSenderRole("SYSTEM");
        payload.setMessage(message);
        payload.setHasAudio(false);
        return handleIncomingMessage(payload, "SYSTEM_NOTICE");
    }

    private ChatMessage normalize(ChatMessagePayload payload) {
        if (payload == null) {
            throw new IllegalArgumentException("Chat payload is required.");
        }

        String normalizedRoomId = normalizeRoomId(payload.getRoomId());
        String senderRole = safeDefault(payload.getSenderRole(), "UNKNOWN");
        if (!"SYSTEM".equalsIgnoreCase(senderRole) && chatRoomService.isRoomClosed(normalizedRoomId)) {
            throw new IllegalArgumentException("Chat room is closed. Start a new chat session.");
        }

        String message = safeTrim(payload.getMessage());
        String transcript = safeTrim(payload.getTranscript());
        byte[] attachmentData = decodeAttachment(payload.getAttachmentBase64());
        boolean hasAttachment = attachmentData.length > 0;
        if (message.isEmpty() && transcript.isEmpty() && !hasAttachment) {
            throw new IllegalArgumentException("Provide message text or an attachment.");
        }

        ChatMessage entity = new ChatMessage();
        entity.setRoomId(normalizedRoomId);
        entity.setSender(safeDefault(payload.getSender(), "Anonymous User"));
        entity.setSenderRole(senderRole);
        entity.setRecipient(safeTrim(payload.getRecipient()));
        entity.setMessage(message);
        entity.setTranscript(transcript);
        entity.setHasAudio(Boolean.TRUE.equals(payload.getHasAudio()));
        entity.setAttachmentData(hasAttachment ? attachmentData : null);
        entity.setAttachmentName(hasAttachment ? safeDefault(payload.getAttachmentName(), "attachment.bin") : null);
        entity.setAttachmentType(
                hasAttachment ? safeDefault(payload.getAttachmentType(), "application/octet-stream") : null);
        entity.setAttachmentSizeBytes(hasAttachment ? Long.valueOf(attachmentData.length) : null);
        entity.setSentAt(payload.getSentAt() != null ? payload.getSentAt() : LocalDateTime.now());
        return entity;
    }

    private ChatMessageEvent toEvent(ChatMessage message, String source) {
        ChatMessageEvent event = new ChatMessageEvent();
        event.setId(message.getId());
        event.setRoomId(message.getRoomId());
        event.setSender(message.getSender());
        event.setSenderRole(message.getSenderRole());
        event.setRecipient(message.getRecipient());
        event.setMessage(message.getMessage());
        event.setTranscript(message.getTranscript());
        event.setHasAudio(Boolean.TRUE.equals(message.getHasAudio()));
        event.setHasAttachment(message.getAttachmentData() != null && message.getAttachmentData().length > 0);
        event.setAttachmentName(message.getAttachmentName());
        event.setAttachmentType(message.getAttachmentType());
        event.setAttachmentSizeBytes(message.getAttachmentSizeBytes());
        event.setSentAt(message.getSentAt());
        event.setSource(source);
        return event;
    }

    private byte[] decodeAttachment(String payloadValue) {
        String encoded = safeTrim(payloadValue);
        if (encoded.isEmpty()) {
            return new byte[0];
        }

        String base64Data = encoded;
        if (encoded.startsWith("data:")) {
            int commaIndex = encoded.indexOf(',');
            if (commaIndex < 0 || commaIndex >= encoded.length() - 1) {
                throw new IllegalArgumentException("Invalid attachment format.");
            }
            base64Data = encoded.substring(commaIndex + 1);
        }

        final byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(base64Data);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Attachment could not be decoded.");
        }

        if (decoded.length > MAX_ATTACHMENT_BYTES) {
            throw new IllegalArgumentException("Attachment must be 2 MB or smaller.");
        }
        return decoded;
    }

    private void publishToKafka(ChatMessageEvent event) {
        try {
            kafkaTemplate.send(chatTopic, event.getRoomId(), event).whenComplete((result, error) -> {
                if (error != null) {
                    log.warn("Kafka chat publish failed for room {}: {}", event.getRoomId(), error.getMessage());
                    // Fallback so chat still works if Kafka is temporarily down.
                    messagingTemplate.convertAndSend("/topic/chat/" + event.getRoomId(), event);
                }
            });
        } catch (Exception ex) {
            log.warn("Kafka chat publish threw exception for room {}: {}", event.getRoomId(), ex.getMessage());
            messagingTemplate.convertAndSend("/topic/chat/" + event.getRoomId(), event);
        }
    }

    private String normalizeRoomId(String roomId) {
        return chatRoomService.normalizeRoomId(roomId);
    }

    private String safeTrim(String value) {
        return value == null ? "" : value.trim();
    }

    private String safeDefault(String value, String fallback) {
        String trimmed = safeTrim(value);
        return trimmed.isEmpty() ? fallback : trimmed;
    }
}
