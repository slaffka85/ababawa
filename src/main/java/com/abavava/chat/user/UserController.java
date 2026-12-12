package com.abavava.chat.user;

import com.abavava.chat.domain.AbvException;
import com.abavava.chat.domain.User;
import com.abavava.chat.http.CurrentUser;
import com.abavava.chat.http.JsonBody;
import com.abavava.chat.storage.StoredFileService;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** Профиль и поиск пользователей (user/handler.go в Go). */
@RestController
@RequestMapping("/api/v1")
public class UserController {

    private static final int MAX_AVATAR_URL_LENGTH = 512;
    private static final int MAX_NICKNAME = 64;
    private static final int MAX_BIO = 160;
    private static final int MIN_PHONE_DIGITS = 7;
    private static final int MAX_PHONE_DIGITS = 15;
    private static final LocalDate MIN_BIRTH_DATE = LocalDate.of(1900, 1, 1);

    private final UserRepository users;
    private final StoredFileService files;
    private final ObjectMapper mapper;

    public UserController(UserRepository users, StoredFileService files, ObjectMapper mapper) {
        this.users = users;
        this.files = files;
        this.mapper = mapper;
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(HttpServletRequest request) {
        UUID userId = CurrentUser.userId(request);
        return ResponseEntity.ok(Map.of("user", users.byId(userId)));
    }

    /**
     * {@code display_name} — совместимость с клиентами, закешированными до
     * переименования поля в {@code nickname}; в ответе всегда только nickname.
     */
    public record UpdateMeRequest(
            @JsonProperty("nickname") String nickname,
            @JsonProperty("display_name") String legacyNickname,
            @JsonProperty("avatar_url") String avatarUrl,
            @JsonProperty("bio") String bio,
            @JsonProperty("phone") String phone,
            @JsonProperty("birth_date") String birthDate,
            @JsonProperty("lang") String lang) {
    }

    @PatchMapping("/me")
    public ResponseEntity<Map<String, Object>> updateMe(HttpServletRequest request) {
        UUID userId = CurrentUser.userId(request);
        UpdateMeRequest body = JsonBody.required(request, UpdateMeRequest.class, mapper);
        String requestedNickname = body.nickname() != null ? body.nickname() : body.legacyNickname();
        if (requestedNickname == null && body.avatarUrl() == null && body.bio() == null
                && body.phone() == null && body.birthDate() == null && body.lang() == null) {
            throw AbvException.invalid("nothing to update: provide nickname, avatar_url, bio, phone, birth_date or lang");
        }
        String nickname = null;
        if (requestedNickname != null) {
            nickname = requestedNickname.strip().replaceAll("\\s+", " ");
            if (nickname.isEmpty()) {
                throw AbvException.invalidField("nickname", "nickname must not be blank");
            }
            if (nickname.codePointCount(0, nickname.length()) > MAX_NICKNAME) {
                throw AbvException.invalidField("nickname",
                        "nickname must be at most " + MAX_NICKNAME + " characters");
            }
        }
        boolean avatarProvided = body.avatarUrl() != null;
        String avatarUrl = null;
        if (avatarProvided) {
            avatarUrl = body.avatarUrl().strip();
            if (avatarUrl.length() > MAX_AVATAR_URL_LENGTH) {
                throw AbvException.invalidField("avatar_url", "avatar_url is too long");
            }
            if (!avatarUrl.isEmpty() && !avatarUrl.startsWith("http://") && !avatarUrl.startsWith("https://")) {
                throw AbvException.invalidField("avatar_url", "avatar_url must be an http(s) URL");
            }
            if (avatarUrl.isEmpty()) {
                avatarUrl = null;
            }
        }
        boolean bioProvided = body.bio() != null;
        String bio = bioProvided ? normalizeBio(body.bio()) : null;
        boolean phoneProvided = body.phone() != null;
        String phone = phoneProvided ? normalizePhone(body.phone()) : null;
        boolean birthProvided = body.birthDate() != null;
        String birthDate = birthProvided ? normalizeBirthDate(body.birthDate()) : null;
        boolean langProvided = body.lang() != null;
        String lang = langProvided ? normalizeLang(body.lang()) : null;
        User updated = users.updateProfile(userId, nickname, avatarProvided, avatarUrl, bioProvided, bio,
                phoneProvided, phone, birthProvided, birthDate, langProvided, lang);
        if (avatarProvided) {
            files.releaseReplacedAvatar(userId, avatarUrl);
        }
        return ResponseEntity.ok(Map.of("user", updated));
    }

    /** Фото профиля: jpeg, png, webp или gif, не больше 10 МБ. */
    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadAvatar(HttpServletRequest request,
                                                           @RequestParam("file") MultipartFile file) {
        UUID userId = CurrentUser.userId(request);
        User updated = files.setAvatar(userId, file.getOriginalFilename(), bytes(file));
        return ResponseEntity.ok(Map.of("user", updated));
    }

    /** Пустая строка очищает bio. Переводы строк сохраняются, прочий мусор схлопывается. */
    private static String normalizeBio(String raw) {
        String bio = raw.replace("\r\n", "\n").replace('\r', '\n').strip();
        bio = bio.replaceAll("[ \\t\\x0B\\f]+", " ");
        bio = bio.replaceAll(" *\\n *", "\n");
        bio = bio.replaceAll("\\n{3,}", "\n\n");
        if (bio.isEmpty()) {
            return null;
        }
        if (bio.codePointCount(0, bio.length()) > MAX_BIO) {
            throw AbvException.invalidField("bio", "bio must be at most " + MAX_BIO + " characters");
        }
        int index = 0;
        while (index < bio.length()) {
            int codePoint = bio.codePointAt(index);
            if ((codePoint < 0x20 && codePoint != '\n') || codePoint == 0x7F) {
                throw AbvException.invalidField("bio", "bio contains an unsupported character");
            }
            index += Character.charCount(codePoint);
        }
        return bio;
    }

    /** Пустая строка очищает телефон. В базе остаются плюс и цифры, без пробелов. */
    private static String normalizePhone(String raw) {
        String compact = raw.strip().replaceAll("[\\s().-]", "");
        if (compact.isEmpty()) {
            return null;
        }
        boolean plus = compact.startsWith("+");
        String digits = plus ? compact.substring(1) : compact;
        if (digits.length() < MIN_PHONE_DIGITS || digits.length() > MAX_PHONE_DIGITS || !digits.chars().allMatch(Character::isDigit)) {
            throw AbvException.invalidField("phone",
                    "phone must contain " + MIN_PHONE_DIGITS + " to " + MAX_PHONE_DIGITS + " digits");
        }
        return plus ? "+" + digits : digits;
    }

    /** Пустая строка очищает дату. Будущее и даты раньше 1900-01-01 не принимаются. */
    private static String normalizeBirthDate(String raw) {
        String value = raw.strip();
        if (value.isEmpty()) {
            return null;
        }
        LocalDate date;
        try {
            date = LocalDate.parse(value);
        } catch (DateTimeException e) {
            throw AbvException.invalidField("birth_date", "birth_date must be YYYY-MM-DD");
        }
        if (date.isBefore(MIN_BIRTH_DATE) || date.isAfter(LocalDate.now(ZoneOffset.UTC))) {
            throw AbvException.invalidField("birth_date", "birth_date is out of range");
        }
        return date.toString();
    }

    /** Пустую строку и неизвестный код не принимаем: язык либо ru, либо en. */
    private static String normalizeLang(String raw) {
        String value = raw.strip().toLowerCase(Locale.ROOT);
        if (!value.equals("ru") && !value.equals("en")) {
            throw AbvException.invalidField("lang", "lang must be ru or en");
        }
        return value;
    }

    private static byte[] bytes(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw AbvException.invalidField("file", "file is empty");
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw AbvException.internal(e);
        }
    }

