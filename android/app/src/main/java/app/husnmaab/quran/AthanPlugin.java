package app.husnmaab.quran;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "Athan",
    permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class AthanPlugin extends Plugin {

    @Override
    public void load() {
        AthanScheduler.ensureChannels(getContext());
        // The launch intent reaches handleOnNewIntent too: BridgeActivity forwards it once loaded.
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String route = intent == null ? null : intent.getStringExtra(AthanScheduler.EXTRA_ROUTE);
        if (route == null) return;
        intent.removeExtra(AthanScheduler.EXTRA_ROUTE);
        notifyListeners("open", new JSObject().put("route", route), true);
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null) {
            call.reject("items is required");
            return;
        }
        AthanScheduler.replace(getContext(), items);
        call.resolve(status());
    }

    @PluginMethod
    public void clear(PluginCall call) {
        AthanScheduler.clear(getContext());
        call.resolve(status());
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    /** Posts a real notification right now, through the same path a prayer uses. */
    @PluginMethod
    public void test(PluginCall call) {
        AthanScheduler.show(getContext(), call.getData());
        call.resolve(status());
    }

    @PluginMethod
    public void dismiss(PluginCall call) {
        AthanScheduler.dismiss(getContext());
        call.resolve();
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "onNotificationsAnswered");
        } else {
            call.resolve(status());
        }
    }

    @PermissionCallback
    private void onNotificationsAnswered(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        startActivityForResult(call,
            new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()),
            "onSettingsClosed");
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || AthanScheduler.canExact(getContext())) {
            call.resolve(status());
            return;
        }
        startActivityForResult(call,
            new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName())),
            "onSettingsClosed");
    }

    @ActivityCallback
    private void onSettingsClosed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        AthanScheduler.armNext(getContext());
        call.resolve(status());
    }

    private JSObject status() {
        NotificationManager manager = getContext().getSystemService(NotificationManager.class);
        NotificationChannel full = manager.getNotificationChannel(AthanScheduler.CHANNEL_FULL);
        JSObject out = new JSObject();
        out.put("notifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        out.put("exact", AthanScheduler.canExact(getContext()));
        out.put("channelMuted", full != null && full.getImportance() == NotificationManager.IMPORTANCE_NONE);
        JSONObject next = AthanScheduler.next(getContext());
        if (next != null) out.put("nextAt", next.optLong("at"));
        return out;
    }
}
