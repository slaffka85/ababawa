package com.abavava.chat.domain;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;
import java.util.UUID;

/** Сообщение. Поле file есть только у kind=file и в JSON без значения не пишется. */
public record Message(
        @JsonProperty("id") UUID id,
        @JsonProperty("conversation_id") UUID conversationId,
        @JsonProperty("sender_id") UUID senderId,
        @JsonProperty("kind") MessageKind kind,
        @JsonProperty("body") String body,
        @JsonProperty("client_id") String clientId,
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("edited_at") Instant editedAt,
        @JsonProperty("deleted_at") Instant deletedAt,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        @JsonProperty("file") FileAttachment file
) {
    public Message withFile(FileAttachment attachment) {
        return new Message(id, conversationId, senderId, kind, body, clientId, createdAt, editedAt, deletedAt, attachment);
    }
}
