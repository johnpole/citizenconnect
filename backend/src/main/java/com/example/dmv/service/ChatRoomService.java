package com.example.dmv.service;

import com.example.dmv.dto.ChatRoomSummary;
import com.example.dmv.model.ChatMessage;
import com.example.dmv.model.ChatRoom;
import com.example.dmv.model.ChatRoomStatus;
import com.example.dmv.repository.ChatRoomRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class ChatRoomService {
    private final ChatRoomRepository chatRoomRepository;

    public ChatRoomService(ChatRoomRepository chatRoomRepository) {
        this.chatRoomRepository = chatRoomRepository;
    }

    public ChatRoomSummary openClientRoom(String accountId, String applicantName) {
        String normalizedAccount = normalizeAccountId(accountId);
        LocalDateTime now = LocalDateTime.now();

        ChatRoom room = chatRoomRepository.findTopByApplicantAccountIdAndStatusInOrderByUpdatedAtDesc(
                normalizedAccount,
                List.of(ChatRoomStatus.WAITING, ChatRoomStatus.ACTIVE))
                .orElseGet(() -> {
                    ChatRoom created = new ChatRoom();
                    created.setRoomId(generateRoomId(normalizedAccount));
                    created.setCreatedAt(now);
                    created.setUnreadForWorker(0);
                    return created;
                });

        room.setApplicantAccountId(normalizedAccount);
        if (!safeTrim(applicantName).isEmpty()) {
            room.setApplicantName(safeTrim(applicantName));
        }
        room.setUpdatedAt(now);
        if (room.getStatus() == ChatRoomStatus.CLOSED) {
            room.setStatus(ChatRoomStatus.WAITING);
        }
        if (safeTrim(room.getAssignedWorker()).isEmpty()) {
            room.setStatus(ChatRoomStatus.WAITING);
        } else {
            room.setStatus(ChatRoomStatus.ACTIVE);
        }

        return toSummary(chatRoomRepository.save(room));
    }

    public ChatRoomSummary joinAsWorker(String roomId, String workerName) {
        String normalizedRoomId = normalizeRoomId(roomId);
        String normalizedWorker = safeTrim(workerName);
        if (normalizedWorker.isEmpty()) {
            throw new IllegalArgumentException("workerName is required.");
        }

        ChatRoom room = chatRoomRepository.findByRoomId(normalizedRoomId)
                .orElseThrow(() -> new IllegalArgumentException("Chat room not found."));

        String existingWorker = safeTrim(room.getAssignedWorker());
        if (!existingWorker.isEmpty() && !existingWorker.equalsIgnoreCase(normalizedWorker)) {
            throw new IllegalStateException("Room is already assigned to another supervisor.");
        }

        room.setAssignedWorker(normalizedWorker);
        room.setStatus(ChatRoomStatus.ACTIVE);
        room.setUnreadForWorker(0);
        room.setUpdatedAt(LocalDateTime.now());

        return toSummary(chatRoomRepository.save(room));
    }

    public ChatRoomSummary closeRoom(String roomId, String workerName) {
        String normalizedRoomId = normalizeRoomId(roomId);
        String normalizedWorker = safeTrim(workerName);
        if (normalizedWorker.isEmpty()) {
            throw new IllegalArgumentException("workerName is required.");
        }

        ChatRoom room = chatRoomRepository.findByRoomId(normalizedRoomId)
                .orElseThrow(() -> new IllegalArgumentException("Chat room not found."));

        String assignedWorker = safeTrim(room.getAssignedWorker());
        if (!assignedWorker.isEmpty() && !assignedWorker.equalsIgnoreCase(normalizedWorker)) {
            throw new IllegalStateException("Only the assigned supervisor can end this chat.");
        }

        if (assignedWorker.isEmpty()) {
            room.setAssignedWorker(normalizedWorker);
        }

        room.setStatus(ChatRoomStatus.CLOSED);
        room.setUnreadForWorker(0);
        room.setUpdatedAt(LocalDateTime.now());

        return toSummary(chatRoomRepository.save(room));
    }

    public List<ChatRoomSummary> listRooms(boolean waitingOnly, String workerName) {
        List<ChatRoom> rooms;
        if (waitingOnly) {
            rooms = chatRoomRepository.findByStatusOrderByLastMessageAtDescUpdatedAtDesc(ChatRoomStatus.WAITING);
        } else {
            rooms = chatRoomRepository.findByStatusInOrderByLastMessageAtDescUpdatedAtDesc(
                    List.of(ChatRoomStatus.WAITING, ChatRoomStatus.ACTIVE));
        }

        String normalizedWorker = safeTrim(workerName);
        if (!waitingOnly && !normalizedWorker.isEmpty()) {
            rooms = rooms.stream()
                    .filter(room -> room.getStatus() == ChatRoomStatus.WAITING
                            || normalizedWorker.equalsIgnoreCase(safeTrim(room.getAssignedWorker())))
                    .toList();
        }

        return rooms.stream().map(this::toSummary).toList();
    }

    public boolean isRoomClosed(String roomId) {
        String normalizedRoomId = normalizeRoomId(roomId);
        return chatRoomRepository.findByRoomId(normalizedRoomId)
                .map(room -> room.getStatus() == ChatRoomStatus.CLOSED)
                .orElse(false);
    }

    public void trackMessage(ChatMessage message) {
        if (message == null) {
            return;
        }

        String normalizedRoomId;
        try {
            normalizedRoomId = normalizeRoomId(message.getRoomId());
        } catch (IllegalArgumentException ex) {
            return;
        }

        ChatRoom room = chatRoomRepository.findByRoomId(normalizedRoomId).orElseGet(() -> {
            ChatRoom created = new ChatRoom();
            created.setRoomId(normalizedRoomId);
            created.setApplicantAccountId(extractAccountFromRoomId(normalizedRoomId));
            created.setStatus(ChatRoomStatus.WAITING);
            created.setUnreadForWorker(0);
            created.setCreatedAt(LocalDateTime.now());
            return created;
        });

        String senderRole = safeTrim(message.getSenderRole()).toUpperCase(Locale.US);
        LocalDateTime sentAt = message.getSentAt() != null ? message.getSentAt() : LocalDateTime.now();

        if ("CLIENT".equals(senderRole)) {
            if (safeTrim(room.getApplicantName()).isEmpty()) {
                room.setApplicantName(safeTrim(message.getSender()));
            }
            if (safeTrim(room.getAssignedWorker()).isEmpty()) {
                room.setStatus(ChatRoomStatus.WAITING);
                room.setUnreadForWorker((room.getUnreadForWorker() == null ? 0 : room.getUnreadForWorker()) + 1);
            } else {
                room.setStatus(ChatRoomStatus.ACTIVE);
            }
        } else if ("WORKER".equals(senderRole)) {
            if (safeTrim(room.getAssignedWorker()).isEmpty()) {
                room.setAssignedWorker(safeTrim(message.getSender()));
            }
            room.setStatus(ChatRoomStatus.ACTIVE);
            room.setUnreadForWorker(0);
        }

        room.setLastMessageAt(sentAt);
        room.setLastMessagePreview(buildPreview(message));
        room.setUpdatedAt(LocalDateTime.now());
        if (room.getStatus() == null) {
            room.setStatus(ChatRoomStatus.WAITING);
        }
        if (room.getUnreadForWorker() == null) {
            room.setUnreadForWorker(0);
        }

        chatRoomRepository.save(room);
    }

    public String normalizeRoomId(String roomId) {
        String value = safeTrim(roomId).toLowerCase(Locale.US);
        if (value.isEmpty()) {
            throw new IllegalArgumentException("roomId is required.");
        }
        if (!value.matches("[a-z0-9][a-z0-9-]{1,119}")) {
            throw new IllegalArgumentException("roomId format is invalid.");
        }
        return value;
    }

    private ChatRoomSummary toSummary(ChatRoom room) {
        ChatRoomStatus status = room.getStatus() == null ? ChatRoomStatus.WAITING : room.getStatus();

        ChatRoomSummary summary = new ChatRoomSummary();
        summary.setRoomId(room.getRoomId());
        summary.setApplicantAccountId(room.getApplicantAccountId());
        summary.setApplicantName(room.getApplicantName());
        summary.setAssignedWorker(room.getAssignedWorker());
        summary.setStatus(status.name());
        summary.setWaitingForWorker(status == ChatRoomStatus.WAITING);
        summary.setUnreadForWorker(room.getUnreadForWorker() == null ? 0 : room.getUnreadForWorker());
        summary.setLastMessagePreview(room.getLastMessagePreview());
        summary.setLastMessageAt(room.getLastMessageAt());
        return summary;
    }

    private String buildPreview(ChatMessage message) {
        String plainMessage = safeTrim(message.getMessage());
        if (!plainMessage.isEmpty()) {
            return truncate(plainMessage, 180);
        }

        if (message.getAttachmentData() != null && message.getAttachmentData().length > 0) {
            String attachment = safeTrim(message.getAttachmentName());
            return attachment.isEmpty() ? "Document attached" : "Document attached: " + attachment;
        }

        String transcript = safeTrim(message.getTranscript());
        if (!transcript.isEmpty()) {
            return truncate(transcript, 180);
        }

        return "Message received";
    }

    private String truncate(String value, int maxLength) {
        if (value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength - 3) + "...";
    }

    private String generateRoomId(String accountId) {
        String token = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toLowerCase(Locale.US);
        return "acct-" + accountId.toLowerCase(Locale.US) + "-" + token;
    }

    private String normalizeAccountId(String accountId) {
        String normalized = safeTrim(accountId).toUpperCase(Locale.US).replaceAll("[^A-Z0-9-]", "");
        if (normalized.isEmpty()) {
            throw new IllegalArgumentException("accountId is required.");
        }
        return normalized;
    }

    private String extractAccountFromRoomId(String roomId) {
        if (roomId.startsWith("acct-") && roomId.length() > 5) {
            return roomId.substring(5).toUpperCase(Locale.US);
        }
        return null;
    }

    private String safeTrim(String value) {
        return value == null ? "" : value.trim();
    }
}
