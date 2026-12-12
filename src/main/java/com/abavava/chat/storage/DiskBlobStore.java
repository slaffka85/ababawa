package com.abavava.chat.storage;

import com.abavava.chat.domain.AbvException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

/** Каталог файлов. Имя на диске — только id, исходное имя пользователя туда не попадает. */
public final class DiskBlobStore {

    private static final Logger log = LoggerFactory.getLogger(DiskBlobStore.class);

    private final Path root;

    public DiskBlobStore(Path root) {
        this.root = root.toAbsolutePath().normalize();
    }

    public void write(UUID id, byte[] data) {
        Path target = resolve(id);
        Path temp = target.resolveSibling(id + ".part");
        try {
            Files.createDirectories(target.getParent());
            Files.write(temp, data);
            try {
                Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            try {
                Files.deleteIfExists(temp);
            } catch (IOException ignored) {
                log.warn("could not remove incomplete blob {}", id);
            }
            throw AbvException.internal(e);
        }
    }

    public InputStream open(UUID id) {
        Path target = resolve(id);
        if (!Files.isRegularFile(target)) {
            throw AbvException.notFound("file not found");
        }
        try {
            return Files.newInputStream(target);
        } catch (IOException e) {
            throw AbvException.internal(e);
        }
    }

    public void delete(UUID id) {
        try {
            Files.deleteIfExists(resolve(id));
        } catch (IOException e) {
            log.warn("could not delete blob {}", id, e);
        }
    }

    private Path resolve(UUID id) {
        Path target = root.resolve(id.toString()).normalize();
        if (!target.startsWith(root)) {
            throw AbvException.invalid("invalid file id");
        }
        return target;
    }
}
