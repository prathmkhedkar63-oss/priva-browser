package org.priva.browser;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int REQ_STARTUP_PERMISSIONS = 4101;
    private View rootView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private ActivityResultLauncher<Intent> webFileChooserLauncher;
    private String pendingLaunchUrl;
    private String pendingLaunchAction;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrivaBrowserPlugin.class);
        super.onCreate(savedInstanceState);

        webFileChooserLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (pendingFileCallback == null) return;
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(
                    result.getResultCode(),
                    result.getData()
                );
                pendingFileCallback.onReceiveValue(results);
                pendingFileCallback = null;
            }
        );

        final int bgColor = Color.parseColor("#09090B");
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(bgColor),
            SystemBarStyle.dark(bgColor)
        );

        // Apply exact system bar, display cutout, and soft keyboard (IME) insets
        // so content never slides under the status bar, notification shade, or bottom nav bar.
        rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            rootView.setBackgroundColor(bgColor);
            ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootView);
        }
        setSystemBarTheme(true);
        requestStartupPermissionsIfNeeded();
        handleIncomingIntent(getIntent(), false);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getPlugin("PrivaBrowser") != null) {
                    PrivaBrowserPlugin plugin = (PrivaBrowserPlugin) getBridge()
                        .getPlugin("PrivaBrowser")
                        .getInstance();
                    if (plugin != null && plugin.handleHardwareBackPressed()) {
                        return;
                    }
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    public void setSystemBarTheme(boolean dark) {
        if (rootView != null) {
            rootView.setBackgroundColor(Color.parseColor(dark ? "#09090B" : "#FAFAFA"));
        }
        WindowInsetsControllerCompat controller =
            new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(!dark);
        controller.setAppearanceLightNavigationBars(!dark);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent, true);
    }

    private void handleIncomingIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null) return;
        String action = intent.getAction();
        String shortcutAction = intent.getStringExtra("priva_action");
        String viewUrl = null;
        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            viewUrl = intent.getDataString();
        }
        if (shortcutAction != null && !shortcutAction.isEmpty()) {
            pendingLaunchAction = shortcutAction;
        }
        if (viewUrl != null && !viewUrl.isEmpty()) {
            pendingLaunchUrl = viewUrl;
        }
        if (dispatchImmediately && getBridge() != null && getBridge().getPlugin("PrivaBrowser") != null) {
            PrivaBrowserPlugin plugin = (PrivaBrowserPlugin) getBridge()
                .getPlugin("PrivaBrowser")
                .getInstance();
            if (plugin != null) {
                plugin.dispatchPendingLaunch(pendingLaunchUrl, pendingLaunchAction);
                pendingLaunchUrl = null;
                pendingLaunchAction = null;
            }
        }
    }

    public String[] consumePendingLaunch() {
        String[] out = new String[]{ pendingLaunchUrl, pendingLaunchAction };
        pendingLaunchUrl = null;
        pendingLaunchAction = null;
        return out;
    }

    public boolean launchWebFileChooser(Intent intent, ValueCallback<Uri[]> callback) {
        if (pendingFileCallback != null) {
            pendingFileCallback.onReceiveValue(null);
            pendingFileCallback = null;
        }
        pendingFileCallback = callback;
        try {
            webFileChooserLauncher.launch(intent);
            return true;
        } catch (Exception e) {
            pendingFileCallback = null;
            return false;
        }
    }

    private void requestStartupPermissionsIfNeeded() {
        SharedPreferences prefs = getSharedPreferences("priva_prefs", MODE_PRIVATE);
        if (prefs.getBoolean("startup_permissions_asked_v1", false)) {
            return;
        }
        List<String> needed = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_IMAGES)
                != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_MEDIA_IMAGES);
            }
        } else if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE)
            != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        prefs.edit().putBoolean("startup_permissions_asked_v1", true).apply();
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                needed.toArray(new String[0]),
                REQ_STARTUP_PERMISSIONS
            );
        }
    }
}
