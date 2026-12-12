package com.abavava.chat.mail;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Шаблоны писем: код на месте, плейсхолдеров не осталось, HTML экранирован. */
class MailTemplatesTest {

    private final MailTemplates templates = new MailTemplates();

    @Test
    void rendersVerificationMailForHumansAndParsers() {
        MailTemplates.RenderedMail mail = verification("Аня", "483920", "user@example.com");

        assertThat(mail.subject()).isEqualTo("[Ababawa] email verification code");
        assertThat(mail.text())
                .startsWith("Hey, Аня,")
                .contains("Here is your Ababawa email verification code:")
                .contains("\n483920\n")
                .contains("valid for 15 minutes");
        assertThat(mail.html()).contains("Hey, Аня,");
        assertThat(mail.html()).contains("Please verify your email address");
        // Видимый код — единый текстовый токен, не разбитый по ячейкам.
        assertThat(mail.html()).contains(">483920</span>");
        // Второе вхождение — служебная строка автозаполнения в футере, не ссылка.
        assertThat(countOccurrences(mail.html(), "483920")).isEqualTo(2);
        assertThat(mail.html()).contains("#483920");
        assertThat(mail.html()).doesNotContain("{{").doesNotContain("}}");
        assertThat(mail.text()).doesNotContain("{{").doesNotContain("}}");
    }

    @Test
    void rendersPasswordResetMail() {
        MailTemplates.RenderedMail mail = passwordReset("Аня", "654321", "user@example.com");

        assertThat(mail.subject()).isEqualTo("[Ababawa] password reset code");
        assertThat(mail.text())
                .startsWith("Hey, Аня,")
                .contains("request to reset the password")
                .contains("\n654321\n")
                .contains("valid for 15 minutes");
        assertThat(mail.html()).contains("Reset your password");
        assertThat(mail.html()).contains(">654321</span>");
        assertThat(mail.html()).doesNotContain("{{").doesNotContain("}}");
        assertThat(mail.text()).doesNotContain("{{").doesNotContain("}}");
    }

    @Test
    void lettersHaveNoLinksAtAll() {
        MailTemplates.RenderedMail verification = verification("Аня", "483920", "user@example.com");
        MailTemplates.RenderedMail reset = passwordReset("Аня", "654321", "user@example.com");

        // Клик по письму не должен никуда вести: ни кнопок, ни якорей, ни URL.
        for (MailTemplates.RenderedMail mail : new MailTemplates.RenderedMail[]{verification, reset}) {
            assertThat(mail.html()).doesNotContain("<a ").doesNotContain("href");
            assertThat(mail.text()).doesNotContain("http://").doesNotContain("https://");
        }
    }

    @Test
    void escapesHtmlButKeepsPlainTextReadable() {
        MailTemplates.RenderedMail mail = verification("A<b&c", "123456", "a<b&c@example.com");

        // Никнейм подставляется в приветствие и в HTML тоже экранируется.
        assertThat(mail.html()).contains("Hey, A&lt;b&amp;c,");
        assertThat(mail.text()).startsWith("Hey, A<b&c,");
        assertThat(mail.html()).contains("a&lt;b&amp;c@example.com");
        assertThat(mail.html()).doesNotContain("a<b&c@example.com");
        assertThat(mail.text()).contains("a<b&c@example.com");
    }

    @Test
    void greetsAnonymousRecipientAsThere() {
        // Ручная ручка /mail/test отправляет письмо без аккаунта.
        MailTemplates.RenderedMail mail = verification("  ", "123456", "user@example.com");

        assertThat(mail.text()).startsWith("Hey, there,");
        assertThat(mail.html()).contains("Hey, there,");
    }

    @Test
    void rendersSameTextOnWindowsAndUnixCheckouts() {
        // Windows-checkout с core.autocrlf=true отдаёт шаблоны с CRLF. Письмо
        // всё равно должно быть байт-в-байт одинаковым: LF, без «\r».
        MailTemplates.RenderedMail verification = verification("Аня", "483920", "user@example.com");
        MailTemplates.RenderedMail reset = passwordReset("Аня", "654321", "user@example.com");

        for (MailTemplates.RenderedMail mail : new MailTemplates.RenderedMail[]{verification, reset}) {
            assertThat(mail.text()).doesNotContain("\r");
            assertThat(mail.html()).doesNotContain("\r");
        }
    }

