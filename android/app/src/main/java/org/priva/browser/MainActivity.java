package org.priva.browser;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrivaBrowserPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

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
}
