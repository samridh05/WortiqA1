package com.netzwerk.vocab.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.exception.EmailDeliveryException;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailServiceTest {

    @Mock
    private JavaMailSender mailSender;

    @Mock
    private HttpClient httpClient;

    @Test
    void prefersSmtpWhenConfiguredAndSendsMimeMessage() {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        EmailService service = new EmailService(
                "re_unused_key",
                "WortiqA1 <onboarding@resend.dev>",
                "sender@gmail.com",
                "abcd efgh ijkl mnop",
                "WortiqA1 <sender@gmail.com>",
                mailSender,
                new ObjectMapper(),
                httpClient
        );

        assertThatCode(() -> service.sendPasswordResetOtp("friend@example.com", "Friend", "123456"))
                .doesNotThrowAnyException();

        verify(mailSender).send(mimeMessage);
    }

    @Test
    void smtpFailureThrowsEmailDeliveryException() {
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        doThrow(new MailSendException("SMTP auth failed")).when(mailSender).send(mimeMessage);

        EmailService service = new EmailService(
                "",
                "",
                "sender@gmail.com",
                "bad-password",
                "",
                mailSender,
                new ObjectMapper(),
                httpClient
        );

        assertThatThrownBy(() -> service.sendPasswordResetOtp("friend@example.com", "Friend", "123456"))
                .isInstanceOf(EmailDeliveryException.class)
                .hasMessageContaining("Failed to send password reset email");
    }

    @SuppressWarnings("unchecked")
    @Test
    void resend403ThrowsClearEmailDeliveryException() throws Exception {
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(403);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);

        EmailService service = new EmailService(
                "re_test_key",
                "WortiqA1 <onboarding@resend.dev>",
                "",
                "",
                "",
                null,
                new ObjectMapper(),
                httpClient
        );

        assertThatThrownBy(() -> service.sendPasswordResetOtp("other@example.com", "Other", "123456"))
                .isInstanceOf(EmailDeliveryException.class)
                .hasMessageContaining("SMTP")
                .hasMessageContaining("Resend");

        verify(mailSender, never()).send(any(MimeMessage.class));
    }
}
