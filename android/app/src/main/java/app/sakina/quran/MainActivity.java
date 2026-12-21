package app.sakina.quran;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Canonical channel IDs — must match src/services/athanNotifications.ts exactly
    public static final String ATHAN_CHANNEL_FULL_ID = "sakina_athan_full_v1";
    public static final String ATHAN_CHANNEL_SHORT_ID = "sakina_athan_short_v1";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        createAthanNotificationChannels();
    }

    @Override
    public void onStart() {
        super.onStart();
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            // Allow scheduled in-app Athan audio and continuous Quran ayah recitation without gesture stalls
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(true);
        }
    }

    private void createAthanNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }

        // Full Athan channel using USAGE_ALARM so it plays reliably with bundled audio
        NotificationChannel fullChannel = new NotificationChannel(
                ATHAN_CHANNEL_FULL_ID,
                "الأذان الكامل",
                NotificationManager.IMPORTANCE_HIGH
        );
        fullChannel.setDescription("تنبيهات مواقيت الصلاة بصوت الأذان الكامل بدون إنترنت");
        fullChannel.enableLights(true);
        fullChannel.setLightColor(Color.parseColor("#1C6B52"));
        fullChannel.enableVibration(true);
        fullChannel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        Uri fullSound = Uri.parse(
                ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.athan_makkah
        );
        AudioAttributes alarmAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();
        fullChannel.setSound(fullSound, alarmAttrs);
        manager.createNotificationChannel(fullChannel);

        // Short Takbeer alert channel
        NotificationChannel shortChannel = new NotificationChannel(
                ATHAN_CHANNEL_SHORT_ID,
                "تنبيه الأذان القصير",
                NotificationManager.IMPORTANCE_HIGH
        );
        shortChannel.setDescription("تنبيه مختصر بتكبيرة الإحرام عند دخول وقت الصلاة");
        shortChannel.enableLights(true);
        shortChannel.setLightColor(Color.parseColor("#1C6B52"));
        shortChannel.enableVibration(true);
        shortChannel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        Uri shortSound = Uri.parse(
                ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/" + R.raw.athan_takbeer
        );
        AudioAttributes notifAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        shortChannel.setSound(shortSound, notifAttrs);
        manager.createNotificationChannel(shortChannel);
    }
}
