package com.netzwerk.vocab.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final URI RESEND_EMAILS_URI = URI.create("https://api.resend.com/emails");
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    private final String resendApiKey;
    private final String fromEmail;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public EmailService(
            @Value("${app.resend.api-key:}") String resendApiKey,
            @Value("${app.resend.from-email:WortiqA1 <onboarding@resend.dev>}") String fromEmail,
            ObjectMapper objectMapper
    ) {
        this.resendApiKey = resendApiKey == null ? "" : resendApiKey.trim();
        this.fromEmail = fromEmail == null || fromEmail.isBlank()
                ? "WortiqA1 <onboarding@resend.dev>"
                : fromEmail.trim();
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .build();
    }

    public void sendPasswordResetOtp(String toEmail, String displayName, String otp) {
        if (resendApiKey.isBlank()) {
            log.info("[DEV OTP] Password reset code for {}: {} (expires in 10 min)", toEmail, otp);
            return;
        }

        String safeName = escapeHtml(displayName == null || displayName.isBlank() ? "Learner" : displayName.trim());
        String plainName = displayName == null || displayName.isBlank() ? "Learner" : displayName.trim();

        String textBody = "Hi " + plainName + ",\n\n"
                + "Your WortiqA1 password reset code is: " + otp + "\n\n"
                + "This code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.\n\n"
                + "— WortiqA1";

        String htmlBody = """
                <div style="font-family:Inter,Arial,sans-serif;background-color:#131313;color:#e2e2e2;padding:32px;border-radius:12px;max-width:480px;margin:0 auto;">
                  <h2 style="margin:0 0 12px 0;color:#ffb1c3;font-size:20px;">WortiqA1 Password Reset</h2>
                  <p style="margin:0 0 16px 0;font-size:14px;line-height:1.5;color:#e2e2e2;">Hi %s,</p>
                  <p style="margin:0 0 20px 0;font-size:14px;line-height:1.5;color:#e5bcc4;">Use this 6-digit code to reset your password. It expires in <strong>10 minutes</strong>.</p>
                  <div style="background-color:#1c1b1b;border:1px solid #5c3f45;border-radius:10px;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#ffb1c3;margin:0 0 20px 0;">%s</div>
                  <p style="margin:0;font-size:12px;line-height:1.5;color:#9e8d91;">If you did not request a password reset, you can safely ignore this email.</p>
                </div>
                """.formatted(safeName, escapeHtml(otp));

        Map<String, Object> payload = Map.of(
                "from", fromEmail,
                "to", List.of(toEmail),
                "subject", "Your WortiqA1 password reset code",
                "html", htmlBody,
                "text", textBody
        );

        try {
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder(RESEND_EMAILS_URI)
                    .timeout(TIMEOUT)
                    .header("Authorization", "Bearer " + resendApiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            int status = response.statusCode();
            if (status < 200 || status >= 300) {
                log.error("Resend email delivery failed with status={}", status);
                throw new IllegalStateException("Failed to send password reset email.");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.error("Resend email delivery interrupted");
            throw new IllegalStateException("Failed to send password reset email.", ex);
        } catch (IOException ex) {
            log.error("Resend email delivery failed due to I/O error");
            throw new IllegalStateException("Failed to send password reset email.", ex);
        }
    }

    private String escapeHtml(String input) {
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
