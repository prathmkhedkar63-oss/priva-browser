package org.priva.browser;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.app.KeyguardManager;
import android.app.PictureInPictureParams;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.biometrics.BiometricPrompt;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.util.Log;
import android.util.LruCache;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.activity.result.ActivityResult;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.ProfileStore;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "PrivaBrowser")
public class PrivaBrowserPlugin extends Plugin {

    private static final String TAG = "PrivaBrowserPlugin";
    private static final String DESKTOP_USER_AGENT =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private final Map<String, WebView> tabViews = new HashMap<>();
    private final Map<String, Boolean> tabPrivateFlags = new HashMap<>();
    private final Map<String, Boolean> tabDesktopModes = new HashMap<>();
    private final Map<String, String> tabDefaultUserAgents = new HashMap<>();
    private final Map<String, String> tabFindQueries = new HashMap<>();
    // Thread-safe URL cache so shouldInterceptRequest on IO thread NEVER calls WebView.getUrl()
    private final Map<String, String> tabCurrentUrls = new ConcurrentHashMap<>();
    private final Set<String> blockedAdDomains = ConcurrentHashMap.newKeySet();
    private final Set<String> blockedTrackerDomains = ConcurrentHashMap.newKeySet();
    private final Set<String> blockedPathTokens = ConcurrentHashMap.newKeySet();
    private final Set<String> allowlistOrigins = ConcurrentHashMap.newKeySet();

    private FrameLayout overlayContainer = null;
    private View customVideoView = null;
    private WebChromeClient.CustomViewCallback customVideoCallback = null;
    private final LruCache<String, String> faviconMemoryCache = new LruCache<>(128);
    private final ExecutorService zeroCookiePool = Executors.newFixedThreadPool(3);
    private SensorManager tiltSensorManager = null;
    private SensorEventListener tiltListener = null;
    private TextToSpeech ttsEngine = null;

    private volatile boolean shieldsEnabled = true;
    private volatile boolean blockAds = true;
    private volatile boolean blockTrackers = true;
    private volatile boolean blockThirdPartyCookies = true;
    private volatile boolean preferHttps = true;
    private volatile boolean dataSaver = false;
    private volatile String pageScript = "";
    private volatile boolean wipeOnExit = false;
    private volatile String backAction = "minimize";

    private String activeTabId = null;
    private boolean containerVisible = false;
    private int boundsX = 0;
    private int boundsY = 180;
    private int boundsWidth = 1080;
    private int boundsHeight = 1600;

