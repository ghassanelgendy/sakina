package app.sakina.quran;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Keeps the list of upcoming prayers on disk and arms one alarm at a time: each alarm posts its
 * notification and arms the next. The web layer only hands over the list; everything after that
 * works with the app closed, after a reboot and after an update.
 */
final class AthanScheduler {

    static final String ACTION_FIRE = "app.sakina.quran.ATHAN_FIRE";
    static final String ACTION_STOP = "app.sakina.quran.ATHAN_STOP";
    static final String EXTRA_ROUTE = "route";

    static final String CHANNEL_FULL = "athan_full_v2";
    static final String CHANNEL_SHORT = "athan_short_v2";

    private static final String TAG = "Athan";
    private static final String PREFS = "athan";
    private static final String KEY_ITEMS = "items";
    private static final String KEY_LAST_FIRED = "lastFired";
    private static final int NOTIFICATION_ID = 7001;
    private static final int REQUEST_FIRE = 7002;
    private static final int REQUEST_STOP = 7003;
    private static final int REQUEST_OPEN = 7004;

    /** A prayer that is older than this when we wake up (phone was off) is skipped, not replayed. */
    private static final long LATE_LIMIT_MS = 15 * 60 * 1000L;
    /** The web layer leaves out prayers this close to now, so the old list still has to announce them. */
    private static final long HANDOVER_MS = 10 * 1000L;
    /** The notification clears itself once the prayer is no longer news. */
    private static final long VISIBLE_MS = 45 * 60 * 1000L;

    private AthanScheduler() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /**
     * Android may deliver an alarm minutes late. Opening the app in that gap brings a list that starts
     * after the prayer, so anything due and not yet announced is carried over instead of being lost.
     */
    static synchronized void replace(Context context, JSONArray items) {
        long now = System.currentTimeMillis();
        long lastFired = lastFired(context, now);
        JSONArray old = load(context);
        for (int i = 0; i < old.length(); i++) {
            JSONObject item = old.optJSONObject(i);
            if (item == null) continue;
            long at = item.optLong("at");
            if (at > lastFired && now - at <= LATE_LIMIT_MS && at <= now + HANDOVER_MS && !contains(items, at)) {
                items.put(item);
            }
        }
        prefs(context).edit().putString(KEY_ITEMS, items.toString()).commit();
        onAlarm(context);
    }

    private static boolean contains(JSONArray items, long at) {
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && item.optLong("at") == at) return true;
        }
        return false;
    }

    /** A mark left in the future by a clock that was wrong must not silence the prayers until then. */
    private static long lastFired(Context context, long now) {
        long lastFired = prefs(context).getLong(KEY_LAST_FIRED, 0);
        return lastFired > now + LATE_LIMIT_MS ? 0 : lastFired;
    }

    static synchronized void clear(Context context) {
        prefs(context).edit().remove(KEY_ITEMS).commit();
        alarmManager(context).cancel(firePendingIntent(context));
    }

    /** Posts whatever is due now, then arms the following prayer. */
    static synchronized void onAlarm(Context context) {
        long now = System.currentTimeMillis();
        long lastFired = lastFired(context, now);
        JSONObject due = null;
        JSONArray items = load(context);
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            long at = item.optLong("at");
            if (at > lastFired && at <= now && now - at <= LATE_LIMIT_MS) due = item;
        }
        if (due != null) {
            prefs(context).edit().putLong(KEY_LAST_FIRED, due.optLong("at")).commit();
            show(context, due);
        }
        armNext(context);
    }

    static synchronized void armNext(Context context) {
        AlarmManager alarms = alarmManager(context);
        PendingIntent fire = firePendingIntent(context);
        JSONObject next = next(context);
        if (next == null) {
            alarms.cancel(fire);
            return;
        }
        long at = next.optLong("at");
        try {
            if (canExact(context)) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
                return;
            }
        } catch (SecurityException e) {
            Log.w(TAG, "Exact alarm refused, using an approximate one", e);
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
    }

    static JSONObject next(Context context) {
        long now = System.currentTimeMillis();
        JSONObject best = null;
        JSONArray items = load(context);
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null || item.optLong("at") <= now) continue;
            if (best == null || item.optLong("at") < best.optLong("at")) best = item;
        }
        return best;
    }

    static boolean canExact(Context context) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager(context).canScheduleExactAlarms();
    }

    static void show(Context context, JSONObject item) {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!manager.areNotificationsEnabled()) return;
        ensureChannels(context);

        boolean full = "full".equals(item.optString("mode"));
        Intent open = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_ROUTE, "athan");
        PendingIntent openIntent = PendingIntent.getActivity(
            context, REQUEST_OPEN, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, full ? CHANNEL_FULL : CHANNEL_SHORT)
            .setSmallIcon(R.drawable.ic_stat_sakina)
            .setColor(Color.parseColor("#14664E"))
            .setContentTitle(item.optString("title"))
            .setContentText(item.optString("body"))
            .setCategory(full ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setWhen(item.optLong("at", System.currentTimeMillis()))
            .setShowWhen(true)
            .setTimeoutAfter(VISIBLE_MS)
            .setAutoCancel(true)
            .setContentIntent(openIntent);
        if (full) {
            Intent stop = new Intent(context, AthanReceiver.class).setAction(ACTION_STOP);
            builder.addAction(0, context.getString(R.string.athan_stop), PendingIntent.getBroadcast(
                context, REQUEST_STOP, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        try {
            // Cancel first so a second athan always alerts instead of silently updating the first.
            manager.cancel(NOTIFICATION_ID);
            Notification notification = builder.build();
            manager.notify(NOTIFICATION_ID, notification);
        } catch (SecurityException e) {
            Log.w(TAG, "Notification permission was withdrawn", e);
        }
    }

    /** The channel owns the sound, so removing the notification also stops the athan. */
    static void dismiss(Context context) {
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
    }

    static void ensureChannels(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        // v1 channels stored the sound by numeric resource id, which changes between builds.
        manager.deleteNotificationChannel("sakina_athan_full_v1");
        manager.deleteNotificationChannel("sakina_athan_short_v1");

        manager.createNotificationChannel(channel(context, CHANNEL_FULL, R.string.athan_channel_full,
            R.string.athan_channel_full_description, "athan_makkah", AudioAttributes.USAGE_ALARM));
        manager.createNotificationChannel(channel(context, CHANNEL_SHORT, R.string.athan_channel_short,
            R.string.athan_channel_short_description, "athan_takbeer", AudioAttributes.USAGE_NOTIFICATION));
    }

    private static NotificationChannel channel(Context context, String id, int name, int description, String sound, int usage) {
        NotificationChannel channel = new NotificationChannel(id, context.getString(name), NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(context.getString(description));
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setSound(
            Uri.parse("android.resource://" + context.getPackageName() + "/raw/" + sound),
            new AudioAttributes.Builder().setUsage(usage).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        return channel;
    }

    private static JSONArray load(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY_ITEMS, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static AlarmManager alarmManager(Context context) {
        return context.getSystemService(AlarmManager.class);
    }

    private static PendingIntent firePendingIntent(Context context) {
        Intent intent = new Intent(context, AthanReceiver.class).setAction(ACTION_FIRE);
        return PendingIntent.getBroadcast(
            context, REQUEST_FIRE, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
