package com.dennis.nightcap;

import android.Manifest;
import android.app.AlarmManager;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.Settings;
import android.text.format.DateFormat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.Calendar;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.TimeZone;

/**
 * Reads the events on one day from the phone's shared calendar (everything
 * Google Calendar, Samsung Calendar, Outlook-with-sync etc. write to), on
 * device only. Returns the day's all-day events and its timed events in order.
 */
@CapacitorPlugin(
    name = "TomorrowCalendar",
    permissions = { @Permission(strings = { Manifest.permission.READ_CALENDAR }, alias = "calendar") }
)
public class CalendarPlugin extends Plugin {

    private static final long DAY_MS = 24L * 60 * 60 * 1000;

    @PluginMethod
    public void checkPermission(PluginCall call) {
        resolveState(call);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        PermissionState state = getPermissionState("calendar");
        if (state == PermissionState.GRANTED) {
            resolveState(call);
        } else if (state == PermissionState.DENIED) {
            // "Don't ask again" was chosen: the system won't show the prompt,
            // so send the user to the app's settings page instead.
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getContext().getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            resolveState(call);
        } else {
            requestPermissionForAlias("calendar", call, "permissionCallback");
        }
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        resolveState(call);
    }

    private void resolveState(PluginCall call) {
        JSObject result = new JSObject();
        result.put("state", getPermissionState("calendar").toString());
        call.resolve(result);
    }

    /** date: "YYYY-MM-DD" (the day to read, in the user's local calendar). */
    @PluginMethod
    public void getDay(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("Calendar permission not granted");
            return;
        }
        String date = call.getString("date");
        if (date == null || !date.matches("\\d{4}-\\d{2}-\\d{2}")) {
            call.reject("Invalid date");
            return;
        }
        int y = Integer.parseInt(date.substring(0, 4));
        int m = Integer.parseInt(date.substring(5, 7)) - 1;
        int d = Integer.parseInt(date.substring(8, 10));

        // Timed events are stored as real moments, so compare in local time.
        long localStart = midnight(TimeZone.getDefault(), y, m, d);
        long localEnd = midnight(TimeZone.getDefault(), y, m, d + 1);
        // All-day events are stored at UTC midnight regardless of the user's
        // time zone; comparing them in local time would put birthdays on the
        // wrong day west of UTC. So match them by their UTC date instead.
        long utcStart = midnight(TimeZone.getTimeZone("UTC"), y, m, d);

        long queryStart = Math.min(localStart, utcStart) - DAY_MS;
        long queryEnd = Math.max(localEnd, utcStart + DAY_MS) + DAY_MS;
        Uri.Builder uri = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(uri, queryStart);
        ContentUris.appendId(uri, queryEnd);

        String[] projection = {
            CalendarContract.Instances.TITLE,
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
        };
        // Only calendars shown in the user's calendar app; skip declined and
        // cancelled events.
        String selection = CalendarContract.Instances.VISIBLE + " = 1 AND ("
            + CalendarContract.Instances.SELF_ATTENDEE_STATUS + " IS NULL OR "
            + CalendarContract.Instances.SELF_ATTENDEE_STATUS + " != "
            + CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED + ") AND ("
            + CalendarContract.Instances.STATUS + " IS NULL OR "
            + CalendarContract.Instances.STATUS + " != "
            + CalendarContract.Events.STATUS_CANCELED + ")";

        Set<String> allDay = new LinkedHashSet<>();
        JSArray timed = new JSArray(); // in start order (query is sorted by BEGIN)
        java.text.DateFormat timeFormat = DateFormat.getTimeFormat(getContext()); // phone's 12/24h setting

        try (Cursor c = getContext().getContentResolver().query(
                uri.build(), projection, selection, null,
                CalendarContract.Instances.BEGIN + " ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    String title = c.getString(0);
                    if (title == null || title.trim().isEmpty()) title = "Event";
                    title = title.trim();
                    long begin = c.getLong(1);
                    long end = c.getLong(2);
                    boolean isAllDay = c.getInt(3) == 1;
                    if (isAllDay) {
                        // Covers multi-day all-day events that span this day too.
                        if (begin <= utcStart && end > utcStart) allDay.add(title);
                    } else if (begin >= localStart && begin < localEnd) {
                        JSObject event = new JSObject();
                        event.put("title", title);
                        event.put("time", timeFormat.format(new java.util.Date(begin)));
                        event.put("begin", begin);
                        timed.put(event);
                    }
                }
            }
        } catch (SecurityException e) {
            call.reject("Calendar permission not granted");
            return;
        }

        JSObject result = new JSObject();
        JSArray allDayArr = new JSArray();
        for (String t : allDay) allDayArr.put(t);
        result.put("allDay", allDayArr);
        result.put("timed", timed);
        call.resolve(result);
    }

    /**
     * The next alarm the user has set in their clock app. Needs no permission.
     * Resolves { known: true, time: epochMs, label: "7:15" }, { known: true,
     * time: null } when nothing is set, or { known: false } when the next
     * "alarm clock" belongs to some other app -- e.g. Samsung's calendar
     * provider registers event reminders this way -- which also hides any
     * real alarm behind it, so the app shouldn't claim either way.
     */
    @PluginMethod
    public void getNextAlarm(PluginCall call) {
        JSObject result = new JSObject();
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        AlarmManager.AlarmClockInfo next = am != null ? am.getNextAlarmClock() : null;
        if (next == null) {
            result.put("known", true);
            result.put("time", JSObject.NULL);
        } else if (!isClockApp(next)) {
            result.put("known", false);
        } else {
            result.put("known", true);
            long t = next.getTriggerTime();
            result.put("time", t);
            result.put("label", DateFormat.getTimeFormat(getContext()).format(new java.util.Date(t)));
        }
        call.resolve(result);
    }

    // Clock / alarm / sleep-alarm apps across makers: com.sec.android.app.clockpackage,
    // com.google.android.deskclock, com.android.deskclock, com.coloros.alarmclock,
    // com.urbandroid.sleep, ...
    private static boolean isClockApp(AlarmManager.AlarmClockInfo info) {
        android.app.PendingIntent show = info.getShowIntent();
        String pkg = show != null ? show.getCreatorPackage() : null;
        if (pkg == null) return false;
        String p = pkg.toLowerCase();
        return p.contains("clock") || p.contains("alarm") || p.contains("sleep");
    }

    private static long midnight(TimeZone zone, int y, int m, int d) {
        Calendar cal = Calendar.getInstance(zone);
        cal.clear();
        cal.set(y, m, d, 0, 0, 0);
        return cal.getTimeInMillis();
    }
}
