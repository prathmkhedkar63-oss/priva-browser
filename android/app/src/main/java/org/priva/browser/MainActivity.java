package org.priva.browser;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private View rootView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrivaBrowserPlugin.class);
        super.onCreate(savedInstanceState);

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
                        | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootView);
        }
        setSystemBarTheme(true);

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
}
