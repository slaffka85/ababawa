package com.abavava.chat.storage;

import com.abavava.chat.domain.FileAttachment;
import com.abavava.chat.domain.Message;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Описания файлов. Байты читает DiskBlobStore. */
@Repository
public class BlobRepository {

    public record BlobRow(
            UUID id,
            UUID ownerId,
            UUID conversationId,
            UUID messageId,
            String purpose,
            String originalName,
            String contentType,
            long sizeBytes
    ) {
        FileAttachment attachment() {
            return new FileAttachment(id, originalName, contentType, sizeBytes);
        }
    }

    private final JdbcClient jdbc;

    public BlobRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(BlobRow row) {
        jdbc.sql("""
                        INSERT INTO blobs (id, owner_id, conversation_id, message_id, purpose, original_name, content_type, size_bytes)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""")
                .param(row.id())
                .param(row.ownerId())
                .param(row.conversationId())
                .param(row.messageId())
                .param(row.purpose())
                .param(row.originalName())
                .param(row.contentType())
                .param(row.sizeBytes())
                .update();
    }

    public Optional<BlobRow> byId(UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM blobs WHERE id = ?")
                .param(id)
                .query(BlobRepository::map)
                .optional();
    }

    public List<BlobRow> avatars(UUID ownerId) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM blobs WHERE owner_id = ? AND purpose = 'avatar'")
                .param(ownerId)
                .query(BlobRepository::map)
                .list();
    }

    public void delete(UUID id) {
        jdbc.sql("DELETE FROM blobs WHERE id = ?").param(id).update();
    }

    public List<UUID> deleteAvatars(UUID ownerId) {
        return jdbc.sql("DELETE FROM blobs WHERE owner_id = ? AND purpose = 'avatar' RETURNING id")
                .param(ownerId)
                .query((rs, row) -> rs.getObject("id", UUID.class))
                .list();
    }

    public Optional<FileAttachment> fileForMessage(UUID messageId) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM blobs WHERE message_id = ?")
                .param(messageId)
                .query(BlobRepository::map)
                .optional()
                .map(BlobRow::attachment);
    }

    /** Подставляет file только тем сообщениям, у которых есть вложение. */
    public List<Message> attach(List<Message> messages) {
        if (messages.isEmpty()) {
            return messages;
        }
        Map<UUID, FileAttachment> files = filesByMessage(messages.stream().map(Message::id).toList());
        if (files.isEmpty()) {
            return messages;
        }
        List<Message> enriched = new ArrayList<>(messages.size());
        for (Message message : messages) {
            FileAttachment file = files.get(message.id());
            enriched.add(file == null ? message : message.withFile(file));
        }
        return enriched;
    }

    private Map<UUID, FileAttachment> filesByMessage(Collection<UUID> messageIds) {
        if (messageIds.isEmpty()) {
            return Map.of();
        }
        String marks = String.join(",", java.util.Collections.nCopies(messageIds.size(), "?"));
        JdbcClient.StatementSpec spec = jdbc.sql(
                "SELECT " + COLUMNS + " FROM blobs WHERE message_id IN (" + marks + ")");
        for (UUID id : messageIds) {
            spec = spec.param(id);
        }
        Map<UUID, FileAttachment> out = new LinkedHashMap<>();
        for (BlobRow row : spec.query(BlobRepository::map).list()) {
            if (row.messageId() != null) {
                out.put(row.messageId(), row.attachment());
            }
        }
        return out;
    }

    private static final String COLUMNS =
            "id, owner_id, conversation_id, message_id, purpose, original_name, content_type, size_bytes";

    private static BlobRow map(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new BlobRow(
                rs.getObject("id", UUID.class),
                rs.getObject("owner_id", UUID.class),
                rs.getObject("conversation_id", UUID.class),
                rs.getObject("message_id", UUID.class),
                rs.getString("purpose"),
                rs.getString("original_name"),
                rs.getString("content_type"),
                rs.getLong("size_bytes"));
    }
}
