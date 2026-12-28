package com.netzwerk.vocab.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.netzwerk.vocab.dto.ErrorResponse;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final String X_FORWARDED_FOR = "X-Forwarded-For";
    private static final String TOO_MANY_ATTEMPTS_MESSAGE =
            "Too many attempts. Please wait a moment and try again.";

    private static final int PRUNE_SIZE_THRESHOLD = 1_000;
    private static final int PRUNE_REQUEST_INTERVAL = 200;

    private static final RateLimitRule AUTH_STANDARD_RULE = new RateLimitRule(15, Duration.ofMinutes(1));
    private static final RateLimitRule AUTH_OTP_RULE = new RateLimitRule(5, Duration.ofMinutes(15));

    private static final Map<String, RateLimitRule> RULES_BY_PATH = Map.of(
            "/api/auth/login", AUTH_STANDARD_RULE,
            "/api/auth/register", AUTH_STANDARD_RULE,
            "/api/auth/oauth/google", AUTH_STANDARD_RULE,
            "/api/auth/forgot-password", AUTH_OTP_RULE,
            "/api/auth/verify-otp", AUTH_OTP_RULE,
            "/api/auth/reset-password", AUTH_OTP_RULE
    );

    private final ConcurrentHashMap<String, WindowCounter> counters = new ConcurrentHashMap<>();
    private final AtomicLong requestCount = new AtomicLong();

    private final ObjectMapper objectMapper;
    private final Clock clock;

    public RateLimitFilter(ObjectMapper objectMapper, Clock clock) {
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return resolveRule(request) == null;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        RateLimitRule rule = resolveRule(request);
        if (rule == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = resolvePath(request);
        String clientIp = resolveClientIp(request);
        String key = path + ":" + clientIp;

        RateLimitResult result = checkRequest(key, rule.maxRequests(), rule.window());
        if (!result.allowed()) {
            writeTooManyRequests(response, result.retryAfterSeconds());
            return;
        }

        filterChain.doFilter(request, response);
    }

    boolean allowRequest(String key, int maxRequests, Duration window) {
        return checkRequest(key, maxRequests, window).allowed();
    }

    void reset() {
        counters.clear();
        requestCount.set(0);
    }

    private RateLimitResult checkRequest(String key, int maxRequests, Duration window) {
        Instant now = clock.instant();
        maybePrune(now);

        AtomicReference<RateLimitResult> outcome = new AtomicReference<>();
        counters.compute(key, (k, existing) -> {
            if (existing == null || !now.isBefore(existing.windowEnd())) {
                Instant windowEnd = now.plus(window);
                if (maxRequests <= 0) {
                    outcome.set(new RateLimitResult(false, computeRetryAfterSeconds(now, windowEnd)));
                    return new WindowCounter(windowEnd, 0);
                }
                outcome.set(new RateLimitResult(true, 0L));
                return new WindowCounter(windowEnd, 1);
            }

            if (existing.count() < maxRequests) {
                outcome.set(new RateLimitResult(true, 0L));
                return new WindowCounter(existing.windowEnd(), existing.count() + 1);
            }

            outcome.set(new RateLimitResult(false, computeRetryAfterSeconds(now, existing.windowEnd())));
            return existing;
        });

        return outcome.get();
    }

    private void maybePrune(Instant now) {
        long seen = requestCount.incrementAndGet();
        if (seen % PRUNE_REQUEST_INTERVAL == 0 || counters.size() > PRUNE_SIZE_THRESHOLD) {
            counters.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().windowEnd()));
        }
    }

    private long computeRetryAfterSeconds(Instant now, Instant windowEnd) {
        long remainingMillis = Duration.between(now, windowEnd).toMillis();
        return Math.max(1L, (remainingMillis + 999L) / 1000L);
    }

    private RateLimitRule resolveRule(HttpServletRequest request) {
        if (!HttpMethod.POST.matches(request.getMethod())) {
            return null;
        }
        return RULES_BY_PATH.get(resolvePath(request));
    }

    private String resolvePath(HttpServletRequest request) {
        String servletPath = request.getServletPath();
        if (servletPath != null && !servletPath.isEmpty()) {
            return servletPath;
        }
        String uri = request.getRequestURI();
        if (uri == null) {
            return "";
        }
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            return uri.substring(contextPath.length());
        }
        return uri;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader(X_FORWARDED_FOR);
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            int commaIndex = forwardedFor.indexOf(',');
            String firstIp = (commaIndex >= 0 ? forwardedFor.substring(0, commaIndex) : forwardedFor).trim();
            if (!firstIp.isEmpty()) {
                return firstIp;
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr.trim() : "unknown";
    }

    private void writeTooManyRequests(HttpServletResponse response, long retryAfterSeconds) throws IOException {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());

        ErrorResponse body = new ErrorResponse(
                LocalDateTime.now(clock),
                HttpStatus.TOO_MANY_REQUESTS.value(),
                HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                TOO_MANY_ATTEMPTS_MESSAGE
        );
        objectMapper.writeValue(response.getOutputStream(), body);
    }

    private record RateLimitRule(int maxRequests, Duration window) {
    }

    private record WindowCounter(Instant windowEnd, int count) {
    }

    private record RateLimitResult(boolean allowed, long retryAfterSeconds) {
    }
}
