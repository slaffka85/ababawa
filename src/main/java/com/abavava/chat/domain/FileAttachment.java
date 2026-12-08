package com.abavava.chat.domain;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.UUID;

/** Описание вложения. Сами байты отдаёт GET /api/v1/blobs/{id}. */
public record FileAttachment(
        @JsonProperty("id") UUID id,
        @JsonProperty("name") String name,
        @JsonProperty("content_type") String contentType,
        @JsonProperty("size_bytes") long sizeBytes
) {
}
