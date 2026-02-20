package com.example.dmv.service;

import com.example.dmv.dto.ChatMessageEvent;
import com.example.dmv.dto.ProgramEvent;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

@Service
public class ChatKafkaConsumer {

    private final SimpMessagingTemplate messagingTemplate;

    public ChatKafkaConsumer(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @KafkaListener(topics = "${app.kafka.topic.chat:client-worker-chat}", groupId = "${spring.kafka.consumer.group-id}")
    public void consumeChatMessage(ChatMessageEvent event) {
        if (event == null) {
            return;
        }
        String roomId = event.getRoomId();
        if (roomId == null || roomId.isBlank()) {
            return;
        }
        messagingTemplate.convertAndSend("/topic/chat/" + roomId, event);
    }

    @KafkaListener(topics = "${app.kafka.topic.program-events:program-events}", groupId = "${spring.kafka.consumer.group-id}")
    public void consumeProgramEvent(ProgramEvent event) {
        if (event == null) {
            return;
        }
        messagingTemplate.convertAndSend("/topic/program-events", event);
    }

    @KafkaListener(topics = "${app.kafka.topic.manual-review-events:manual-review-events}", groupId = "${spring.kafka.consumer.group-id}")
    public void consumeManualReviewEvent(ProgramEvent event) {
        if (event == null) {
            return;
        }
        messagingTemplate.convertAndSend("/topic/manual-review-events", event);
    }
}
