package ru.abavava.chat;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class IncomingCallMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL = "incoming_calls";
    private static final String MESSAGE_CHANNEL = "new_messages_v2";

    @Override public void onNewToken(String token) {
        getSharedPreferences("push", MODE_PRIVATE).edit().putString("token", token).apply();
        MainActivity.emitPushToken();
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        String type = message.getData().get("type");
        if ("incoming_call".equals(type)) {
            if (MainActivity.isVisible()) return;
            showIncomingCall(message);
        } else if ("new_message".equals(type)) {
            if (MainActivity.isVisible()) return;
            showNewMessage(message);
        }
    }

    private void showIncomingCall(RemoteMessage message) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL, "Входящие звонки", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Входящий звонок Ababawa");
            channel.enableVibration(true);
            channel.setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
            manager.createNotificationChannel(channel);
        }
        String callId = message.getData().getOrDefault("call_id", "call");
        String caller = message.getData().getOrDefault("caller", "Входящий звонок");
        PendingIntent tap = activityIntent(1, callId, null);
        PendingIntent accept = activityIntent(11, callId, "accept");
        PendingIntent reject = broadcastIntent(12, callId, CallActionReceiver.ACTION_REJECT);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(ru.abavava.chat.R.drawable.ic_launcher)
                .setContentTitle(caller)
                .setContentText("Входящий звонок")
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(true)
                .setContentIntent(tap)
                .setFullScreenIntent(tap, true)
                .addAction(0, "Отклонить", reject)
                .addAction(0, "Ответить", accept)
                .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
        manager.notify(callId.hashCode(), notification.build());
        try {
            startActivity(openCallIntent(callId, null));
        } catch (RuntimeException ignored) {
            // Android может запретить старт activity из фона; остаются full-screen intent и кнопки.
        }
    }

    private void showNewMessage(RemoteMessage message) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(
                    MESSAGE_CHANNEL, "Новые сообщения", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Всплывающие уведомления о новых сообщениях");
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = PendingIntent.getActivity(this, 2, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String sender = message.getData().get("sender");
        NotificationCompat.Builder notification = new NotificationCompat.Builder(this, MESSAGE_CHANNEL)
                .setSmallIcon(ru.abavava.chat.R.drawable.ic_launcher)
                .setContentTitle(sender == null || sender.isBlank() ? "Новое сообщение" : sender)
                .setContentText("Новое сообщение")
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(tap);
        manager.notify(2, notification.build());
    }

    private PendingIntent activityIntent(int requestCode, String callId, String action) {
        return PendingIntent.getActivity(this, requestCode, openCallIntent(callId, action),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent broadcastIntent(int requestCode, String callId, String action) {
        Intent intent = new Intent(this, CallActionReceiver.class)
                .setAction(action)
                .putExtra(MainActivity.EXTRA_CALL_ID, callId);
        return PendingIntent.getBroadcast(this, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Intent openCallIntent(String callId, String action) {
        Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(MainActivity.EXTRA_INCOMING_CALL, true)
                .putExtra(MainActivity.EXTRA_CALL_ID, callId);
        if (action != null) open.putExtra(MainActivity.EXTRA_CALL_ACTION, action);
        return open;
    }
}