    @Test
    void rendersRussianVerificationMail() {
        MailTemplates.RenderedMail mail = templates.verificationCode(
                "Аня", "483920", 15, "support@ababawa.tssv85.com", "user@example.com", MailLocale.RU);

        assertThat(mail.subject()).isEqualTo("[Ababawa] код подтверждения почты");
        assertThat(mail.text())
                .startsWith("Здравствуйте, Аня.")
                .contains("Подтвердите адрес почты.")
                .contains("\n483920\n")
                .contains("Код действует 15 минут");
        assertThat(mail.html()).contains("lang=\"ru\"");
        assertThat(mail.html()).contains("Здравствуйте, Аня.");
        assertThat(mail.html()).contains("Подтвердите адрес почты");
        assertThat(mail.html()).contains(">483920</span>");
        assertThat(countOccurrences(mail.html(), "483920")).isEqualTo(2);
        assertThat(mail.html()).doesNotContain("{{").doesNotContain("<a ").doesNotContain("href").doesNotContain("\r");
        assertThat(mail.text()).doesNotContain("{{").doesNotContain("http://").doesNotContain("https://").doesNotContain("\r");
    }

    @Test
    void rendersRussianPasswordResetMail() {
        MailTemplates.RenderedMail mail = templates.passwordReset(
                "Аня", "654321", 15, "support@ababawa.tssv85.com", "user@example.com", MailLocale.RU);

        assertThat(mail.subject()).isEqualTo("[Ababawa] код для сброса пароля");
        assertThat(mail.text())
                .startsWith("Здравствуйте, Аня.")
                .contains("Сбросьте пароль.")
                .contains("\n654321\n")
                .contains("Код действует 15 минут")
                .contains("пароль не изменится");
        assertThat(mail.html()).contains("lang=\"ru\"");
        assertThat(mail.html()).contains("Сбросьте пароль");
        assertThat(mail.html()).contains(">654321</span>");
        assertThat(mail.html()).doesNotContain("{{").doesNotContain("<a ").doesNotContain("href").doesNotContain("\r");
        assertThat(mail.text()).doesNotContain("{{").doesNotContain("http://").doesNotContain("https://").doesNotContain("\r");
    }

    @Test
    void russianGreetingAndMinuteForms() {
        MailTemplates.RenderedMail anonymous = templates.verificationCode(
                "  ", "123456", 15, "support@ababawa.tssv85.com", "user@example.com", MailLocale.RU);
        assertThat(anonymous.text()).startsWith("Здравствуйте.");
        assertThat(anonymous.html()).contains("Здравствуйте.");
        assertThat(anonymous.text()).doesNotContain("there");

        MailTemplates.RenderedMail escaped = templates.verificationCode(
                "A<b&c", "123456", 15, "support@ababawa.tssv85.com", "user@example.com", MailLocale.RU);
        assertThat(escaped.html()).contains("Здравствуйте, A&lt;b&amp;c.");
        assertThat(escaped.text()).startsWith("Здравствуйте, A<b&c.");

        assertThat(russianMinutes(1).text()).contains("1 минуту");
        assertThat(russianMinutes(2).text()).contains("2 минуты");
        assertThat(russianMinutes(5).text()).contains("5 минут");
        assertThat(russianMinutes(11).text()).contains("11 минут");
        assertThat(russianMinutes(15).text()).contains("15 минут");
        assertThat(russianMinutes(21).text()).contains("21 минуту");
    }

    @Test
    void mailLocalePrefersExplicitChoiceThenAcceptLanguage() {
        assertThat(MailLocale.resolve("ru", "en-US,en;q=0.9")).isEqualTo(MailLocale.RU);
        assertThat(MailLocale.resolve("ru_RU", null)).isEqualTo(MailLocale.RU);
        assertThat(MailLocale.resolve("en-GB", "ru-RU")).isEqualTo(MailLocale.EN);
        assertThat(MailLocale.resolve(null, "de-DE, ru-RU;q=0.8")).isEqualTo(MailLocale.RU);
        assertThat(MailLocale.resolve(null, "en-GB")).isEqualTo(MailLocale.EN);
        assertThat(MailLocale.resolve(null, "fr-FR")).isEqualTo(MailLocale.EN);
        assertThat(MailLocale.resolve(null, null)).isEqualTo(MailLocale.EN);
        assertThat(MailLocale.resolve("  ", "  ")).isEqualTo(MailLocale.EN);
        assertThat(MailLocale.resolve("de", "ru")).isEqualTo(MailLocale.RU);
    }

    private MailTemplates.RenderedMail russianMinutes(int minutes) {
        return templates.verificationCode(
                "Аня", "123456", minutes, "support@ababawa.tssv85.com", "user@example.com", MailLocale.RU);
    }

    private MailTemplates.RenderedMail verification(String nickname, String code, String recipient) {
        return templates.verificationCode(nickname, code, 15, "support@ababawa.tssv85.com", recipient);
    }

    private MailTemplates.RenderedMail passwordReset(String nickname, String code, String recipient) {
        return templates.passwordReset(nickname, code, 15, "support@ababawa.tssv85.com", recipient);
    }

    private static int countOccurrences(String haystack, String needle) {
        int count = 0;
        int from = 0;
        while (true) {
            int index = haystack.indexOf(needle, from);
            if (index < 0) {
                return count;
            }
            count++;
            from = index + needle.length();
        }
    }
}
