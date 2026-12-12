package com.abavava.chat.user;

import com.abavava.chat.contract.UserLookup;
import com.abavava.chat.domain.AbvException;
import com.abavava.chat.domain.User;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Доступ к таблице users. SQL повторяет user/repo.go, маппинг строк —
 * явный (PDO: Domain-Driven Design с ручным RowMapper для 1:1-паритета).
 */
@Repository
@RequiredArgsConstructor
public class UserRepository implements UserLookup {

    private final JdbcClient jdbc;

    static final String USER_COLUMNS =
            "id, email, nickname, avatar_url, bio, phone, birth_date, lang, created_at, last_seen_at";

    private static final RowMapper<User> MAPPER = (rs, rowNum) -> mapUser(rs);

    static User mapUser(ResultSet rs) throws SQLException {
        return new User(
                rs.getObject("id", UUID.class),
                rs.getString("email"),
                rs.getString("nickname"),
                rs.getString("avatar_url"),
                rs.getString("bio"),
                rs.getString("phone"),
                birthDate(rs),
                rs.getString("lang"),
                instant(rs, "created_at"),
                instant(rs, "last_seen_at"));
    }

    static String birthDate(ResultSet rs) throws SQLException {
        Date value = rs.getDate("birth_date");
        return value == null ? null : value.toLocalDate().toString();
    }

    static Instant instant(ResultSet rs, String column) throws SQLException {
        OffsetDateTime value = rs.getObject(column, OffsetDateTime.class);
        return value == null ? null : value.toInstant();
    }

    /** Создаёт пользователя; повторный email → 409 conflict. */
    public User createAccount(String email, String nickname, String passwordHash) {
        try {
            return jdbc.sql("INSERT INTO users (email, nickname, password_hash) VALUES (?, ?, ?) RETURNING "
                            + USER_COLUMNS)
                    .param(email)
                    .param(nickname)
                    .param(passwordHash)
                    .query(MAPPER)
                    .single();
        } catch (org.springframework.dao.DuplicateKeyException e) {
            throw AbvException.conflict("email is already registered");
        }
    }

    /** Профиль, хеш пароля и признак подтверждения email; null, если пользователя нет. */
    public record Account(User user, String passwordHash, boolean emailVerified) {
    }

    public Account accountByEmail(String login) {
        record Row(User user, String hash, boolean verified) {
        }
        Optional<Row> row = jdbc.sql("SELECT " + USER_COLUMNS + ", password_hash, email_verified_at\n"
                        + "FROM users WHERE lower(email) = lower(?)")
                .param(login)
                .query((rs, i) -> new Row(mapUser(rs), rs.getString("password_hash"),
                        rs.getObject("email_verified_at") != null))
                .optional();
        return row.map(r -> new Account(r.user(), r.hash(), r.verified())).orElse(null);
    }

    /** Отмечает адрес подтверждённым (идемпотентно) и возвращает профиль. */
    public User markEmailVerified(UUID id) {
        Optional<User> updated = jdbc.sql("UPDATE users\n"
                        + "   SET email_verified_at = COALESCE(email_verified_at, now())\n"
                        + " WHERE id = ?\n"
                        + " RETURNING " + USER_COLUMNS)
                .param(id)
                .query(MAPPER)
                .optional();
        return updated.orElseThrow(() -> AbvException.notFound("user not found"));
    }

    /** Поиск по подстроке имени/email, исключая себя. */
    public List<User> search(String query, UUID excludeId, int limit) {
        int capped = limit <= 0 || limit > 50 ? 20 : limit;
        String q = query == null ? "" : query.trim();
        return jdbc.sql("SELECT " + USER_COLUMNS + "\n"
                        + "FROM users\n"
                        + "WHERE id <> ?\n"
                        + "  AND (? = '' OR nickname ILIKE '%' || ? || '%' OR email ILIKE '%' || ? || '%')\n"
                        + "ORDER BY lower(nickname), id\n"
                        + "LIMIT ?")
                .param(excludeId)
                .param(q)
                .param(q)
                .param(q)
                .param(capped)
                .query(MAPPER)
                .list();
    }

    /**
     * Обновление профиля. {@code nickname == null} не меняет имя.
     * Флаг {@code *Provided} отличает «поле не прислали» от очистки в null.
     */
    public User updateProfile(UUID id, String nickname, boolean avatarProvided, String avatarUrl,
                              boolean bioProvided, String bio,
                              boolean phoneProvided, String phone,
                              boolean birthProvided, String birthDate,
                              boolean langProvided, String lang) {
        Optional<User> updated = jdbc.sql("UPDATE users\n"
                        + "   SET nickname = COALESCE(?, nickname),\n"
                        + "       avatar_url = CASE WHEN ? THEN ? ELSE avatar_url END,\n"
                        + "       bio = CASE WHEN ? THEN ? ELSE bio END,\n"
                        + "       phone = CASE WHEN ? THEN ? ELSE phone END,\n"
                        + "       birth_date = CASE WHEN ? THEN CAST(? AS date) ELSE birth_date END,\n"
                        + "       lang = CASE WHEN ? THEN ? ELSE lang END\n"
                        + " WHERE id = ?\n"
                        + " RETURNING " + USER_COLUMNS)
                .param(nickname)
                .param(avatarProvided)
                .param(avatarUrl)
                .param(bioProvided)
                .param(bio)
                .param(phoneProvided)
                .param(phone)
                .param(birthProvided)
                .param(birthDate)
                .param(langProvided)
                .param(lang)
                .param(id)
                .query(MAPPER)
                .optional();
        return updated.orElseThrow(() -> AbvException.notFound("user not found"));
    }

    /** Новый хеш пароля (сброс пароля); несуществующий id — 404. */
    public void updatePassword(UUID id, String passwordHash) {
        int updated = jdbc.sql("UPDATE users SET password_hash = ? WHERE id = ?")
                .param(passwordHash)
                .param(id)
                .update();
        if (updated == 0) {
            throw AbvException.notFound("user not found");
        }
    }

    @Override
    public User byId(UUID id) {
        User found = findById(id);
        if (found == null) {
            throw AbvException.notFound("user not found");
        }
        return found;
    }

    @Override
    public User findById(UUID id) {
        return jdbc.sql("SELECT " + USER_COLUMNS + " FROM users WHERE id = ?")
                .param(id)
                .query(MAPPER)
                .optional()
                .orElse(null);
    }

    @Override
    public void touchLastSeen(UUID id) {
        jdbc.sql("UPDATE users SET last_seen_at = now() WHERE id = ?").param(id).update();
    }
}
