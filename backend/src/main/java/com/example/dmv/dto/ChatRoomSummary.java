package com.example.dmv.dto;

import java.time.LocalDateTime;

public class ChatRoomSummary {
    private String roomId;
    private String applicantAccountId;
    private String applicantName;
    private String assignedWorker;
    private String status;
    private Boolean waitingForWorker;
    private Integer unreadForWorker;
    private String lastMessagePreview;
    private LocalDateTime lastMessageAt;

    public String getRoomId() {
        return roomId;
    }

    public void setRoomId(String roomId) {
        this.roomId = roomId;
    }

    public String getApplicantAccountId() {
        return applicantAccountId;
    }

    public void setApplicantAccountId(String applicantAccountId) {
        this.applicantAccountId = applicantAccountId;
    }

    public String getApplicantName() {
        return applicantName;
    }

    public void setApplicantName(String applicantName) {
        this.applicantName = applicantName;
    }

    public String getAssignedWorker() {
        return assignedWorker;
    }

    public void setAssignedWorker(String assignedWorker) {
        this.assignedWorker = assignedWorker;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Boolean getWaitingForWorker() {
        return waitingForWorker;
    }

    public void setWaitingForWorker(Boolean waitingForWorker) {
        this.waitingForWorker = waitingForWorker;
    }

    public Integer getUnreadForWorker() {
        return unreadForWorker;
    }

    public void setUnreadForWorker(Integer unreadForWorker) {
        this.unreadForWorker = unreadForWorker;
    }

    public String getLastMessagePreview() {
        return lastMessagePreview;
    }

    public void setLastMessagePreview(String lastMessagePreview) {
        this.lastMessagePreview = lastMessagePreview;
    }

    public LocalDateTime getLastMessageAt() {
        return lastMessageAt;
    }

    public void setLastMessageAt(LocalDateTime lastMessageAt) {
        this.lastMessageAt = lastMessageAt;
    }
}

