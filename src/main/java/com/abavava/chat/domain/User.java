package com.abavava.chat.domain;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonValue;

import java.time.Instant;
import java.util.UUID;

/**
 * Профиль пользователя. Пустые необязательные поля приходят как null.
 * {@code bio} — до 160 символов, {@code phone} — 7–15 цифр, {@code birth_date} — {@code YYYY-MM-DD}.
 * {@code lang} — {@code ru} или {@code en}; пока язык в настройках не выбран, null.
 */
public record User(
        @JsonProperty("id") UUID id,
        @JsonProperty("email") String email,
        @JsonProperty("nickname") String nickname,
        @JsonProperty("avatar_url") String avatarUrl,
        @JsonProperty("bio") String bio,
        @JsonProperty("phone") String phone,
        @JsonProperty("birth_date") String birthDate,
        @JsonProperty("lang") String lang,
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("last_seen_at") Instant lastSeenAt
) {
}
