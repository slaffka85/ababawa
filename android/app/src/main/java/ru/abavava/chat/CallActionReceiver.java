package ru.abavava.chat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Кнопки «Ответить» / «Отклонить» во входящем уведомлении. */
public class CallActionReceiver extends BroadcastReceiver {
    static final String ACTION_ACCEPT = "ru.abavava.chat.CALL_ACCEPT";
    static final String ACTION_REJECT = "ru.abavava.chat.CALL_REJECT";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String callId = intent.getStringExtra(MainActivity.EXTRA_CALL_ID);
        boolean accept = ACTION_ACCEPT.equals(intent.getAction());
        if (MainActivity.dispatchCallAction(accept ? "accept" : "reject", callId)) {
            return;
        }
        Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(MainActivity.EXTRA_INCOMING_CALL, true)
                .putExtra(MainActivity.EXTRA_CALL_ID, callId)
                .putExtra(MainActivity.EXTRA_CALL_ACTION, accept ? "accept" : "reject");
        context.startActivity(open);
    }
}
