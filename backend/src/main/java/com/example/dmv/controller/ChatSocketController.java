package com.example.dmv.controller;

import com.example.dmv.dto.ChatMessagePayload;
import com.example.dmv.service.ChatMessagingService;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

@Controller
public class ChatSocketController {

    private final ChatMessagingService chatMessagingService;

    public ChatSocketController(ChatMessagingService chatMessagingService) {
        this.chatMessagingService = chatMessagingService;
    }

    @MessageMapping("/chat")
    public void handleLegacyChat(String message) {
        ChatMessagePayload payload = chatMessagingService.toPayloadFromLegacyMessage(message);
        chatMessagingService.handleIncomingMessage(payload, "WS_LEGACY");
    }

    @MessageMapping("/chat.send")
    public void handleStructuredChat(ChatMessagePayload payload) {
        chatMessagingService.handleIncomingMessage(payload, "WEBSOCKET");
    }
}
