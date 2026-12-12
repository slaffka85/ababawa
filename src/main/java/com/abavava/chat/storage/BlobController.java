package com.abavava.chat.storage;

import com.abavava.chat.domain.AbvException;
import com.abavava.chat.http.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Скачивание аватара или вложения. Аватар виден любому вошедшему, файл — только участникам диалога. */
@RestController
public class BlobController {

    private final StoredFileService files;

    public BlobController(StoredFileService files) {
        this.files = files;
    }

    @GetMapping("/api/v1/blobs/{id}")
    public void download(HttpServletRequest request, HttpServletResponse response, @PathVariable("id") String rawId)
            throws IOException {
        UUID actor = CurrentUser.userId(request);
        UUID id = parseId(rawId);
        StoredFileService.Opened opened = files.open(actor, id);
        BlobRepository.BlobRow row = opened.row();
        response.setContentType(row.contentType());
        response.setContentLengthLong(row.sizeBytes());
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Cache-Control", "private, max-age=3600");
        response.setHeader("Content-Disposition", disposition(opened.inline(), row.originalName()));
        try (InputStream in = opened.body(); OutputStream out = response.getOutputStream()) {
            in.transferTo(out);
        }
    }

    private static String disposition(boolean inline, String name) {
        String encoded = URLEncoder.encode(name, StandardCharsets.UTF_8).replace("+", "%20");
        String mode = inline ? "inline" : "attachment";
        return mode + "; filename=\"" + ascii(name) + "\"; filename*=UTF-8''" + encoded;
    }

    private static String ascii(String name) {
        StringBuilder out = new StringBuilder(name.length());
        for (int i = 0; i < name.length(); i++) {
            char ch = name.charAt(i);
            if (ch < 0x20 || ch == '"' || ch == '\\' || ch > 0x7e) {
                out.append('_');
            } else {
                out.append(ch);
            }
        }
        return out.isEmpty() ? "file" : out.toString();
    }

    private static UUID parseId(String raw) {
        try {
            return UUID.fromString(raw);
        } catch (RuntimeException e) {
            throw AbvException.invalidField("id", "id must be a valid uuid");
        }
    }
}
