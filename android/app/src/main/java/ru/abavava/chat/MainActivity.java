package ru.abavava.chat;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.ViewGroup;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    static final String EXTRA_INCOMING_CALL = "incoming_call";
    static final String EXTRA_CALL_ID = "call_id";
    static final String EXTRA_CALL_ACTION = "call_action";
    private static final int MEDIA_PERMISSION_REQUEST = 4102;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4103;
    private static volatile boolean visible;
    private static volatile MainActivity instance;
    public static boolean isVisible() { return visible; }

    private WebView webView;
    private PermissionRequest pendingWebPermission;
    private boolean serverDialogVisible;
    private boolean screenReceiverRegistered;

    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            publishPresence();
        }
    };

    public static boolean dispatchCallAction(String action, String callId) {
        MainActivity activity = instance;
        if (activity == null || activity.webView == null) return false;
        activity.runOnUiThread(() -> activity.emitCallAction(action, callId));
        return true;
    }

    public static void emitPushToken() {
        MainActivity activity = instance;
        if (activity == null || activity.webView == null) return;
        activity.runOnUiThread(() -> PushTokenBridge.emitToken(activity.webView));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        instance = this;
        showOverLockScreenIfIncomingCall(getIntent());
        getWindow().setStatusBarColor(Color.rgb(13, 16, 22));
        getWindow().setNavigationBarColor(Color.rgb(13, 16, 22));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0d1016"));
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        String userAgent = webView.getSettings().getUserAgentString();
        if (userAgent == null) userAgent = "";
        if (!userAgent.contains("AbabawaAndroid")) {
            webView.getSettings().setUserAgentString(userAgent + " AbabawaAndroid");
        }
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                PushTokenBridge.emitToken(view);
                publishPresence();
                handleCallIntent(getIntent());
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                            android.webkit.WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request.isForMainFrame() && errorResponse.getStatusCode() == 404) {
                    runOnUiThread(() -> showServerProblem(
                            "Не найден веб-клиент",
                            "Сервер Ababawa не отдал страницу приложения ("
                                    + ServerUrls.PRODUCTION_SERVER_URL
                                    + "). Повторите попытку."));
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    CharSequence description = error.getDescription();
                    runOnUiThread(() -> showServerProblem(
                            "Не удалось открыть сервер",
                            (description == null ? "Проверьте сеть и повторите попытку." : description.toString())
                                    + "\n\n" + ServerUrls.PRODUCTION_SERVER_URL));
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                runOnUiThread(() -> showServerProblem(
                        "Ошибка TLS",
                        "Сертификат сервера не принят для "
                                + ServerUrls.PRODUCTION_SERVER_URL
                                + ". Повторите попытку позже."));
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermission(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingWebPermission == request) pendingWebPermission = null;
            }
        });
        setContentView(webView);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION_REQUEST);
        }

        webView.loadUrl(BuildConfig.DEFAULT_SERVER_URL);
        startPresenceService();
        registerScreenReceiver();
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
            webView.evaluateJavascript("window.dispatchEvent(new Event('abv-app-resume'))", null);
            PushTokenBridge.emitToken(webView);
        }
        startPresenceService();
        publishPresence();
        handleCallIntent(getIntent());
    }

    @Override
    protected void onPause() {
        visible = false;
        // Не вызываем webView.onPause(): иначе JS и WebSocket замирают.
        publishPresence();
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        showOverLockScreenIfIncomingCall(intent);
        handleCallIntent(intent);
    }

    private void showOverLockScreenIfIncomingCall(Intent intent) {
        if (intent == null || !intent.getBooleanExtra(EXTRA_INCOMING_CALL, false)) return;
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            | android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    private void handleCallIntent(Intent intent) {
        if (intent == null || webView == null) return;
        String action = intent.getStringExtra(EXTRA_CALL_ACTION);
        String callId = intent.getStringExtra(EXTRA_CALL_ID);
        if (action == null || action.isBlank()) return;
        emitCallAction(action, callId);
        intent.removeExtra(EXTRA_CALL_ACTION);
        cancelCallNotification(callId);
    }

    private void emitCallAction(String action, String callId) {
        if (webView == null || action == null) return;
        String safeAction = action.replace("\\", "\\\\").replace("'", "\\'");
        String safeId = callId == null ? "" : callId.replace("\\", "\\\\").replace("'", "\\'");
        webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('abv-call-action',{detail:{action:'"
                        + safeAction + "',callId:'" + safeId + "'}}))",
                null);
        cancelCallNotification(callId);
    }

    private void cancelCallNotification(String callId) {
        if (callId == null || callId.isBlank()) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.cancel(callId.hashCode());
    }

    private void publishPresence() {
        if (webView == null) return;
        String status = isAway() ? "away" : "online";
        webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('abv-presence',{detail:'" + status + "'}))",
                null);
    }

    private boolean isAway() {
        PowerManager power = getSystemService(PowerManager.class);
        KeyguardManager keyguard = getSystemService(KeyguardManager.class);
        boolean screenOff = power != null && !power.isInteractive();
        boolean locked = keyguard != null && keyguard.isKeyguardLocked();
        return screenOff || locked;
    }

    private void registerScreenReceiver() {
        if (screenReceiverRegistered) return;
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_USER_PRESENT);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(screenReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(screenReceiver, filter);
        }
        screenReceiverRegistered = true;
    }

    private void handleWebPermission(PermissionRequest request) {
        List<String> allowed = new ArrayList<>();
        boolean needsCamera = false;
        boolean needsMic = false;
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                allowed.add(resource);
                needsCamera = true;
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                allowed.add(resource);
                needsMic = true;
            }
        }
        if (allowed.isEmpty()) {
            request.deny();
            return;
        }

        List<String> missing = new ArrayList<>();
        if (needsCamera && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
            missing.add(Manifest.permission.CAMERA);
        if (needsMic && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
            missing.add(Manifest.permission.RECORD_AUDIO);

        if (missing.isEmpty()) {
            request.grant(allowed.toArray(new String[0]));
        } else {
            pendingWebPermission = request;
            requestPermissions(missing.toArray(new String[0]), MEDIA_PERMISSION_REQUEST);
        }
    }

    private void showServerProblem(String title, String message) {
        if (serverDialogVisible) return;
        serverDialogVisible = true;
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setMessage(message)
                .setPositiveButton("Повторить", (dialog, which) -> webView.reload())
                .setOnDismissListener(dialog -> serverDialogVisible = false)
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST) return;
        if (requestCode != MEDIA_PERMISSION_REQUEST || pendingWebPermission == null) return;
        boolean granted = grantResults.length > 0;
        for (int result : grantResults) granted &= result == PackageManager.PERMISSION_GRANTED;
        if (granted) {
            List<String> allowed = new ArrayList<>();
            for (String resource : pendingWebPermission.getResources()) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
                        || PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) allowed.add(resource);
            }
            if (allowed.isEmpty()) pendingWebPermission.deny();
            else pendingWebPermission.grant(allowed.toArray(new String[0]));
        } else pendingWebPermission.deny();
        pendingWebPermission = null;
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (screenReceiverRegistered) {
            unregisterReceiver(screenReceiver);
            screenReceiverRegistered = false;
        }
        if (instance == this) instance = null;
        stopService(new Intent(this, PresenceService.class));
        if (webView != null) webView.destroy();
        super.onDestroy();
    }

    private void startPresenceService() {
        Intent intent = new Intent(this, PresenceService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(intent);
        else startService(intent);
    }
}
