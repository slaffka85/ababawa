package com.abavava.chat.storage;

import com.abavava.chat.domain.AbvException;

import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/** Имя, тип и размер загружаемого файла. Картинки узнаём по байтам, не по заголовку. */
public final class FileRules {

    public static final long ABSOLUTE_MAX_BYTES = 10L * 1024 * 1024;

    private static final int NAME_LIMIT = 120;
    private static final Pattern TOKEN = Pattern.compile("[a-z0-9][a-z0-9.+-]{0,63}");
    private static final Set<String> IMAGES = Set.of("image/jpeg", "image/png", "image/gif", "image/webp");
    private static final Set<String> UNSAFE = Set.of(
            "text/html", "application/xhtml+xml", "image/svg+xml", "text/javascript", "application/javascript");

    public void checkSize(int length, long maxBytes) {
        if (length <= 0) {
            throw AbvException.invalidField("file", "file is empty");
        }
        if (length > maxBytes) {
            throw AbvException.invalidField("file", "file must be at most 10 MB");
        }
    }

    /** Последний сегмент пути, без управляющих символов. Пустое имя становится file. */
    public String fileName(String original) {
        String name = original == null ? "" : original;
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) {
            name = name.substring(slash + 1);
        }
        StringBuilder cleaned = new StringBuilder(name.length());
        for (int i = 0; i < name.length(); i++) {
            char ch = name.charAt(i);
            if (ch < 0x20 || ch == 0x7f || ch == '"' || ch == '\\') {
                continue;
            }
            cleaned.append(ch);
        }
        name = cleaned.toString().strip();
        if (name.isEmpty() || ".".equals(name) || "..".equals(name)) {
            return "file";
        }
        if (name.length() > NAME_LIMIT) {
            return name.substring(name.length() - NAME_LIMIT);
        }
        return name;
    }

    /** JPEG, PNG, GIF или WebP. Иначе 422. */
    public String requireImage(byte[] data) {
        String sniffed = sniffImage(data);
        if (sniffed == null) {
            throw AbvException.invalidField("file", "avatar must be a jpeg, png, webp or gif");
        }
        return sniffed;
    }

    /**
     * Тип, который можно сохранить и потом отдать с nosniff.
     * Заявленный image/* без сигнатуры и активные типы превращаются в octet-stream.
     */
    public String storedType(String declared, byte[] data) {
        String sniffed = sniffImage(data);
        if (sniffed != null) {
            return sniffed;
        }
        String safe = sanitize(declared);
        if (safe == null || IMAGES.contains(safe) || UNSAFE.contains(safe)) {
            return "application/octet-stream";
        }
        return safe;
    }

    public boolean inline(String contentType) {
        return IMAGES.contains(contentType);
    }

    public static String publicPath(UUID id) {
        return "/api/v1/blobs/" + id;
    }

    private static String sniffImage(byte[] data) {
        if (data.length >= 3 && (data[0] & 0xff) == 0xff && (data[1] & 0xff) == 0xd8 && (data[2] & 0xff) == 0xff) {
            return "image/jpeg";
        }
        if (data.length >= 8
                && data[0] == (byte) 0x89 && data[1] == 0x50 && data[2] == 0x4e && data[3] == 0x47
                && data[4] == 0x0d && data[5] == 0x0a && data[6] == 0x1a && data[7] == 0x0a) {
            return "image/png";
        }
        if (data.length >= 6 && data[0] == 'G' && data[1] == 'I' && data[2] == 'F' && data[3] == '8'
                && (data[4] == '7' || data[4] == '9') && data[5] == 'a') {
            return "image/gif";
        }
        if (data.length >= 12
                && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
                && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
            return "image/webp";
        }
        return null;
    }

    private static String sanitize(String declared) {
        if (declared == null) {
            return null;
        }
        String type = declared.toLowerCase(Locale.ROOT).trim();
        int semi = type.indexOf(';');
        if (semi >= 0) {
            type = type.substring(0, semi).trim();
        }
        int slash = type.indexOf('/');
        if (slash <= 0 || slash == type.length() - 1) {
            return null;
        }
        String left = type.substring(0, slash);
        String right = type.substring(slash + 1);
        if (!TOKEN.matcher(left).matches() || !TOKEN.matcher(right).matches()) {
            return null;
        }
        return type;
    }
}
