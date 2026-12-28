package com.netzwerk.vocab.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitFilterTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-28T10:00:00Z"), ZoneOffset.UTC);

    private ObjectMapper objectMapper;
    private RateLimitFilter filter;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper()
                .registerModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        filter = new RateLimitFilter(objectMapper, FIXED_CLOCK);
        filter.reset();
    }

    @Test
    void allowsUpToLimitAndBlocksLimitPlusOneWith429JsonAndRetryAfter() throws Exception {
        for (int i = 0; i < 15; i++) {
            MockHttpServletRequest req = postAuth("/api/auth/login", "10.0.0.1");
            MockHttpServletResponse res = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();
            filter.doFilter(req, res, chain);
            assertThat(res.getStatus()).isEqualTo(200);
            assertThat(chain.getRequest()).isNotNull();
        }

        MockHttpServletRequest blockedReq = postAuth("/api/auth/login", "10.0.0.1");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        MockFilterChain blockedChain = new MockFilterChain();
        filter.doFilter(blockedReq, blockedRes, blockedChain);

        assertThat(blockedRes.getStatus()).isEqualTo(429);
        assertThat(blockedChain.getRequest()).isNull();
        assertThat(blockedRes.getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
        assertThat(Long.parseLong(blockedRes.getHeader(HttpHeaders.RETRY_AFTER))).isGreaterThanOrEqualTo(1L);
        assertThat(blockedRes.getContentType()).startsWith("application/json");

        JsonNode body = objectMapper.readTree(blockedRes.getContentAsString());
        assertThat(body.get("status").asInt()).isEqualTo(429);
        assertThat(body.get("error").asText()).isEqualTo("Too Many Requests");
        assertThat(body.get("message").asText()).isNotBlank();
        assertThat(body.get("timestamp").asText()).isNotBlank();
    }

    @Test
    void respectsFirstIpInXForwardedForHeader() throws Exception {
        // Exhaust OTP limit (5 requests / 15 min) for 203.0.113.10 via X-Forwarded-For chain.
        for (int i = 0; i < 5; i++) {
            MockHttpServletRequest req = postAuth("/api/auth/forgot-password", "127.0.0.1");
            req.addHeader("X-Forwarded-For", " 203.0.113.10 , 10.0.0.5");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }

        // Same first forwarded IP (even behind different proxy / remoteAddr) is blocked.
        MockHttpServletRequest blocked = postAuth("/api/auth/forgot-password", "127.0.0.2");
        blocked.addHeader("X-Forwarded-For", "203.0.113.10, 10.0.0.9");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blocked, blockedRes, new MockFilterChain());
        assertThat(blockedRes.getStatus()).isEqualTo(429);

        // Different client IP behind the same remoteAddr is still allowed.
        MockHttpServletRequest otherClient = postAuth("/api/auth/forgot-password", "127.0.0.1");
        otherClient.addHeader("X-Forwarded-For", "203.0.113.20, 10.0.0.5");
        MockHttpServletResponse otherRes = new MockHttpServletResponse();
        filter.doFilter(otherClient, otherRes, new MockFilterChain());
        assertThat(otherRes.getStatus()).isEqualTo(200);
    }

    @Test
    void skipsNonAuthAndGetRequests() throws Exception {
        MockHttpServletRequest getLogin = new MockHttpServletRequest("GET", "/api/auth/login");
        getLogin.setServletPath("/api/auth/login");
        assertThat(filter.shouldNotFilter(getLogin)).isTrue();

        MockHttpServletRequest health = new MockHttpServletRequest("GET", "/api/health");
        health.setServletPath("/api/health");
        assertThat(filter.shouldNotFilter(health)).isTrue();
    }

    private static MockHttpServletRequest postAuth(String path, String remoteAddr) {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", path);
        req.setServletPath(path);
        req.setRemoteAddr(remoteAddr);
        return req;
    }
}
