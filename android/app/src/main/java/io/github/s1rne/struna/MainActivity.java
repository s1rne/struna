package io.github.s1rne.struna;

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativePlugin.class);
        registerPlugin(AdsPlugin.class);
        super.onCreate(savedInstanceState);
        // Во время игры руки заняты: экран не должен гаснуть.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
