package ru.abavava.chat;

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

/**
 * Заглушка для сборок без {@code google-services.json}. Настоящий FCM-сервис
 * лежит в {@code src/fcm/java} и подключается только при наличии конфига Firebase.
 */
public class IncomingCallMessagingService extends Service {
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
