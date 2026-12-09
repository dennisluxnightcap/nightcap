package com.dennis.nightcap;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opt-in "silence my phone": turns on Do Not Disturb (priority mode, so the
 * user's own DND exceptions -- alarms, favourite contacts, repeat callers --
 * still come through). It stays on until the user switches it off themselves;
 * Nightcap never schedules or changes it afterwards.
 */
@CapacitorPlugin(name = "DoNotDisturb")
public class DoNotDisturbPlugin extends Plugin {

    private NotificationManager nm() {
        return (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
    }

    @PluginMethod
    public void status(PluginCall call) {
        NotificationManager nm = nm();
        JSObject ret = new JSObject();
        ret.put("access", nm.isNotificationPolicyAccessGranted());
        ret.put("dndOn", nm.getCurrentInterruptionFilter() != NotificationManager.INTERRUPTION_FILTER_ALL);
        call.resolve(ret);
    }

    @PluginMethod
    public void openAccessSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void enable(PluginCall call) {
        NotificationManager nm = nm();
        JSObject ret = new JSObject();
        if (!nm.isNotificationPolicyAccessGranted()) {
            ret.put("result", "no-access");
        } else if (nm.getCurrentInterruptionFilter() != NotificationManager.INTERRUPTION_FILTER_ALL) {
            // Already in some DND mode the user chose -- leave it exactly as is.
            ret.put("result", "already-on");
        } else {
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
            ret.put("result", "enabled");
        }
        call.resolve(ret);
    }
}
