package com.abavava.chat.storage;

import com.abavava.chat.domain.AbvException;
import com.abavava.chat.domain.FileAttachment;
import com.abavava.chat.domain.Message;
import com.abavava.chat.domain.MessageKind;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.ObjectMapper;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Имя, тип, лимит 10 МБ и запись на диск. База здесь не нужна. */
class FileStorageTest {

    private final FileRules rules = new FileRules();

    @Test
    void keepsBasenameAndDropsPath() {
        assertThat(rules.fileName("C:\\users\\a\\..\\фото.png")).isEqualTo("фото.png");
        assertThat(rules.fileName("../secret")).isEqualTo("secret");
        assertThat(rules.fileName("  ")).isEqualTo("file");
        assertThat(rules.fileName("a\"b\u0000c")).isEqualTo("abc");
    }

    @Test
    void rejectsEmptyAndOversizedFiles() {
        assertThatThrownBy(() -> rules.checkSize(0, FileRules.ABSOLUTE_MAX_BYTES))
                .isInstanceOf(AbvException.class);
        assertThatThrownBy(() -> rules.checkSize((int) FileRules.ABSOLUTE_MAX_BYTES + 1, FileRules.ABSOLUTE_MAX_BYTES))
                .isInstanceOf(AbvException.class);
        rules.checkSize((int) FileRules.ABSOLUTE_MAX_BYTES, FileRules.ABSOLUTE_MAX_BYTES);
    }

    @Test
    void recognizesImagesByBytesAndRejectsHtmlClaimingToBeJpeg() {
        byte[] png = new byte[] {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0};
        assertThat(rules.requireImage(png)).isEqualTo("image/png");
        assertThat(rules.storedType("text/html", "<html>".getBytes())).isEqualTo("application/octet-stream");
        assertThat(rules.storedType("image/jpeg", "not-a-jpeg".getBytes())).isEqualTo("application/octet-stream");
        assertThat(rules.storedType("application/pdf", "%PDF".getBytes())).isEqualTo("application/pdf");
        assertThat(rules.inline("image/png")).isTrue();
        assertThat(rules.inline("application/pdf")).isFalse();
        assertThatThrownBy(() -> rules.requireImage("GIF89".getBytes())).isInstanceOf(AbvException.class);
    }

    @Test
    void writesOnlyInsideTheStorageRoot(@TempDir Path dir) throws Exception {
        DiskBlobStore store = new DiskBlobStore(dir);
        UUID id = UUID.randomUUID();
        store.write(id, new byte[] {1, 2, 3});
        assertThat(Files.readAllBytes(dir.resolve(id.toString()))).containsExactly(1, 2, 3);
        try (var in = store.open(id)) {
            assertThat(in.readAllBytes()).containsExactly(1, 2, 3);
        }
        store.delete(id);
        assertThat(Files.exists(dir.resolve(id.toString()))).isFalse();
        assertThatThrownBy(() -> store.open(id)).isInstanceOf(AbvException.class);
    }

    @Test
    void textMessageJsonOmitsFile() throws Exception {
        Message message = new Message(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), MessageKind.TEXT,
                "привет", null, Instant.parse("2026-01-01T00:00:00Z"), null, null, null);
        String json = new ObjectMapper().writeValueAsString(message);
        assertThat(json).doesNotContain("\"file\"");

        Message withFile = message.withFile(new FileAttachment(UUID.randomUUID(), "a.txt", "text/plain", 4));
        assertThat(new ObjectMapper().writeValueAsString(withFile)).contains("\"file\"");
    }
}
