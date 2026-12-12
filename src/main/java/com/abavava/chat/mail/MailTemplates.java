package com.abavava.chat.mail;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Шаблоны писем из classpath:mail/ (HTML + текстовая часть).
 *
 * <p>Подстановка — простые плейсхолдеры `{{name}}` вместо шаблонизатора: писем
 * два (код подтверждения email и код сброса пароля), зависимость ради них в
 * проект не тянем. Значения для HTML экранируются отдельно от текстовой части,
 * поэтому один и тот же адрес не превращается в «&amp;amp;» в plain-text.
 */
@Component
public class MailTemplates {

    private final Map<MailLocale, Pack> packs;

    public MailTemplates() {
        Map<MailLocale, Pack> loaded = new EnumMap<>(MailLocale.class);
        loaded.put(MailLocale.EN, loadPack("mail/"));
        loaded.put(MailLocale.RU, loadPack("mail/ru/"));
        this.packs = Map.copyOf(loaded);
    }

    private record Pack(String verificationHtml, String verificationText,
                        String resetHtml, String resetText) {
    }

    /** Готовое письмо с кодом: тема, текстовая часть и HTML. */
    public record RenderedMail(String subject, String text, String html) {
    }

    public RenderedMail verificationCode(String nickname, String code, int expiresMinutes,
                                         String supportEmail, String recipientEmail) {
        return verificationCode(nickname, code, expiresMinutes, supportEmail, recipientEmail, MailLocale.EN);
    }

    public RenderedMail verificationCode(String nickname, String code, int expiresMinutes,
                                         String supportEmail, String recipientEmail, MailLocale locale) {
        MailLocale language = locale == null ? MailLocale.EN : locale;
        Pack pack = packs.get(language);
        // Тема по образцу писем GitHub: бренд в скобках и название действия.
        // Кода в теме нет — он виден и на локскрине; код живёт в теле письма.
        String subject = language == MailLocale.RU
                ? "[Ababawa] код подтверждения почты"
                : "[Ababawa] email verification code";
        return render(pack.verificationHtml(), pack.verificationText(), subject,
                values(language, nickname, code, expiresMinutes, supportEmail, recipientEmail));
    }

    public RenderedMail passwordReset(String nickname, String code, int expiresMinutes,
                                      String supportEmail, String recipientEmail) {
        return passwordReset(nickname, code, expiresMinutes, supportEmail, recipientEmail, MailLocale.EN);
    }

    public RenderedMail passwordReset(String nickname, String code, int expiresMinutes,
                                      String supportEmail, String recipientEmail, MailLocale locale) {
        MailLocale language = locale == null ? MailLocale.EN : locale;
        Pack pack = packs.get(language);
        String subject = language == MailLocale.RU
                ? "[Ababawa] код для сброса пароля"
                : "[Ababawa] password reset code";
        return render(pack.resetHtml(), pack.resetText(), subject,
                values(language, nickname, code, expiresMinutes, supportEmail, recipientEmail));
    }

    private static Map<String, String> values(MailLocale locale, String nickname, String code, int expiresMinutes,
                                              String supportEmail, String recipientEmail) {
        Map<String, String> values = new LinkedHashMap<>();
        values.put("hello", hello(locale, nickname));
        values.put("code", code);
        values.put("expires", expires(locale, expiresMinutes));
        values.put("support_email", supportEmail);
        values.put("recipient_email", recipientEmail);
        return values;
    }

    /** Пустой ник — нейтральное приветствие, без чужого имени. */
    private static String hello(MailLocale locale, String nickname) {
        String name = nickname == null ? "" : nickname.strip();
        if (locale == MailLocale.RU) {
            return name.isEmpty() ? "Здравствуйте." : "Здравствуйте, " + name + ".";
        }
        return name.isEmpty() ? "Hey, there," : "Hey, " + name + ",";
    }

    private static String expires(MailLocale locale, int minutes) {
        int n = Math.max(0, minutes);
        if (locale != MailLocale.RU) {
            return n + (n == 1 ? " minute" : " minutes");
        }
        int mod100 = n % 100;
        int mod10 = n % 10;
        String unit;
        if (mod100 >= 11 && mod100 <= 14) {
            unit = "минут";
        } else if (mod10 == 1) {
            unit = "минуту";
        } else if (mod10 >= 2 && mod10 <= 4) {
            unit = "минуты";
        } else {
            unit = "минут";
        }
        return n + " " + unit;
    }

    private static RenderedMail render(String htmlTemplate, String textTemplate, String subject,
                                       Map<String, String> values) {
        String text = render(textTemplate, values);
        String html = render(htmlTemplate, escape(values));
        return new RenderedMail(subject, text, html);
    }

    private static String render(String template, Map<String, String> values) {
        String rendered = template;
        for (Map.Entry<String, String> entry : values.entrySet()) {
            rendered = rendered.replace("{{" + entry.getKey() + "}}", entry.getValue());
        }
        if (rendered.contains("{{")) {
            throw new IllegalStateException("mail template has unresolved placeholders");
        }
        return rendered;
    }

    private static Map<String, String> escape(Map<String, String> values) {
        Map<String, String> escaped = new LinkedHashMap<>();
        values.forEach((key, value) -> escaped.put(key, escapeHtml(value)));
        return escaped;
    }

    private static String escapeHtml(String value) {
        StringBuilder out = new StringBuilder(value.length() + 16);
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            switch (ch) {
                case '&' -> out.append("&amp;");
                case '<' -> out.append("&lt;");
                case '>' -> out.append("&gt;");
                case '"' -> out.append("&quot;");
                case '\'' -> out.append("&#39;");
                default -> out.append(ch);
            }
        }
        return out.toString();
    }

    private static Pack loadPack(String directory) {
        return new Pack(
                load(directory + "verification-code.html"),
                load(directory + "verification-code.txt"),
                load(directory + "password-reset.html"),
                load(directory + "password-reset.txt"));
    }

    private static String load(String path) {
        try {
            ClassPathResource resource = new ClassPathResource(path);
            return normalizeNewlines(resource.getContentAsString(StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException("cannot load mail template " + path, e);
        }
    }

    /**
     * В репозитории шаблоны лежат с LF, но Windows-checkout (core.autocrlf=true)
     * отдаёт CRLF. Письмо должно быть одинаковым на любой ОС, поэтому переводы
     * строк канонизируем к LF — на этом контракте построены тесты и парсеры.
     */
    private static String normalizeNewlines(String content) {
        return content.replace("\r\n", "\n").replace('\r', '\n');
    }
}
