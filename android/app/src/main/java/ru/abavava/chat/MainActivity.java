package ru.abavava.chat;

import android.Manifest;
import android.os.Build;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.http.SslError;
import android.os.Bundle;
import android.text.InputType;
import android.view.ViewGroup;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final String SERVER_URL_KEY = "server_url";
    private static final int MEDIA_PERMISSION_REQUEST = 4102;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4103;
    private static volatile boolean visible;
    public static boolean isVisible() { return visible; }

    private WebView webView;
    private PermissionRequest pendingWebPermission;
    private boolean serverDialogVisible;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(13, 16, 22));
        getWindow().setNavigationBarColor(Color.rgb(13, 16, 22));

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                PushTokenBridge.emitToken(view);
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                            android.webkit.WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request.isForMainFrame() && errorResponse.getStatusCode() == 404) {
                    runOnUiThread(() -> showServerProblem(
                            "Не найден веб-клиент",
                            "По этому адресу отвечает API-сервер. Укажите origin веб-клиента: "
                                    + ServerUrls.PRODUCTION_SERVER_URL
                                    + " или локальный Vite, например https://192.168.1.10:5174."));
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    CharSequence description = error.getDescription();
                    runOnUiThread(() -> showServerProblem(
                            "Не удалось открыть сервер",
                            (description == null ? "Проверьте адрес и сеть." : description.toString())
                                    + "\n\nProduction: " + ServerUrls.PRODUCTION_SERVER_URL));
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                runOnUiThread(() -> showServerProblem(
                        "Ошибка TLS",
                        "Сертификат сервера не принят. Для production используйте "
                                + ServerUrls.PRODUCTION_SERVER_URL
                                + ". Локальный HTTPS работает в debug-сборке с проектным CA."));
            }
        });
        webView.setOnLongClickListener(v -> {
            askForServerUrl(true);
            return true;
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

        loadResolvedServerUrl();
    }

    @Override protected void onResume() { super.onResume(); visible = true; }
    @Override protected void onPause() { visible = false; super.onPause(); }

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

    private String defaultServerUrl() {
        return ServerUrls.resolve("", BuildConfig.DEFAULT_SERVER_URL);
    }

    private String currentServerUrl() {
        String saved = getPreferences(MODE_PRIVATE).getString(SERVER_URL_KEY, "");
        String resolved = ServerUrls.resolve(saved, BuildConfig.DEFAULT_SERVER_URL);
        if (!resolved.equals(ServerUrls.normalize(saved))) {
            getPreferences(MODE_PRIVATE).edit().putString(SERVER_URL_KEY, resolved).apply();
        }
        return resolved;
    }

    private void loadResolvedServerUrl() {
        webView.loadUrl(currentServerUrl());
    }

    private void showServerProblem(String title, String message) {
        if (serverDialogVisible) return;
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setMessage(message)
                .setPositiveButton("Изменить адрес", (dialog, which) -> askForServerUrl(true))
                .setNegativeButton("Повторить", (dialog, which) -> webView.reload())
                .show();
    }

    private void askForServerUrl(boolean cancelable) {
        if (serverDialogVisible) return;
        serverDialogVisible = true;
        EditText input = new EditText(this);
        input.setHint(defaultServerUrl());
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setText(currentServerUrl());

        new AlertDialog.Builder(this)
                .setTitle("Адрес сервера")
                .setMessage("По умолчанию открывается production VPS "
                        + ServerUrls.PRODUCTION_SERVER_URL
                        + ". Для локальной разработки укажите LAN/эмулятор URL веб-клиента. "
                        + "Долгое нажатие на экран снова открывает этот диалог.")
                .setView(input)
                .setCancelable(cancelable)
                .setPositiveButton("Подключиться", (dialog, which) -> {
                    String value = ServerUrls.normalize(input.getText().toString());
                    if (value.isEmpty()) {
                        Toast.makeText(this, "Введите адрес сервера", Toast.LENGTH_LONG).show();
                        serverDialogVisible = false;
                        askForServerUrl(cancelable);
                    } else {
                        getPreferences(MODE_PRIVATE).edit().putString(SERVER_URL_KEY, value).apply();
                        webView.loadUrl(value);
                    }
                })
                .setNegativeButton(cancelable ? "Отмена" : "Закрыть", (dialog, which) -> {
                    if (!cancelable) finish();
                })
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
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
