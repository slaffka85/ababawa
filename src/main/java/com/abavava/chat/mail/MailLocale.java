package com.abavava.chat.mail;

/**
 * Язык письма: явный выбор человека важнее, затем первый ru или en
 * из Accept-Language. Если ни того ни другого нет — английский.
 */
public enum MailLocale {
    EN,
    RU;

    public static MailLocale resolve(String explicit, String acceptLanguage) {
        MailLocale chosen = match(explicit);
        if (chosen != null) {
            return chosen;
        }
        if (acceptLanguage == null || acceptLanguage.isBlank()) {
            return EN;
        }
        for (String part : acceptLanguage.split(",")) {
            String tag = part.split(";", 2)[0].trim();
            if (tag.isEmpty()) {
                continue;
            }
            MailLocale fromHeader = match(tag);
            if (fromHeader != null) {
                return fromHeader;
            }
        }
        return EN;
    }

    private static MailLocale match(String tag) {
        if (tag == null) {
            return null;
        }
        String base = tag.trim().toLowerCase(java.util.Locale.ROOT);
        int cut = base.indexOf('-');
        if (cut < 0) {
            cut = base.indexOf('_');
        }
        if (cut >= 0) {
            base = base.substring(0, cut);
        }
        return switch (base) {
            case "ru" -> RU;
            case "en" -> EN;
            default -> null;
        };
    }
}
