package com.dennis.nightcap;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(ScreenTimePlugin.class);
        registerPlugin(StepCountPlugin.class);
        registerPlugin(CalendarPlugin.class);
        registerPlugin(ScreenBrightnessPlugin.class);
        registerPlugin(DoNotDisturbPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
