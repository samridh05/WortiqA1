package com.netzwerk.vocab.config;

import com.netzwerk.vocab.service.AuthService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class UsernameBackfillRunner implements CommandLineRunner {

    private final AuthService authService;

    public UsernameBackfillRunner(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public void run(String... args) {
        authService.backfillMissingUsernames();
    }
}