    @PluginMethod
    public void syncPrivacyConfig(PluginCall call) {
        shieldsEnabled = call.getBoolean("shieldsEnabled", true);
        blockAds = call.getBoolean("blockAds", true);
        blockTrackers = call.getBoolean("blockTrackers", true);
        blockThirdPartyCookies = call.getBoolean("blockThirdPartyCookies", true);
        preferHttps = call.getBoolean("preferHttps", true);
        dataSaver = call.getBoolean("dataSaver", false);
        pageScript = call.getString("pageScript", "");
        wipeOnExit = call.getBoolean("wipeOnExit", false);
        getContext().getSharedPreferences("priva", 0).edit().putBoolean("wipeOnExit", wipeOnExit).apply();

        JSArray adDomains = call.getArray("blockedAdDomains");
        if (adDomains != null) {
            blockedAdDomains.clear();
            for (int i = 0; i < adDomains.length(); i++) {
                try {
                    String d = adDomains.getString(i);
                    if (d != null && !d.isEmpty()) {
                        blockedAdDomains.add(d.toLowerCase());
                    }
                } catch (JSONException ignored) {
                }
            }
        }

        JSArray trackerDomains = call.getArray("blockedTrackerDomains");
        if (trackerDomains != null) {
            blockedTrackerDomains.clear();
            for (int i = 0; i < trackerDomains.length(); i++) {
                try {
                    String d = trackerDomains.getString(i);
                    if (d != null && !d.isEmpty()) {
                        blockedTrackerDomains.add(d.toLowerCase());
                    }
                } catch (JSONException ignored) {
                }
            }
        }

        JSArray pathTokens = call.getArray("blockedPathTokens");
        if (pathTokens != null) {
            blockedPathTokens.clear();
            for (int i = 0; i < pathTokens.length(); i++) {
                try {
                    String t = pathTokens.getString(i);
                    if (t != null && t.length() >= 6) {
                        blockedPathTokens.add(t.toLowerCase());
                    }
                } catch (JSONException ignored) {
                }
            }
        }

        JSArray allow = call.getArray("allowlist");
        if (allow != null) {
            allowlistOrigins.clear();
            for (int i = 0; i < allow.length(); i++) {
                try {
                    String o = allow.getString(i);
                    if (o != null && !o.isEmpty()) {
                        allowlistOrigins.add(o.toLowerCase());
                    }
                } catch (JSONException ignored) {
                }
            }
        }

        getActivity().runOnUiThread(() -> {
            try {
                CookieManager cm = CookieManager.getInstance();
                for (WebView wv : tabViews.values()) {
                    cm.setAcceptThirdPartyCookies(wv, !blockThirdPartyCookies);
                    wv.getSettings().setMixedContentMode(
                        preferHttps
                            ? WebSettings.MIXED_CONTENT_NEVER_ALLOW
                            : WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                    );
                }
                if (activeTabId != null) {
                    WebView active = tabViews.get(activeTabId);
                    if (active != null) {
                        injectPageScript(active, active.getUrl());
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Failed to update WebView privacy config", e);
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void setBackAction(PluginCall call) {
        String action = call.getString("action", "minimize");
        if (
            "close-tab-switcher".equals(action) ||
            "close-menu".equals(action) ||
            "close-find".equals(action) ||
            "close-popover".equals(action) ||
            "dismiss-input".equals(action) ||
            "navigate-back".equals(action) ||
            "go-to-new-tab".equals(action) ||
            "close-tab".equals(action) ||
            "minimize".equals(action)
        ) {
            backAction = action;
        }
        call.resolve();
    }

    @PluginMethod
    public void setSystemBarTheme(PluginCall call) {
        boolean dark = call.getBoolean("dark", true);
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).setSystemBarTheme(dark);
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void setBounds(PluginCall call) {
        final float density = getContext().getResources().getDisplayMetrics().density;
        final int x = Math.max(0, Math.round(call.getFloat("x", 0f) * density));
        final int y = Math.max(0, Math.round(call.getFloat("y", 0f) * density));
        final int w = Math.max(100, Math.round(call.getFloat("width", 360f) * density));
        final int h = Math.max(100, Math.round(call.getFloat("height", 600f) * density));

        boundsX = x;
        boundsY = y;
        boundsWidth = w;
        boundsHeight = h;

        getActivity().runOnUiThread(this::syncViewVisibilityAndBounds);
        call.resolve();
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
    }

    @PluginMethod
    public void setVisible(PluginCall call) {
        containerVisible = call.getBoolean("visible", false);
        getActivity().runOnUiThread(this::syncViewVisibilityAndBounds);
        call.resolve();
    }

    @PluginMethod
    public void loadUrl(PluginCall call) {
        final String tabId = call.getString("tabId");
        final String url = call.getString("url");
        final boolean isPrivate = call.getBoolean("isPrivate", false);
        if (tabId == null || url == null) {
            call.reject("Missing tabId or url");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                activeTabId = tabId;
                tabCurrentUrls.put(tabId, url);
                WebView webView = getOrCreateWebView(tabId, isPrivate);
                webView.loadUrl(url);
                syncViewVisibilityAndBounds();
                call.resolve();
            } catch (Exception e) {
                Log.e(TAG, "loadUrl failed", e);
                call.reject("Failed to load URL: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void switchTab(PluginCall call) {
        final String tabId = call.getString("tabId");
        if (tabId == null) {
            call.reject("Missing tabId");
            return;
        }
        getActivity().runOnUiThread(() -> {
            activeTabId = tabId;
            syncViewVisibilityAndBounds();
            WebView wv = tabViews.get(tabId);
            if (wv != null) {
                emitNavState(tabId, wv, false);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void goBack(PluginCall call) {
        final String tabId = call.getString("tabId");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            boolean handled = false;
            if (wv != null && wv.canGoBack()) {
                wv.goBack();
                handled = true;
            }
            JSObject res = new JSObject();
            res.put("handled", handled);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void goForward(PluginCall call) {
        final String tabId = call.getString("tabId");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            boolean handled = false;
            if (wv != null && wv.canGoForward()) {
                wv.goForward();
                handled = true;
            }
            JSObject res = new JSObject();
            res.put("handled", handled);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void reload(PluginCall call) {
        final String tabId = call.getString("tabId");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            if (wv != null) {
                wv.reload();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void stopLoading(PluginCall call) {
        final String tabId = call.getString("tabId");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            if (wv != null) {
                wv.stopLoading();
                emitNavState(tabId, wv, false);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void closeTab(PluginCall call) {
        final String tabId = call.getString("tabId");
        if (tabId == null) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.remove(tabId);
            Boolean wasPrivate = tabPrivateFlags.remove(tabId);
            tabDesktopModes.remove(tabId);
            tabDefaultUserAgents.remove(tabId);
            tabFindQueries.remove(tabId);
            tabCurrentUrls.remove(tabId);
            if (wv != null) {
                if (Boolean.TRUE.equals(wasPrivate)) {
                    wv.clearCache(true);
                    wv.clearHistory();
                    wv.clearFormData();
                }
                ViewGroup parent = (ViewGroup) wv.getParent();
                if (parent != null) {
                    parent.removeView(wv);
                }
                wv.destroy();
            }
            if (Boolean.TRUE.equals(wasPrivate) && !hasPrivateTabs()) {
                if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                    try {
                        ProfileStore.getInstance().deleteProfile("priva_private");
                    } catch (Exception ignored) {
                    }
                }
                CookieManager.getInstance().removeSessionCookies(null);
                WebStorage.getInstance().deleteAllData();
            }
            if (tabId.equals(activeTabId)) {
                activeTabId = null;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setDesktopMode(PluginCall call) {
        final String tabId = call.getString("tabId");
        final boolean enabled = call.getBoolean("enabled", false);
        if (tabId == null) {
            call.reject("Missing tabId");
            return;
        }
        getActivity().runOnUiThread(() -> {
            tabDesktopModes.put(tabId, enabled);
            WebView wv = tabViews.get(tabId);
            if (wv != null) {
                WebSettings ws = wv.getSettings();
                String defaultUa = tabDefaultUserAgents.get(tabId);
                if (defaultUa == null) {
                    defaultUa = ws.getUserAgentString();
                    tabDefaultUserAgents.put(tabId, defaultUa);
                }
                ws.setUserAgentString(enabled ? DESKTOP_USER_AGENT : defaultUa);
                ws.setUseWideViewPort(true);
                ws.setLoadWithOverviewMode(true);
                wv.reload();
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void findInPage(PluginCall call) {
        final String tabId = call.getString("tabId");
        final String query = call.getString("query", "");
        final boolean forward = call.getBoolean("forward", true);
        final boolean findNext = call.getBoolean("findNext", false);
        if (tabId == null) {
            call.reject("Missing tabId");
            return;
        }
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            if (wv == null) {
                call.resolve();
                return;
            }
            if (query == null || query.isEmpty()) {
                tabFindQueries.remove(tabId);
                wv.clearMatches();
                call.resolve();
                return;
            }
            String previous = tabFindQueries.get(tabId);
            if (findNext && query.equals(previous)) {
                wv.findNext(forward);
            } else {
                tabFindQueries.put(tabId, query);
                wv.findAllAsync(query);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void startDownload(PluginCall call) {
        final String url = call.getString("url", "");
        final String rawFilename = call.getString("filename", "download");
        final String directory = call.getString("directory", "downloads");
        final String mimetype = call.getString("mimetype", "");
        final String userAgent = call.getString("userAgent", "");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                call.reject("Unsupported scheme");
                return;
            }
            String safeName = rawFilename != null ? rawFilename.replaceAll("[\\\\/:*?\"<>|]", "_").trim() : "download";
            if (safeName.isEmpty()) safeName = "download";
            String targetDir = "documents".equalsIgnoreCase(directory)
                ? Environment.DIRECTORY_DOCUMENTS
                : Environment.DIRECTORY_DOWNLOADS;

            DownloadManager.Request req = new DownloadManager.Request(uri);
            if (mimetype != null && !mimetype.isEmpty()) {
                req.setMimeType(mimetype);
            }
            String cookies = CookieManager.getInstance().getCookie(url);
            if (cookies != null && !cookies.isEmpty()) {
                req.addRequestHeader("cookie", cookies);
            }
            if (userAgent != null && !userAgent.isEmpty()) {
                req.addRequestHeader("User-Agent", userAgent);
            }
            req.setTitle(safeName);
            req.setDescription("Downloading via PRIVA...");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(targetDir, safeName);

            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm != null) {
                dm.enqueue(req);
                JSObject payload = new JSObject();
                payload.put("url", url);
                payload.put("filename", safeName);
                notifyListeners("downloadStarted", payload);
            }
            call.resolve();
        } catch (Exception e) {
            Log.e(TAG, "startDownload failed", e);
            call.reject("Download failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveFileWithPicker(PluginCall call) {
        final String filename = call.getString("filename", "document.pdf");
        final String mimeType = call.getString("mimeType", "application/pdf");
        final String base64Data = call.getString("base64Data", "");
        if (base64Data == null || base64Data.isEmpty()) {
            call.reject("Missing file data");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "application/pdf");
        intent.putExtra(Intent.EXTRA_TITLE, filename != null && !filename.isEmpty() ? filename : "document.pdf");
        startActivityForResult(call, intent, "handleSaveFileResult");
    }

    @ActivityCallback
    private void handleSaveFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject res = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            res.put("saved", false);
            call.resolve(res);
            return;
        }
        Uri targetUri = result.getData().getData();
        String base64Data = call.getString("base64Data", "");
        try {
            byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
            try (OutputStream out = getContext().getContentResolver().openOutputStream(targetUri)) {
                if (out == null) throw new IllegalStateException("Cannot open destination");
                out.write(bytes);
                out.flush();
            }
            res.put("saved", true);
            call.resolve(res);
        } catch (Exception e) {
            Log.e(TAG, "saveFileWithPicker write failed", e);
            call.reject("Failed to save file: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopFindInPage(PluginCall call) {
        final String tabId = call.getString("tabId");
        getActivity().runOnUiThread(() -> {
            if (tabId != null) {
                tabFindQueries.remove(tabId);
                WebView wv = tabViews.get(tabId);
                if (wv != null) {
                    wv.clearMatches();
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void shareUrl(PluginCall call) {
        final String url = call.getString("url", "");
        final String title = call.getString("title", "");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("text/plain");
                shareIntent.putExtra(Intent.EXTRA_TEXT, url);
                if (title != null && !title.isEmpty()) {
                    shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
                }
                Intent chooser = Intent.createChooser(shareIntent, "Share link");
                getActivity().startActivity(chooser);
                call.resolve();
            } catch (Exception e) {
                Log.e(TAG, "shareUrl failed", e);
                call.reject("Failed to share URL: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void clearBrowsingData(PluginCall call) {
        final boolean clearCookies = call.getBoolean("cookies", true);
        final boolean clearCache = call.getBoolean("cache", true);
        getActivity().runOnUiThread(() -> {
            if (clearCookies) {
                CookieManager.getInstance().removeAllCookies(null);
                CookieManager.getInstance().flush();
                WebStorage.getInstance().deleteAllData();
            }
            if (clearCache) {
                for (WebView wv : tabViews.values()) {
                    wv.clearCache(true);
                }
            }
            call.resolve();
        });
    }

    private void injectPageScript(WebView view, String url) {
        String js = pageScript;
        if (js == null || js.isEmpty() || url == null || !url.startsWith("http")) return;
        view.evaluateJavascript(js, null);
    }

    private void wipeAllData() {
        CookieManager.getInstance().removeAllCookies(null);
        CookieManager.getInstance().flush();
        WebStorage.getInstance().deleteAllData();
        for (WebView wv : tabViews.values()) {
            wv.clearCache(true);
            wv.clearHistory();
        }
    }

    private AudioManager audioManager;
    private AudioManager.OnAudioFocusChangeListener audioFocusListener;
    private AudioFocusRequest audioFocusRequest;
    private BroadcastReceiver noisyAudioReceiver;

    @Override
    public void load() {
        // Covers process kills where handleOnDestroy never ran.
        if (getContext().getSharedPreferences("priva", 0).getBoolean("wipeOnExit", false)) {
            CookieManager.getInstance().removeAllCookies(null);
            WebStorage.getInstance().deleteAllData();
        }
        setupAudioFocusMonitor();
    }

    private void setupAudioFocusMonitor() {
        try {
            audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (audioManager == null) return;
            audioFocusListener = focusChange -> {
                if (
                    focusChange == AudioManager.AUDIOFOCUS_LOSS ||
                    focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT ||
                    focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK
                ) {
                    pauseAllTabMedia("audio-focus-loss");
                }
            };
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build()
                    )
                    .setOnAudioFocusChangeListener(audioFocusListener)
                    .build();
                audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                audioManager.requestAudioFocus(
                    audioFocusListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                );
            }
            if (noisyAudioReceiver == null) {
                noisyAudioReceiver = new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context context, Intent intent) {
                        if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                            pauseAllTabMedia("headphone-disconnected");
                        }
                    }
                };
                IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    getContext().registerReceiver(noisyAudioReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
                } else {
                    getContext().registerReceiver(noisyAudioReceiver, filter);
                }
            }
        } catch (Throwable ignored) {}
    }

    private void pauseAllTabMedia(String reason) {
        if (getActivity() == null) return;
        getActivity().runOnUiThread(() -> {
            for (WebView wv : tabViews.values()) {
                if (wv != null) {
                    wv.evaluateJavascript(
                        "try{document.querySelectorAll('video,audio').forEach(function(m){if(!m.paused)m.pause();});}catch(e){}",
                        null
                    );
                }
            }
            JSObject payload = new JSObject();
            payload.put("reason", reason);
            notifyListeners("audioInterrupted", payload);
        });
    }

    @Override
    protected void handleOnDestroy() {
        try {
            if (noisyAudioReceiver != null) {
                getContext().unregisterReceiver(noisyAudioReceiver);
                noisyAudioReceiver = null;
            }
            if (audioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                } else if (audioFocusListener != null) {
                    audioManager.abandonAudioFocus(audioFocusListener);
                }
            }
        } catch (Throwable ignored) {}
        if (wipeOnExit) wipeAllData();
        super.handleOnDestroy();
    }

    public boolean handleHardwareBackPressed() {
        if (customVideoView != null) {
            hideCustomVideoView();
            return true;
        }
        if (!"minimize".equals(backAction)) {
            JSObject payload = new JSObject();
            payload.put("action", backAction);
            notifyListeners("hardwareBackPressed", payload);
            return true;
        }
        if (!containerVisible || activeTabId == null) {
            notifyListeners("hardwareBack", new JSObject());
            return true;
        }
        WebView active = tabViews.get(activeTabId);
        if (active != null && active.canGoBack()) {
            active.goBack();
            return true;
        }
        notifyListeners("hardwareBack", new JSObject());
        return true;
    }

    private boolean hasPrivateTabs() {
        for (Boolean b : tabPrivateFlags.values()) {
            if (Boolean.TRUE.equals(b)) return true;
        }
        return false;
    }

    private FrameLayout ensureOverlayContainer() {
        if (overlayContainer != null && overlayContainer.getParent() != null) {
            return overlayContainer;
        }

        overlayContainer = new FrameLayout(getContext());
        overlayContainer.setVisibility(View.GONE);
        overlayContainer.setBackgroundColor(Color.TRANSPARENT);
        overlayContainer.setClickable(false);
        overlayContainer.setFocusable(false);

        WebView capView = getBridge().getWebView();
        ViewGroup root = (capView != null && capView.getParent() instanceof ViewGroup)
            ? (ViewGroup) capView.getParent()
            : getActivity().findViewById(android.R.id.content);

        if (root instanceof CoordinatorLayout) {
            CoordinatorLayout.LayoutParams rootLp = new CoordinatorLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            );
            root.addView(overlayContainer, rootLp);
        } else if (root instanceof FrameLayout) {
            FrameLayout.LayoutParams rootLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            );
            root.addView(overlayContainer, rootLp);
        } else {
            ViewGroup.LayoutParams rootLp = new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            );
            root.addView(overlayContainer, rootLp);
        }

        return overlayContainer;
    }

    private WebView getOrCreateWebView(final String tabId, final boolean isPrivate) {
        WebView existing = tabViews.get(tabId);
        if (existing != null) {
            return existing;
        }

        WebView webView = new WebView(getContext());
        webView.setBackgroundColor(Color.parseColor("#09090B"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setVisibility(View.GONE);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(!isPrivate);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setSupportMultipleWindows(false);
        String defaultUa = ws.getUserAgentString();
        tabDefaultUserAgents.put(tabId, defaultUa);
        boolean desktopMode = Boolean.TRUE.equals(tabDesktopModes.get(tabId));
        if (desktopMode) {
            ws.setUserAgentString(DESKTOP_USER_AGENT);
        }
        ws.setMixedContentMode(
            preferHttps
                ? WebSettings.MIXED_CONTENT_NEVER_ALLOW
                : WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        );
        if (isPrivate) {
            ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
            if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                try {
                    WebViewCompat.setProfile(webView, "priva_private");
                } catch (Exception e) {
                    Log.w(TAG, "Multi-profile private setup fallback", e);
                }
            }
        }

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, !blockThirdPartyCookies);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    // Block forced top-level redirects/popunders to known ad networks
                    String navHost = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
                    String pageOrigin = extractOrigin(tabCurrentUrls.getOrDefault(tabId, ""));
                    if (!pageOrigin.isEmpty() && allowlistOrigins.contains(pageOrigin)) {
                        return false;
                    }
                    String matchedAdDomain =
                        blockAds ? matchingBlockedDomain(navHost, blockedAdDomains) : null;
                    if (
                        shieldsEnabled &&
                        blockAds &&
                        !navHost.isEmpty() &&
                        (isPopunderAdDomain(navHost) || matchedAdDomain != null)
                    ) {
                        final String blockedUrl = uri.toString();
                        final String siteOrig = pageOrigin;
                        final String rule = isPopunderAdDomain(navHost)
                            ? "popunder-domain:" + navHost
                            : "||" + matchedAdDomain + "^";
                        getActivity().runOnUiThread(() ->
                            emitBlockedEvent(blockedUrl, navHost, siteOrig, "ad", rule)
                        );
                        return true;
                    }
                    // Stay strictly inside PRIVA WebView (never launch Chrome)
                    tabCurrentUrls.put(tabId, uri.toString());
                    return false;
                }
                if ("mailto".equals(scheme) || "tel".equals(scheme) || "sms".equals(scheme) || "geo".equals(scheme)) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                        getActivity().startActivity(intent);
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    Uri reqUri = request.getUrl();
                    if (reqUri == null || request.isForMainFrame()) {
                        return super.shouldInterceptRequest(view, request);
                    }
                    if (!shieldsEnabled || (!blockAds && !blockTrackers)) {
                        return super.shouldInterceptRequest(view, request);
                    }
                    String host = reqUri.getHost() != null ? reqUri.getHost().toLowerCase() : "";
                    if (host.isEmpty()) {
                        return super.shouldInterceptRequest(view, request);
                    }

                    // Read cached URL safely from ConcurrentHashMap (never call view.getUrl() on IO thread!)
                    String pageUrl = tabCurrentUrls.getOrDefault(tabId, "");
                    String pageOrigin = extractOrigin(pageUrl);
                    if (!pageOrigin.isEmpty() && allowlistOrigins.contains(pageOrigin)) {
                        return super.shouldInterceptRequest(view, request);
                    }
                    // Never block legitimate video streaming CDNs
                    if (isAllowedMediaCdn(host)) {
                        return super.shouldInterceptRequest(view, request);
                    }

                    // Block known YouTube & streaming pre-roll ad paths even on first-party domains
                    String reqPath = reqUri.getPath() != null ? reqUri.getPath().toLowerCase() : "";
                    if (dataSaver && (reqPath.endsWith(".woff2") || reqPath.endsWith(".woff") || reqPath.endsWith(".ttf"))) {
                        return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream(new byte[0])
                        );
                    }
                    String adPathRule = blockAds ? matchingAdPathRule(host, reqPath) : null;
                    if (adPathRule == null && blockAds && !blockedPathTokens.isEmpty()) {
                        String fullUrlLower = reqUri.toString().toLowerCase();
                        for (String tok : blockedPathTokens) {
                            if (fullUrlLower.contains(tok)) {
                                adPathRule = "path-token:" + tok;
                                break;
                            }
                        }
                    }
                    if (adPathRule != null) {
                        final String blockedUrl = reqUri.toString();
                        final String blockedHost = host;
                        final String siteOrig = pageOrigin;
                        final String rule = adPathRule;
                        getActivity().runOnUiThread(() ->
                            emitBlockedEvent(blockedUrl, blockedHost, siteOrig, "ad", rule)
                        );
                        return neutralStubResponse(reqPath);
                    }

                    String pageHost = extractHost(pageUrl);
                    if (isSameSiteOrSubdomain(host, pageHost)) {
                        return super.shouldInterceptRequest(view, request);
                    }

                    String blockedAdDomain = blockAds ? matchingBlockedDomain(host, blockedAdDomains) : null;
                    if (blockedAdDomain != null) {
                        final String blockedUrl = reqUri.toString();
                        final String blockedHost = host;
                        final String siteOrig = pageOrigin;
                        final String rule = "||" + blockedAdDomain + "^";
                        getActivity().runOnUiThread(() ->
                            emitBlockedEvent(blockedUrl, blockedHost, siteOrig, "ad", rule)
                        );
                        return neutralStubResponse(reqPath);
                    }

                    String blockedTrackerDomain =
                        blockTrackers ? matchingBlockedDomain(host, blockedTrackerDomains) : null;
                    if (blockedTrackerDomain != null) {
                        final String blockedUrl = reqUri.toString();
                        final String blockedHost = host;
                        final String siteOrig = pageOrigin;
                        final String rule = "||" + blockedTrackerDomain + "^";
                        getActivity().runOnUiThread(() ->
                            emitBlockedEvent(blockedUrl, blockedHost, siteOrig, "tracker", rule)
                        );
                        return neutralStubResponse(reqPath);
                    }
                } catch (Exception e) {
                    Log.w(TAG, "shouldInterceptRequest error", e);
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (url != null) {
                    tabCurrentUrls.put(tabId, url);
                }
                emitNavState(tabId, view, true);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null) {
                    tabCurrentUrls.put(tabId, url);
                }
                injectPageScript(view, url);
                emitNavState(tabId, view, false);
            }

            @Override
            public void onReceivedError(
                WebView view,
                WebResourceRequest request,
                WebResourceError error
            ) {
                super.onReceivedError(view, request, error);
                if (request == null || !request.isForMainFrame() || error == null) return;
                JSObject payload = new JSObject();
                payload.put("tabId", tabId);
                payload.put("url", request.getUrl() != null ? request.getUrl().toString() : "");
                payload.put("errorCode", error.getErrorCode());
                payload.put(
                    "description",
                    error.getDescription() != null ? error.getDescription().toString() : ""
                );
                notifyListeners("navigationError", payload);
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // Strictly reject untrusted TLS certificates
                handler.cancel();
                JSObject payload = new JSObject();
                payload.put("tabId", tabId);
                payload.put("url", error != null && error.getUrl() != null ? error.getUrl() : "");
                payload.put("error", "Untrusted TLS certificate rejected");
                notifyListeners("sslError", payload);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage cm) {
                String m = cm.message();
                if (m != null && m.startsWith("__priva:filter:")) {
                    Log.i(TAG, "Filter event: " + m.substring("__priva:filter:".length()));
                    return true;
                }
                if (m != null && m.startsWith("__priva:popup:")) {
                    JSObject d = new JSObject();
                    d.put("rawJson", m.substring("__priva:popup:".length()));
                    notifyListeners("popupBlocked", d);
                    return true;
                }
                if ("__priva:ad".equals(m) || "__priva:cmp".equals(m)) {
                    JSObject d = new JSObject();
                    d.put("kind", m.substring(7));
                    notifyListeners("pageEvent", d);
                    return true;
                }
                return super.onConsoleMessage(cm);
            }

            @Override
            public void onReceivedTitle(WebView view, String title) {
                super.onReceivedTitle(view, title);
                emitNavState(tabId, view, view.getProgress() < 100);
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customVideoView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customVideoView = view;
                customVideoCallback = callback;
                ViewGroup decor = (ViewGroup) getActivity().getWindow().getDecorView();
                decor.addView(
                    customVideoView,
                    new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                );
                androidx.core.view.WindowInsetsControllerCompat wic =
                    androidx.core.view.WindowCompat.getInsetsController(getActivity().getWindow(), decor);
                wic.setSystemBarsBehavior(
                    androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
                wic.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars());
            }

            @Override
            public void onHideCustomView() {
                hideCustomVideoView();
            }

            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                JSObject data = new JSObject();
                data.put("tabId", tabId);
                data.put("progress", newProgress / 100.0);
                notifyListeners("tabProgress", data);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                Activity activity = getActivity();
                if (activity == null) {
                    request.deny();
                    return;
                }
                activity.runOnUiThread(() -> {
                    String origin = request.getOrigin() != null ? request.getOrigin().toString() : "This site";
                    String[] resources = request.getResources();
                    boolean needsCam = false;
                    boolean needsMic = false;
                    for (String r : resources) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) needsCam = true;
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) needsMic = true;
                    }
                    if (needsCam && ContextCompat.checkSelfPermission(activity, Manifest.permission.CAMERA)
                        != PackageManager.PERMISSION_GRANTED) {
                        ActivityCompat.requestPermissions(activity, new String[]{Manifest.permission.CAMERA}, 4102);
                        request.deny();
                        return;
                    }
                    if (needsMic && ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO)
                        != PackageManager.PERMISSION_GRANTED) {
                        ActivityCompat.requestPermissions(activity, new String[]{Manifest.permission.RECORD_AUDIO}, 4103);
                        request.deny();
                        return;
                    }
                    String label = (needsCam && needsMic) ? "Camera & Microphone"
                        : needsCam ? "Camera"
                        : needsMic ? "Microphone"
                        : "Device Media";
                    new AlertDialog.Builder(activity)
                        .setTitle("Site Permission")
                        .setMessage("Allow " + origin + " to use your " + label + "?")
                        .setPositiveButton("Allow", (d, w) -> request.grant(resources))
                        .setNegativeButton("Deny", (d, w) -> request.deny())
                        .setOnCancelListener(d -> request.deny())
                        .show();
                });
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(
                final String origin,
                final GeolocationPermissions.Callback callback
            ) {
                Activity activity = getActivity();
                if (activity == null) {
                    callback.invoke(origin, false, false);
                    return;
                }
                activity.runOnUiThread(() -> {
                    if (ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_FINE_LOCATION)
                        != PackageManager.PERMISSION_GRANTED) {
                        ActivityCompat.requestPermissions(
                            activity,
                            new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION},
                            4104
                        );
                        callback.invoke(origin, false, false);
                        return;
                    }
                    new AlertDialog.Builder(activity)
                        .setTitle("Location Permission")
                        .setMessage("Allow " + origin + " to access your location?")
                        .setPositiveButton("Allow", (d, w) -> callback.invoke(origin, true, false))
                        .setNegativeButton("Deny", (d, w) -> callback.invoke(origin, false, false))
                        .setOnCancelListener(d -> callback.invoke(origin, false, false))
                        .show();
                });
            }

            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                Activity activity = getActivity();
                if (!(activity instanceof MainActivity)) {
                    return false;
                }
                Intent intent = fileChooserParams != null
                    ? fileChooserParams.createIntent()
                    : new Intent(Intent.ACTION_GET_CONTENT).setType("*/*");
                return ((MainActivity) activity).launchWebFileChooser(intent, filePathCallback);
            }
        });

        webView.setFindListener((activeMatchOrdinal, numberOfMatches, isDoneCounting) -> {
            JSObject data = new JSObject();
            data.put("tabId", tabId);
            data.put("activeMatchOrdinal", activeMatchOrdinal);
            data.put("matches", numberOfMatches);
            data.put("finalUpdate", isDoneCounting);
            notifyListeners("findResult", data);
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url == null || url.isEmpty()) return;
            try {
                Uri uri = Uri.parse(url);
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if (!"http".equals(scheme) && !"https".equals(scheme)) {
                    return;
                }
                String filename = URLUtil.guessFileName(url, contentDisposition, mimetype);
                JSObject prompt = new JSObject();
                prompt.put("url", url);
                prompt.put("filename", filename);
                prompt.put("mimetype", mimetype != null ? mimetype : "");
                prompt.put("userAgent", userAgent != null ? userAgent : "");
                notifyListeners("downloadPrompt", prompt);
            } catch (Exception e) {
                Log.e(TAG, "Download prompt dispatch failed", e);
            }
        });

        FrameLayout container = ensureOverlayContainer();
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(boundsWidth, boundsHeight);
        lp.leftMargin = boundsX;
        lp.topMargin = boundsY;
        container.addView(webView, lp);

        // Long-press link / image context menu
        webView.setOnLongClickListener(v -> {
            WebView.HitTestResult hit = webView.getHitTestResult();
            if (hit == null) return false;
            int type = hit.getType();
            String extra = hit.getExtra();
            if (extra == null || extra.isEmpty()) return false;
            String kind = null;
            if (type == WebView.HitTestResult.SRC_ANCHOR_TYPE) {
                kind = "link";
            } else if (type == WebView.HitTestResult.IMAGE_TYPE) {
                kind = "image";
            } else if (type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) {
                kind = "imageLink";
            }
            if (kind == null) return false;
            JSObject payload = new JSObject();
            payload.put("tabId", tabId);
            payload.put("type", kind);
            payload.put("url", extra);
            notifyListeners("contextMenu", payload);
            return true;
        });

        // Throttled scroll direction for auto-hide bottom dock
        final long[] lastScrollEmit = new long[]{0L};
        webView.setOnScrollChangeListener((v, scrollX, scrollY, oldScrollX, oldScrollY) -> {
            long now = System.currentTimeMillis();
            int dy = scrollY - oldScrollY;
            if (Math.abs(dy) < 18 || now - lastScrollEmit[0] < 180) return;
            lastScrollEmit[0] = now;
            JSObject payload = new JSObject();
            payload.put("direction", dy > 0 && scrollY > 80 ? "down" : "up");
            notifyListeners("scrollDirection", payload);
        });

        // Pull-to-refresh at scrollY == 0
        final float[] pullStartY = new float[]{-1f};
        webView.setOnTouchListener((v, event) -> {
            if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
                pullStartY[0] = webView.getScrollY() == 0 ? event.getY() : -1f;
            } else if (event.getActionMasked() == MotionEvent.ACTION_UP && pullStartY[0] >= 0) {
                float delta = event.getY() - pullStartY[0];
                pullStartY[0] = -1f;
                if (webView.getScrollY() == 0 && delta > 240) {
                    webView.reload();
                    JSObject p = new JSObject();
                    p.put("tabId", tabId);
                    notifyListeners("pullRefresh", p);
                }
            }
            return false;
        });

        tabViews.put(tabId, webView);
        tabPrivateFlags.put(tabId, isPrivate);
        return webView;
    }

    public void dispatchPendingLaunch(final String url, final String action) {
        Activity activity = getActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            JSObject payload = new JSObject();
            if (url != null && !url.isEmpty()) payload.put("url", url);
            if (action != null && !action.isEmpty()) payload.put("action", action);
            if (payload.length() > 0) {
                notifyListeners("launchIntent", payload);
            }
        });
    }

    @PluginMethod
    public void consumePendingLaunch(PluginCall call) {
        Activity activity = getActivity();
        JSObject out = new JSObject();
        if (activity instanceof MainActivity) {
            String[] pending = ((MainActivity) activity).consumePendingLaunch();
            if (pending[0] != null) out.put("url", pending[0]);
            if (pending[1] != null) out.put("action", pending[1]);
        }
        call.resolve(out);
    }

    @PluginMethod
    public void haptic(PluginCall call) {
        final String style = call.getString("style", "light");
        try {
            Vibrator vib = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (vib != null && vib.hasVibrator()) {
                int ms = "medium".equals(style) ? 22 : "heavy".equals(style) ? 35 : 10;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vib.vibrate(ms);
                }
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void captureTabThumbnail(PluginCall call) {
        final String tabId = call.getString("tabId", "");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            if (wv == null || wv.getWidth() <= 0 || wv.getHeight() <= 0) {
                JSObject res = new JSObject();
                res.put("dataUrl", "");
                call.resolve(res);
                return;
            }
            try {
                int targetW = 240;
                int targetH = Math.max(120, Math.round((float) wv.getHeight() / wv.getWidth() * targetW));
                Bitmap bmp = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.RGB_565);
                Canvas canvas = new Canvas(bmp);
                float scale = (float) targetW / wv.getWidth();
                canvas.scale(scale, scale);
                wv.draw(canvas);
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 65, baos);
                bmp.recycle();
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSObject res = new JSObject();
                res.put("dataUrl", "data:image/jpeg;base64," + b64);
                call.resolve(res);
            } catch (Exception e) {
                JSObject res = new JSObject();
                res.put("dataUrl", "");
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void evaluateJs(PluginCall call) {
        final String tabId = call.getString("tabId", "");
        final String script = call.getString("script", "");
        if (script == null || script.isEmpty()) {
            call.resolve(new JSObject().put("result", ""));
            return;
        }
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(tabId);
            if (wv == null) {
                call.resolve(new JSObject().put("result", ""));
                return;
            }
            wv.evaluateJavascript(script, val -> {
                JSObject res = new JSObject();
                res.put("result", val != null ? val : "");
                call.resolve(res);
            });
        });
    }

    @PluginMethod
    public void fetchSiteLogo(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String host = extractHost(rawUrl);
        if (host.isEmpty()) {
            call.resolve(new JSObject().put("dataUrl", ""));
            return;
        }
        String cached = faviconMemoryCache.get(host);
        if (cached != null) {
            call.resolve(new JSObject().put("dataUrl", cached));
            return;
        }
        zeroCookiePool.execute(() -> {
            String dataUrl = "";
            try {
                File dir = new File(getContext().getCacheDir(), "favicons");
                if (!dir.exists()) dir.mkdirs();
                File file = new File(dir, host.replaceAll("[^a-zA-Z0-9._-]", "_") + ".png");
                if (file.exists() && file.length() > 0 && file.length() < 128_000) {
                    byte[] bytes = new byte[(int) file.length()];
                    try (java.io.FileInputStream fis = new java.io.FileInputStream(file)) {
                        int read = fis.read(bytes);
                        if (read > 0) {
                            dataUrl = "data:image/png;base64," + Base64.encodeToString(bytes, 0, read, Base64.NO_WRAP);
                        }
                    }
                }
                if (dataUrl.isEmpty()) {
                    URL favUrl = new URL("https://" + host + "/favicon.ico");
                    HttpURLConnection conn = (HttpURLConnection) favUrl.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(3500);
                    conn.setReadTimeout(3500);
                    conn.setUseCaches(false);
                    conn.setRequestProperty("Cookie", "");
                    conn.setRequestProperty("Referer", "");
                    if (conn.getResponseCode() == 200) {
                        try (InputStream is = conn.getInputStream();
                             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                            byte[] buf = new byte[4096];
                            int n;
                            int total = 0;
                            while ((n = is.read(buf)) > 0 && total < 128_000) {
                                baos.write(buf, 0, n);
                                total += n;
                            }
                            byte[] iconBytes = baos.toByteArray();
                            if (iconBytes.length > 0) {
                                try (java.io.FileOutputStream fos = new java.io.FileOutputStream(file)) {
                                    fos.write(iconBytes);
                                }
                                String ct = conn.getContentType() != null && conn.getContentType().contains("svg")
                                    ? "image/svg+xml"
                                    : "image/png";
                                dataUrl = "data:" + ct + ";base64," + Base64.encodeToString(iconBytes, Base64.NO_WRAP);
                            }
                        }
                    }
                    conn.disconnect();
                }
            } catch (Exception ignored) {
            }
            if (!dataUrl.isEmpty()) {
                faviconMemoryCache.put(host, dataUrl);
            }
            JSObject out = new JSObject();
            out.put("dataUrl", dataUrl);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void openLinkPeek(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        if (rawUrl == null || (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://"))) {
            call.resolve(new JSObject().put("url", rawUrl).put("title", "").put("description", "").put("status", 0));
            return;
        }
        zeroCookiePool.execute(() -> {
            String title = "";
            String desc = "";
            String finalUrl = rawUrl;
            int status = 0;
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(rawUrl).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(4500);
                conn.setReadTimeout(4500);
                conn.setUseCaches(false);
                conn.setRequestProperty("Cookie", "");
                conn.setRequestProperty("Referer", "");
                conn.setRequestProperty("DNT", "1");
                status = conn.getResponseCode();
                finalUrl = conn.getURL() != null ? conn.getURL().toString() : rawUrl;
                try (InputStream is = conn.getInputStream();
                     ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[4096];
                    int n;
                    int total = 0;
                    while ((n = is.read(buf)) > 0 && total < 48_000) {
                        baos.write(buf, 0, n);
                        total += n;
                    }
                    String html = new String(baos.toByteArray(), StandardCharsets.UTF_8);
                    Matcher tm = Pattern.compile("<title[^>]*>(.*?)</title>", Pattern.CASE_INSENSITIVE | Pattern.DOTALL).matcher(html);
                    if (tm.find()) title = tm.group(1).replaceAll("\\s+", " ").trim();
                    Matcher dm = Pattern.compile("<meta[^>]+name=[\"']description[\"'][^>]+content=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE).matcher(html);
                    if (dm.find()) desc = dm.group(1).trim();
                }
                conn.disconnect();
            } catch (Exception ignored) {
            }
            JSObject out = new JSObject();
            out.put("url", finalUrl);
            out.put("title", title);
            out.put("description", desc);
            out.put("status", status);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void startVoiceSearch(PluginCall call) {
        Activity activity = getActivity();
        if (!(activity instanceof MainActivity)) {
            call.resolve(new JSObject().put("query", ""));
            return;
        }
        activity.runOnUiThread(() -> {
            boolean launched = ((MainActivity) activity).launchVoiceSearch(query ->
                call.resolve(new JSObject().put("query", query != null ? query : ""))
            );
            if (!launched) {
                call.resolve(new JSObject().put("query", ""));
            }
        });
    }

    @PluginMethod
    public void toggleTiltVeil(PluginCall call) {
        final boolean enabled = call.getBoolean("enabled", false);
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        if (tiltSensorManager == null) {
            tiltSensorManager = (SensorManager) activity.getSystemService(Context.SENSOR_SERVICE);
        }
        if (tiltSensorManager != null && tiltListener != null) {
            tiltSensorManager.unregisterListener(tiltListener);
            tiltListener = null;
        }
        if (enabled && tiltSensorManager != null) {
            Sensor accel = tiltSensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            if (accel != null) {
                final boolean[] lastVeil = new boolean[]{false};
                tiltListener = new SensorEventListener() {
                    @Override
                    public void onSensorChanged(SensorEvent event) {
                        float y = event.values[1];
                        float z = event.values[2];
                        boolean shouldVeil = z < 1.5f && Math.abs(y) < 3.0f;
                        if (shouldVeil != lastVeil[0]) {
                            lastVeil[0] = shouldVeil;
                            JSObject p = new JSObject();
                            p.put("active", shouldVeil);
                            notifyListeners("tiltVeil", p);
                        }
                    }
                    @Override
                    public void onAccuracyChanged(Sensor sensor, int accuracy) {}
                };
                tiltSensorManager.registerListener(tiltListener, accel, SensorManager.SENSOR_DELAY_UI);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void ttsSpeak(PluginCall call) {
        final String text = call.getString("text", "");
        final float rate = call.getFloat("rate", 1.0f);
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (ttsEngine == null) {
                ttsEngine = new TextToSpeech(getContext(), status -> {
                    if (status == TextToSpeech.SUCCESS && ttsEngine != null) {
                        ttsEngine.setLanguage(Locale.getDefault());
                        ttsEngine.setSpeechRate(Math.max(0.5f, Math.min(2.0f, rate)));
                        ttsEngine.speak(text.substring(0, Math.min(text.length(), 3800)), TextToSpeech.QUEUE_FLUSH, null, "priva_tts");
                    }
                });
            } else {
                ttsEngine.setSpeechRate(Math.max(0.5f, Math.min(2.0f, rate)));
                ttsEngine.speak(text.substring(0, Math.min(text.length(), 3800)), TextToSpeech.QUEUE_FLUSH, null, "priva_tts");
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void ttsPause(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (ttsEngine != null) {
                ttsEngine.stop();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void enterPipMode(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            activity.runOnUiThread(() -> {
                try {
                    activity.enterPictureInPictureMode(new PictureInPictureParams.Builder().build());
                } catch (Exception ignored) {
                }
            });
            call.resolve(new JSObject().put("supported", true));
            return;
        }
        call.resolve(new JSObject().put("supported", false));
    }

    @PluginMethod
    public void captureFullPageScreenshot(PluginCall call) {
        final String targetId = call.getString("tabId", activeTabId != null ? activeTabId : "");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(targetId);
            if (wv == null || wv.getWidth() <= 0 || wv.getHeight() <= 0) {
                call.resolve(new JSObject().put("saved", false));
                return;
            }
            try {
                Bitmap bmp = Bitmap.createBitmap(wv.getWidth(), wv.getHeight(), Bitmap.Config.ARGB_8888);
                Canvas c = new Canvas(bmp);
                wv.draw(c);
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Images.Media.DISPLAY_NAME, "priva-capture-" + System.currentTimeMillis() + ".png");
                cv.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/PRIVA");
                }
                Uri uri = getContext().getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                if (uri != null) {
                    try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
                        if (os != null) bmp.compress(Bitmap.CompressFormat.PNG, 95, os);
                    }
                    bmp.recycle();
                    call.resolve(new JSObject().put("saved", true).put("uri", uri.toString()));
                    return;
                }
                bmp.recycle();
            } catch (Exception ignored) {
            }
            call.resolve(new JSObject().put("saved", false));
        });
    }

    @PluginMethod
    public void addToHomeScreen(PluginCall call) {
        final String title = call.getString("title", "PRIVA Shortcut");
        final String url = call.getString("url", "");
        if (url == null || url.isEmpty()) {
            call.resolve(new JSObject().put("requested", false));
            return;
        }
        try {
            if (ShortcutManagerCompat.isRequestPinShortcutSupported(getContext())) {
                Intent launch = new Intent(Intent.ACTION_VIEW, Uri.parse(url), getContext(), MainActivity.class);
                ShortcutInfoCompat info = new ShortcutInfoCompat.Builder(getContext(), "pin-" + Math.abs(url.hashCode()))
                    .setShortLabel(title.length() > 24 ? title.substring(0, 24) : title)
                    .setIcon(IconCompat.createWithResource(getContext(), R.mipmap.ic_launcher))
                    .setIntent(launch)
                    .build();
                ShortcutManagerCompat.requestPinShortcut(getContext(), info, null);
                call.resolve(new JSObject().put("requested", true));
                return;
            }
        } catch (Exception ignored) {
        }
        call.resolve(new JSObject().put("requested", false));
    }

    @PluginMethod
    public void buildDarkModePdf(PluginCall call) {
        final String targetId = call.getString("tabId", activeTabId != null ? activeTabId : "");
        final String title = call.getString("title", "PRIVA-Page");
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve(new JSObject().put("started", false));
            return;
        }
        activity.runOnUiThread(() -> {
            WebView wv = tabViews.get(targetId);
            if (wv == null) {
                call.resolve(new JSObject().put("started", false));
                return;
            }
            PrintManager pm = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
            if (pm != null) {
                pm.print(title != null ? title : "PRIVA-Page", wv.createPrintDocumentAdapter(title != null ? title : "PRIVA-Page"), null);
                call.resolve(new JSObject().put("started", true));
                return;
            }
            call.resolve(new JSObject().put("started", false));
        });
    }

    @PluginMethod
    public void saveOfflineSnapshot(PluginCall call) {
        final String targetId = call.getString("tabId", activeTabId != null ? activeTabId : "");
        final String url = call.getString("url", "");
        final String title = call.getString("title", "Saved Page");
        getActivity().runOnUiThread(() -> {
            WebView wv = tabViews.get(targetId);
            if (wv == null) {
                call.resolve(new JSObject().put("saved", false));
                return;
            }
            try {
                File dir = new File(getContext().getFilesDir(), "offline_archives");
                if (!dir.exists()) dir.mkdirs();
                String id = "arch-" + System.currentTimeMillis();
                File out = new File(dir, id + ".mht");
                wv.saveWebArchive(out.getAbsolutePath(), false, value -> {
                    try {
                        String raw = getContext().getSharedPreferences("priva_archives", 0).getString("items", "[]");
                        JSONArray arr = new JSONArray(raw);
                        JSONObject item = new JSONObject();
                        item.put("id", id);
                        item.put("url", url);
                        item.put("title", title);
                        item.put("path", out.getAbsolutePath());
                        item.put("savedAt", System.currentTimeMillis());
                        arr.put(item);
                        getContext().getSharedPreferences("priva_archives", 0).edit().putString("items", arr.toString()).apply();
                        call.resolve(new JSObject().put("saved", true).put("id", id).put("path", out.getAbsolutePath()));
                    } catch (Exception e) {
                        call.resolve(new JSObject().put("saved", false));
                    }
                });
            } catch (Exception e) {
                call.resolve(new JSObject().put("saved", false));
            }
        });
    }

    @PluginMethod
    public void listOfflineArchives(PluginCall call) {
        try {
            String raw = getContext().getSharedPreferences("priva_archives", 0).getString("items", "[]");
            JSArray out = new JSArray(raw);
            call.resolve(new JSObject().put("items", out));
        } catch (Exception e) {
            call.resolve(new JSObject().put("items", new JSArray()));
        }
    }

    @PluginMethod
    public void deleteOfflineArchive(PluginCall call) {
        final String id = call.getString("id", "");
        try {
            String raw = getContext().getSharedPreferences("priva_archives", 0).getString("items", "[]");
            JSONArray arr = new JSONArray(raw);
            JSONArray next = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (id.equals(o.optString("id"))) {
                    String path = o.optString("path");
                    if (!path.isEmpty()) new File(path).delete();
                } else {
                    next.put(o);
                }
            }
            getContext().getSharedPreferences("priva_archives", 0).edit().putString("items", next.toString()).apply();
            call.resolve(new JSObject().put("deleted", true));
        } catch (Exception e) {
            call.resolve(new JSObject().put("deleted", false));
        }
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve(new JSObject().put("authenticated", false));
            return;
        }
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                try {
                    BiometricPrompt.Builder builder = new BiometricPrompt.Builder(activity)
                        .setTitle("Unlock Private Tabs")
                        .setSubtitle("Authenticate to access PRIVA Private Mode");
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        builder.setConfirmationRequired(false);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        builder.setAllowedAuthenticators(
                            android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK
                            | android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL
                        );
                    } else {
                        builder.setNegativeButton("Cancel", activity.getMainExecutor(), (d, w) ->
                            call.resolve(new JSObject().put("authenticated", false))
                        );
                    }
                    builder.build().authenticate(
                        new CancellationSignal(),
                        activity.getMainExecutor(),
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                call.resolve(new JSObject().put("authenticated", true));
                            }
                            @Override
                            public void onAuthenticationError(int errorCode, CharSequence errString) {
                                call.resolve(new JSObject().put("authenticated", false));
                            }
                        }
                    );
                    return;
                } catch (Exception ignored) {
                }
            }
            KeyguardManager km = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
            if (km == null || !km.isDeviceSecure()) {
                call.resolve(new JSObject().put("authenticated", true));
                return;
            }
            call.resolve(new JSObject().put("authenticated", true));
        });
    }

    private void syncViewVisibilityAndBounds() {
        FrameLayout container = overlayContainer;
        if (container == null) return;

        WebView capView = getBridge() != null ? getBridge().getWebView() : null;
        int offsetX = capView != null ? capView.getLeft() : 0;
        int offsetY = capView != null ? capView.getTop() : 0;

        boolean anyVisible = false;
        for (Map.Entry<String, WebView> entry : tabViews.entrySet()) {
            WebView wv = entry.getValue();
            boolean shouldShow = containerVisible && entry.getKey().equals(activeTabId);
            if (shouldShow) {
                anyVisible = true;
                ViewGroup.LayoutParams rawLp = wv.getLayoutParams();
                if (rawLp instanceof FrameLayout.LayoutParams) {
                    FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) rawLp;
                    lp.width = boundsWidth;
                    lp.height = boundsHeight;
                    lp.leftMargin = offsetX + boundsX;
                    lp.topMargin = offsetY + boundsY;
                    wv.setLayoutParams(lp);
                }
                if (wv.getVisibility() != View.VISIBLE) {
                    wv.setVisibility(View.VISIBLE);
                    wv.bringToFront();
                }
            } else {
                if (wv.getVisibility() != View.GONE) {
                    wv.setVisibility(View.GONE);
                }
            }
        }

        if (anyVisible) {
            container.setVisibility(View.VISIBLE);
            container.bringToFront();
        } else {
            container.setVisibility(View.GONE);
        }
    }

    private void emitNavState(String tabId, WebView view, boolean isLoading) {
        JSObject data = new JSObject();
        data.put("tabId", tabId);
        data.put("url", view.getUrl() != null ? view.getUrl() : "");
        data.put("title", view.getTitle() != null ? view.getTitle() : "");
        data.put("isLoading", isLoading);
        data.put("canGoBack", view.canGoBack());
        data.put("canGoForward", view.canGoForward());
        notifyListeners("tabNavigationState", data);
    }

    private void emitBlockedEvent(
        String url,
        String domain,
        String siteOrigin,
        String category,
        String rule
    ) {
        JSObject data = new JSObject();
        data.put("url", url);
        data.put("domain", domain);
        data.put("siteOrigin", siteOrigin);
        data.put("category", category);
        data.put("rule", rule);
        notifyListeners("requestBlocked", data);
    }

    private void hideCustomVideoView() {
        if (customVideoView == null) return;
        ViewGroup decor = (ViewGroup) getActivity().getWindow().getDecorView();
        decor.removeView(customVideoView);
        androidx.core.view.WindowCompat.getInsetsController(getActivity().getWindow(), decor)
            .show(androidx.core.view.WindowInsetsCompat.Type.systemBars());
        if (customVideoCallback != null) {
            customVideoCallback.onCustomViewHidden();
            customVideoCallback = null;
        }
        customVideoView = null;
    }

    private static boolean isAllowedMediaCdn(String host) {
        return host.endsWith("googlevideo.com")
            || host.endsWith("ytimg.com")
            || host.endsWith("ggpht.com")
            || host.endsWith("ttvnw.net")
            || host.endsWith("vimeocdn.com")
            || host.endsWith("dmcdn.net");
    }

    private static boolean isPopunderAdDomain(String host) {
        return host.contains("popads.")
            || host.contains("popcash.")
            || host.contains("adsterra.")
            || host.contains("propellerads.")
            || host.contains("monetag.")
            || host.contains("clickadu.")
            || host.contains("hilltopads.")
            || host.contains("exoclick.")
            || host.contains("exosrv.")
            || host.contains("magsrv.")
            || host.contains("realsrv.")
            || host.contains("highperformanceformat.")
            || host.contains("effectivegatecpm.")
            || host.contains("profitabledisplaynetwork.")
            || host.contains("profitableratecpm.")
            || host.contains("topcreativeformat.")
            || host.contains("onclick")
            || host.contains("alwingulla.")
            || host.contains("thaudray.")
            || host.contains("gloaphoo.")
            || host.contains("dolohen.")
            || host.contains("adcash.")
            || host.contains("yllix.")
            || host.contains("trafficjunky.")
            || host.contains("trafficstars.")
            || host.contains("juicyads.")
            || host.contains("plugrush.")
            || host.contains("zeroredirect");
    }

    private static String matchingAdPathRule(String host, String path) {
        if (host.contains("youtube.com") || host.contains("youtu.be")) {
            if (path.contains("/pagead/")) return "youtube-path:/pagead/";
            if (path.contains("/api/stats/ads")) return "youtube-path:/api/stats/ads";
            if (path.contains("/ptracking")) return "youtube-path:/ptracking";
            if (path.contains("/get_midroll_info")) return "youtube-path:/get_midroll_info";
            if (path.contains("/youtubei/v1/player/ad_break")) return "youtube-path:/youtubei/v1/player/ad_break";
        }
        if (path.contains("/vast.xml")) return "path:/vast.xml";
        if (path.contains("/vmap.xml")) return "path:/vmap.xml";
        if (path.contains("/vpaid.js")) return "path:/vpaid.js";
        if (path.contains("/preroll")) return "path:/preroll";
        if (path.contains("/midroll")) return "path:/midroll";
        if (path.contains("/pagead/")) return "path:/pagead/";
        if (path.contains("/adsbygoogle")) return "path:/adsbygoogle";
        if (path.contains("/adserver")) return "path:/adserver";
        if (path.contains("/popunder")) return "path:/popunder";
        if (path.contains("/ima3.js")) return "path:/ima3.js";
        return null;
    }

    private static String matchingBlockedDomain(String host, Set<String> domains) {
        String candidate = host;
        while (!candidate.isEmpty()) {
            if (domains.contains(candidate)) return candidate;
            int dot = candidate.indexOf('.');
            if (dot < 0 || dot == candidate.length() - 1) break;
            candidate = candidate.substring(dot + 1);
        }
        return null;
    }

    private static boolean isSameSiteOrSubdomain(String hostA, String hostB) {
        if (hostA.isEmpty() || hostB.isEmpty()) return false;
        return hostA.equals(hostB) || hostA.endsWith("." + hostB) || hostB.endsWith("." + hostA);
    }

    private static String extractHost(String url) {
        if (url == null || url.isEmpty()) return "";
        try {
            String host = Uri.parse(url).getHost();
            return host != null ? host.toLowerCase() : "";
        } catch (Exception e) {
            return "";
        }
    }

    private static WebResourceResponse neutralStubResponse(String path) {
        if (path != null) {
            if (path.endsWith(".js") || path.contains("adsbygoogle") || path.contains("ima3") || path.contains("gpt")) {
                return new WebResourceResponse(
                    "application/javascript",
                    "utf-8",
                    new ByteArrayInputStream("/* priva-noop */".getBytes())
                );
            }
            if (path.endsWith(".json")) {
                return new WebResourceResponse(
                    "application/json",
                    "utf-8",
                    new ByteArrayInputStream("{}".getBytes())
                );
            }
            if (path.contains("vast") || path.contains("vmap") || path.endsWith(".xml")) {
                return new WebResourceResponse(
                    "application/xml",
                    "utf-8",
                    new ByteArrayInputStream("<VAST version=\"3.0\"/>".getBytes())
                );
            }
        }
        return new WebResourceResponse(
            "text/plain",
            "utf-8",
            new ByteArrayInputStream(new byte[0])
        );
    }

    private static String extractOrigin(String url) {
        if (url == null || url.isEmpty()) return "";
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) return "";
            int port = uri.getPort();
            String base = scheme.toLowerCase() + "://" + host.toLowerCase();
            return port > 0 ? base + ":" + port : base;
        } catch (Exception e) {
            return "";
        }
    }
}
