package com.abavava.chat.storage;

import com.abavava.chat.chat.ChatRepository;
import com.abavava.chat.chat.ChatService;
import com.abavava.chat.config.AbvProperties;
import com.abavava.chat.contract.ChatCommands;
import com.abavava.chat.domain.AbvException;
import com.abavava.chat.domain.FileAttachment;
import com.abavava.chat.domain.Message;
import com.abavava.chat.domain.MessageKind;
import com.abavava.chat.domain.User;
import com.abavava.chat.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.InputStream;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

/**
 * Аватар пользователя и вложение в диалог. Байты пишутся на диск до транзакции,
 * строка в blobs — вместе с сообщением или сменой профиля. Если база не приняла
 * запись, свежий файл удаляется.
 */
@Service
public class StoredFileService {

    private final DiskBlobStore disk;
    private final BlobRepository blobs;
    private final UserRepository users;
    private final ChatRepository chats;
    private final ChatService chat;
    private final TransactionTemplate tx;
    private final FileRules rules = new FileRules();
    private final long maxBytes;

    public StoredFileService(BlobRepository blobs, UserRepository users, ChatRepository chats, ChatService chat,
                             TransactionTemplate tx, AbvProperties props) {
        this.blobs = blobs;
        this.users = users;
        this.chats = chats;
        this.chat = chat;
        this.tx = tx;
        this.disk = new DiskBlobStore(Path.of(props.storage().dir()));
        this.maxBytes = props.storage().maxBytes();
    }

    public User setAvatar(UUID userId, String originalName, byte[] data) {
        rules.checkSize(data.length, maxBytes);
        String type = rules.requireImage(data);
        String name = rules.fileName(originalName);
        UUID blobId = UUID.randomUUID();
        disk.write(blobId, data);
        try {
            List<UUID> previous = tx.execute(status -> {
                List<UUID> old = blobs.deleteAvatars(userId);
                blobs.insert(new BlobRepository.BlobRow(
                        blobId, userId, null, null, "avatar", name, type, data.length));
                users.updateProfile(userId, null, true, FileRules.publicPath(blobId), false, null, false, null, false, null, false, null);
                return old;
            });
            if (previous != null) {
                for (UUID id : previous) {
                    disk.delete(id);
                }
            }
        } catch (RuntimeException e) {
            disk.delete(blobId);
            throw e;
        }
        return users.byId(userId);
    }

    /**
     * PATCH профиля подставил другой avatar_url. Хранимое фото удаляем, если
     * новый адрес на него не указывает.
     */
    public void releaseReplacedAvatar(UUID userId, String newUrl) {
        for (BlobRepository.BlobRow row : blobs.avatars(userId)) {
            if (newUrl != null && newUrl.endsWith("/blobs/" + row.id())) {
                continue;
            }
            blobs.delete(row.id());
            disk.delete(row.id());
        }
    }

    public ChatCommands.SendResult sendToConversation(UUID actor, UUID conversationId, String clientId,
                                                      String originalName, String declaredType, byte[] data) {
        chats.memberRole(conversationId, actor);
        rules.checkSize(data.length, maxBytes);
        String name = rules.fileName(originalName);
        String type = rules.storedType(declaredType, data);
        UUID blobId = UUID.randomUUID();
        disk.write(blobId, data);
        ChatRepository.Inserted inserted;
        try {
            inserted = tx.execute(status -> {
                ChatRepository.Inserted row = chats.insertMessage(
                        conversationId, actor, MessageKind.FILE, name, clientId);
                if (row.created()) {
                    blobs.insert(new BlobRepository.BlobRow(
                            blobId, actor, conversationId, row.message().id(),
                            "attachment", name, type, data.length));
                }
                return row;
            });
        } catch (RuntimeException e) {
            disk.delete(blobId);
            throw e;
        }
        if (inserted == null) {
            disk.delete(blobId);
            throw AbvException.internal(new IllegalStateException("file transaction returned null"));
        }
        chats.unhideAllMembers(conversationId);
        if (!inserted.created()) {
            disk.delete(blobId);
            Message existing = blobs.fileForMessage(inserted.message().id())
                    .map(inserted.message()::withFile)
                    .orElse(inserted.message());
            return new ChatCommands.SendResult(existing, false);
        }
        Message full = inserted.message().withFile(new FileAttachment(blobId, name, type, data.length));
        chat.broadcastIfNew(full, true);
        return new ChatCommands.SendResult(full, true);
    }

    public Opened open(UUID actor, UUID blobId) {
        BlobRepository.BlobRow row = blobs.byId(blobId)
                .orElseThrow(() -> AbvException.notFound("file not found"));
        if ("attachment".equals(row.purpose())) {
            chats.memberRole(row.conversationId(), actor);
            if (row.messageId() != null && chats.messageDeleted(row.messageId())) {
                throw AbvException.notFound("file not found");
            }
        } else if (!"avatar".equals(row.purpose())) {
            throw AbvException.notFound("file not found");
        }
        return new Opened(row, disk.open(blobId), rules.inline(row.contentType()));
    }

    public record Opened(BlobRepository.BlobRow row, InputStream body, boolean inline) {
    }
}
