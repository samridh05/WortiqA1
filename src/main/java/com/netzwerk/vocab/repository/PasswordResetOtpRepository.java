package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.PasswordResetOtp;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.Optional;

public interface PasswordResetOtpRepository extends JpaRepository<PasswordResetOtp, Long> {

    Optional<PasswordResetOtp> findTopByUser_IdAndUsedFalseOrderByCreatedAtDesc(Long userId);

    long countByUser_IdAndCreatedAtAfter(Long userId, LocalDateTime since);
}
