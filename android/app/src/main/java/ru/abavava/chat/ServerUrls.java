package ru.abavava.chat;

/**
 * Нормализация адреса веб-клиента для WebView.
 * Production origin: {@code https://ababawa.tssv85.com}
 * (REST {@code /api/v1}, WebSocket {@code wss://ababawa.tssv85.com/api/v1/ws}).
 */
final class ServerUrls {
    static final String PRODUCTION_SERVER_URL = "https://ababawa.tssv85.com";
    static final String LEGACY_LAN_SERVER_URL = "https://192.168.1.222:5174";
    static final String LEGACY_TYPO_HTTPS_URL = "https://abavava.tssv85.com";
    static final String LEGACY_TYPO_HTTP_URL = "http://abavava.tssv85.com";

    private ServerUrls() {}

    static String normalize(String raw) {
        if (raw == null) return "";
        String value = raw.trim().replaceAll("/+$", "");
        if (value.isEmpty()) return "";
        if (!value.startsWith("https://") && !value.startsWith("http://")) {
            value = "http://" + value;
        }
        return value.replaceAll("/+$", "");
    }

    static boolean isReplacedDefault(String url) {
        String normalized = normalize(url);
        return normalized.equals(LEGACY_LAN_SERVER_URL)
                || normalized.equals(LEGACY_TYPO_HTTPS_URL)
                || normalized.equals(LEGACY_TYPO_HTTP_URL);
    }

    static String resolve(String saved, String buildDefault) {
        String fallback = normalize(buildDefault);
        if (fallback.isEmpty()) fallback = PRODUCTION_SERVER_URL;
        String normalizedSaved = normalize(saved);
        if (normalizedSaved.isEmpty() || isReplacedDefault(normalizedSaved)) {
            return fallback;
        }
        return normalizedSaved;
    }
}
