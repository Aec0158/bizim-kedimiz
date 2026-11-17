package com.bizimkedimiz.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SecureMediaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
