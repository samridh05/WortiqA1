package com.netzwerk.vocab.repository;

import com.netzwerk.vocab.entity.AiUsageDaily;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface AiUsageDailyRepository extends JpaRepository<AiUsageDaily, Long> {

    Optional<AiUsageDaily> findByUser_IdAndUsageDate(Long userId, LocalDate usageDate);
}