    @GetMapping("/users")
    public ResponseEntity<Map<String, Object>> search(HttpServletRequest request) {
        UUID userId = CurrentUser.userId(request);
        String query = request.getParameter("q");
        String q = query == null ? "" : query.trim();
        if (q.codePointCount(0, q.length()) > 64) {
            throw AbvException.invalidField("q", "query is too long");
        }
        int limit = parseLimit(request.getParameter("limit"), 20, 50);
        List<User> found = users.search(q, userId, limit);
        return ResponseEntity.ok(Map.of("items", found));
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<Map<String, Object>> getById(HttpServletRequest request, @PathVariable("id") String rawId) {
        CurrentUser.userId(request);
        UUID id = parseUuid(rawId);
        return ResponseEntity.ok(Map.of("user", users.byId(id)));
    }

    private static UUID parseUuid(String raw) {
        try {
            return UUID.fromString(raw);
        } catch (RuntimeException e) {
            throw AbvException.invalidField("id", "id must be a valid uuid");
        }
    }

    private static int parseLimit(String raw, int def, int max) {
        if (raw == null || raw.isEmpty()) {
            return def;
        }
        long value = 0;
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch < '0' || ch > '9') {
                return def;
            }
            value = value * 10 + (ch - '0');
            if (value > max) {
                return max;
            }
        }
        return value <= 0 ? def : (int) value;
    }
}
