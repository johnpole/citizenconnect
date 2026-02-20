package com.example.dmv.repository;

import com.example.dmv.model.ChatRoom;
import com.example.dmv.model.ChatRoomStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ChatRoomRepository extends JpaRepository<ChatRoom, Long> {
    Optional<ChatRoom> findByRoomId(String roomId);

    Optional<ChatRoom> findTopByApplicantAccountIdAndStatusInOrderByUpdatedAtDesc(
            String applicantAccountId,
            List<ChatRoomStatus> statuses);

    List<ChatRoom> findByStatusOrderByLastMessageAtDescUpdatedAtDesc(ChatRoomStatus status);

    List<ChatRoom> findByStatusInOrderByLastMessageAtDescUpdatedAtDesc(List<ChatRoomStatus> statuses);
}
