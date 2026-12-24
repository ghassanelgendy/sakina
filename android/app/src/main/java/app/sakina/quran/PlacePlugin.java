package app.sakina.quran;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Where the phone is, for prayer times. A rough position is enough, so any provider's answer will do,
 * and it works on phones without Google services. Rejects with DENIED, OFF or UNAVAILABLE.
 */
@CapacitorPlugin(
    name = "Place",
    permissions = @Permission(
        alias = "location",
        strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }
    )
)
public class PlacePlugin extends Plugin {

    private static final long FRESH_MS = TimeUnit.MINUTES.toMillis(30);
    private static final long USABLE_MS = TimeUnit.DAYS.toMillis(1);
    private static final long TIMEOUT_MS = 25_000;

    @PluginMethod
    public void locate(PluginCall call) {
        if (allowed()) find(call);
        else requestPermissionForAlias("location", call, "onAnswered");
    }

    @PermissionCallback
    private void onAnswered(PluginCall call) {
        // An approximate position alone is fine, so the pair does not have to be granted in full.
        if (allowed()) find(call);
        else call.reject("Location permission was refused", "DENIED");
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = "app".equals(call.getString("screen"))
            ? new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null))
            : new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        startActivityForResult(call, intent, "onSettingsClosed");
    }

    @ActivityCallback
    private void onSettingsClosed(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve();
    }

    private boolean allowed() {
        return has(Manifest.permission.ACCESS_COARSE_LOCATION) || has(Manifest.permission.ACCESS_FINE_LOCATION);
    }

    private boolean has(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    @SuppressLint("MissingPermission")
    private void find(PluginCall call) {
        LocationManager manager = getContext().getSystemService(LocationManager.class);
        if (manager == null) {
            call.reject("No location service", "UNAVAILABLE");
            return;
        }
        if (!LocationManagerCompat.isLocationEnabled(manager)) {
            call.reject("Location is switched off", "OFF");
            return;
        }
        List<String> providers = manager.getProviders(true);
        Location last = null;
        for (String provider : providers) {
            try {
                Location known = manager.getLastKnownLocation(provider);
                if (known != null && (last == null || age(known) < age(last))) last = known;
            } catch (SecurityException ignored) {
                // This provider needs the precise permission.
            }
        }
        if (last != null && age(last) < FRESH_MS) {
            answer(call, last);
            return;
        }

        Search search = new Search(call, last);
        for (String provider : providers) {
            // The passive provider only repeats what others ask for.
            if (LocationManager.PASSIVE_PROVIDER.equals(provider)) continue;
            try {
                LocationManagerCompat.getCurrentLocation(
                    manager, provider, search.cancel, ContextCompat.getMainExecutor(getContext()), search::onLocation);
            } catch (SecurityException | IllegalArgumentException ignored) {
                // The other providers may still answer.
            }
        }
    }

    private static long age(Location location) {
        return TimeUnit.NANOSECONDS.toMillis(SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos());
    }

    private static void answer(PluginCall call, Location location) {
        call.resolve(new JSObject().put("lat", location.getLatitude()).put("lng", location.getLongitude()));
    }

    /** First answer from any provider wins; if none comes, the last known position of the day is used. */
    private static final class Search {

        final CancellationSignal cancel = new CancellationSignal();
        private final Handler handler = new Handler(Looper.getMainLooper());
        private final PluginCall call;
        private final Location fallback;
        private boolean done;

        Search(PluginCall call, Location fallback) {
            this.call = call;
            this.fallback = fallback;
            handler.postDelayed(() -> finish(null), TIMEOUT_MS);
        }

        /** A provider that gives up answers null: keep waiting for the others. */
        void onLocation(Location location) {
            if (location != null) handler.post(() -> finish(location));
        }

        private void finish(Location location) {
            if (done) return;
            done = true;
            handler.removeCallbacksAndMessages(null);
            cancel.cancel();
            if (location != null) answer(call, location);
            else if (fallback != null && age(fallback) < USABLE_MS) answer(call, fallback);
            else call.reject("No position in time", "UNAVAILABLE");
        }
    }
}
