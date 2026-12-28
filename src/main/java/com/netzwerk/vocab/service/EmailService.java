package com.netzwerk.vocab.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.exception.EmailDeliveryException;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Properties;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final URI RESEND_EMAILS_URI = URI.create("https://api.resend.com/emails");
    private static final Duration TIMEOUT = Duration.ofSeconds(10);
    private static final String EMAIL_SUBJECT = "Your WortiqA1 password reset code";

    private final String resendApiKey;
    private final String resendFromEmail;
    private final String smtpUsername;
    private final String smtpPassword;
    private final String smtpFromEmail;
    private final JavaMailSender smtpMailSender;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Autowired
    public EmailService(
            @Value("${app.resend.api-key:}") String resendApiKey,
            @Value("${app.resend.from-email:WortiqA1 <onboarding@resend.dev>}") String resendFromEmail,
            @Value("${app.mail.smtp-host:smtp.gmail.com}") String smtpHost,
            @Value("${app.mail.smtp-port:587}") int smtpPort,
            @Value("${app.mail.smtp-username:}") String smtpUsername,
            @Value("${app.mail.smtp-password:}") String smtpPassword,
            @Value("${app.mail.from-email:}") String smtpFromEmail,
            ObjectMapper objectMapper
    ) {
        this.resendApiKey = trimOrEmpty(resendApiKey);
        this.resendFromEmail = isBlank(resendFromEmail)
                ? "WortiqA1 <onboarding@resend.dev>"
                : resendFromEmail.trim();
        this.smtpUsername = trimOrEmpty(smtpUsername);
        this.smtpPassword = trimOrEmpty(smtpPassword);
        this.smtpFromEmail = isBlank(smtpFromEmail)
                ? (this.smtpUsername.isBlank() ? this.resendFromEmail : "WortiqA1 <" + this.smtpUsername + ">")
                : smtpFromEmail.trim();
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .build();
        this.smtpMailSender = (!this.smtpUsername.isBlank() && !this.smtpPassword.isBlank())
                ? buildSmtpSender(trimOrEmpty(smtpHost), smtpPort, this.smtpUsername, this.smtpPassword)
                : null;
    }

    EmailService(
            String resendApiKey,
            String resendFromEmail,
            String smtpUsername,
            String smtpPassword,
            String smtpFromEmail,
            JavaMailSender smtpMailSender,
            ObjectMapper objectMapper,
            HttpClient httpClient
    ) {
        this.resendApiKey = trimOrEmpty(resendApiKey);
        this.resendFromEmail = isBlank(resendFromEmail)
                ? "WortiqA1 <onboarding@resend.dev>"
                : resendFromEmail.trim();
        this.smtpUsername = trimOrEmpty(smtpUsername);
        this.smtpPassword = trimOrEmpty(smtpPassword);
        this.smtpFromEmail = isBlank(smtpFromEmail)
                ? this.resendFromEmail
                : smtpFromEmail.trim();
        this.smtpMailSender = smtpMailSender;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
    }

    public void sendPasswordResetOtp(String toEmail, String displayName, String otp) {
        String plainName = isBlank(displayName) ? "Learner" : displayName.trim();
        String safeName = escapeHtml(plainName);
        String textBody = buildTextBody(plainName, otp);
        String htmlBody = buildHtmlBody(safeName, otp);

        if (smtpMailSender != null) {
            sendViaSmtp(toEmail, textBody, htmlBody);
            return;
        }

        if (!resendApiKey.isBlank()) {
            sendViaResend(toEmail, textBody, htmlBody);
            return;
        }

        log.info("[DEV OTP] Password reset code for {}: {} (expires in 10 min)", toEmail, otp);
    }

    private void sendViaSmtp(String toEmail, String textBody, String htmlBody) {
        try {
            MimeMessage message = smtpMailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(smtpFromEmail);
            helper.setTo(toEmail);
            helper.setSubject(EMAIL_SUBJECT);
            helper.setText(textBody, htmlBody);
            smtpMailSender.send(message);
        } catch (MessagingException | MailException ex) {
            log.error("SMTP email delivery failed: {}", ex.getClass().getSimpleName());
            throw new EmailDeliveryException("Failed to send password reset email. Please try again shortly.", ex);
        }
    }

    private void sendViaResend(String toEmail, String textBody, String htmlBody) {
        Map<String, Object> payload = Map.of(
                "from", resendFromEmail,
                "to", List.of(toEmail),
                "subject", EMAIL_SUBJECT,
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

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = response.statusCode();
            if (status < 200 || status >= 300) {
                log.error("Resend email delivery failed with status={}", status);
                if (status == 403) {
                    throw new EmailDeliveryException(
                            "Email delivery is not enabled for this recipient yet. Configure Gmail SMTP or verify a Resend sender domain."
                    );
                }
                throw new EmailDeliveryException("Failed to send password reset email. Please try again shortly.");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.error("Resend email delivery interrupted");
            throw new EmailDeliveryException("Failed to send password reset email. Please try again shortly.", ex);
        } catch (IOException ex) {
            log.error("Resend email delivery failed due to I/O error");
            throw new EmailDeliveryException("Failed to send password reset email. Please try again shortly.", ex);
        }
    }

    private static JavaMailSender buildSmtpSender(String host, int port, String username, String password) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(host.isBlank() ? "smtp.gmail.com" : host);
        sender.setPort(port > 0 ? port : 587);
        sender.setUsername(username);
        sender.setPassword(password);
        sender.setDefaultEncoding(StandardCharsets.UTF_8.name());

        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.starttls.required", "true");
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
        return sender;
    }

    private String buildTextBody(String plainName, String otp) {
        return "Hi " + plainName + ",\n\n"
                + "Your WortiqA1 password reset code is: " + otp + "\n\n"
                + "This code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.\n\n"
                + "— WortiqA1";
    }

    private String buildHtmlBody(String safeName, String otp) {
        return """
                <div style="font-family:Inter,Arial,sans-serif;background-color:#131313;color:#e2e2e2;padding:32px;border-radius:12px;max-width:480px;margin:0 auto;">
                  <h2 style="margin:0 0 12px 0;color:#ffb1c3;font-size:20px;">WortiqA1 Password Reset</h2>
                  <p style="margin:0 0 16px 0;font-size:14px;line-height:1.5;color:#e2e2e2;">Hi %s,</p>
                  <p style="margin:0 0 20px 0;font-size:14px;line-height:1.5;color:#e5bcc4;">Use this 6-digit code to reset your password. It expires in <strong>10 minutes</strong>.</p>
                  <div style="background-color:#1c1b1b;border:1px solid #5c3f45;border-radius:10px;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#ffb1c3;margin:0 0 20px 0;">%s</div>
                  <p style="margin:0;font-size:12px;line-height:1.5;color:#9e8d91;">If you did not request a password reset, you can safely ignore this email.</p>
                </div>
                """.formatted(safeName, escapeHtml(otp));
    }

    private String escapeHtml(String input) {
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    private static String trimOrEmpty(String value) {
        return value == null ? "" : value.trim();
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }
}
