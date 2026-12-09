package com.dennis.nightcap;

import android.view.WindowManager;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Overrides the brightness of the app's own window only (no system setting
 * changes, no permission needed). Android drops the override automatically
 * once the app leaves the foreground.
 */
@CapacitorPlugin(name = "ScreenBrightness")
public class ScreenBrightnessPlugin extends Plugin {

    @PluginMethod
    public void set(PluginCall call) {
        float value = call.getFloat("value", -1f);
        getActivity().runOnUiThread(() -> {
            WindowManager.LayoutParams lp = getActivity().getWindow().getAttributes();
            lp.screenBrightness = value < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : value;
            getActivity().getWindow().setAttributes(lp);
            call.resolve();
        });
    }
}
