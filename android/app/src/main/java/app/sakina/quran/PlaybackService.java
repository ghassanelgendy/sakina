package app.sakina.quran;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.extractor.DefaultExtractorsFactory;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.List;

/**
 * Plays podcasts and recordings outside the WebView, so they survive the screen turning off and
 * get Android's own media notification, lock-screen controls, headset buttons and audio focus.
 */
@OptIn(markerClass = UnstableApi.class)
public class PlaybackService extends MediaSessionService {

    private static final long SKIP_MS = 15_000;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    @Nullable
    private static PlaybackService running;

    private static final Runnable SLEEP = () -> {
        if (running != null && running.session != null) running.session.getPlayer().pause();
    };

    @Nullable
    private MediaSession session;

    static boolean isRunning() {
        return running != null;
    }

    /** Pauses after the delay even while the page is suspended. Zero cancels. */
    static void sleepAfter(long delayMs) {
        MAIN.removeCallbacks(SLEEP);
        if (delayMs > 0) MAIN.postDelayed(SLEEP, delayMs);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        // Many of these MP3s carry no seek table; without this they cannot be seeked or resumed.
        DefaultExtractorsFactory extractors = new DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true);
        ExoPlayer player = new ExoPlayer.Builder(this)
            .setMediaSourceFactory(new DefaultMediaSourceFactory(this, extractors))
            .setAudioAttributes(
                new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(),
                true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .setSeekBackIncrementMs(SKIP_MS)
            .setSeekForwardIncrementMs(SKIP_MS)
            .build();

        Intent open = new Intent(this, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(AthanScheduler.EXTRA_ROUTE, "audio");
        session = new MediaSession.Builder(this, player)
            .setSessionActivity(PendingIntent.getActivity(
                this, 7101, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setCallback(new SessionCallback())
            .build();

        DefaultMediaNotificationProvider notifications = new DefaultMediaNotificationProvider.Builder(this).build();
        notifications.setSmallIcon(R.drawable.ic_stat_sakina);
        setMediaNotificationProvider(notifications);
        running = this;
    }

    @Nullable
    @Override
    public MediaSession onGetSession(@NonNull MediaSession.ControllerInfo controller) {
        return session;
    }

    @Override
    public void onDestroy() {
        running = null;
        MAIN.removeCallbacks(SLEEP);
        if (session != null) {
            session.getPlayer().release();
            session.release();
            session = null;
        }
        super.onDestroy();
    }

    /** Items lose their playback address when they cross into the session; put it back. */
    private static final class SessionCallback implements MediaSession.Callback {

        @NonNull
        @Override
        public ListenableFuture<List<MediaItem>> onAddMediaItems(
            @NonNull MediaSession mediaSession,
            @NonNull MediaSession.ControllerInfo controller,
            @NonNull List<MediaItem> mediaItems
        ) {
            List<MediaItem> resolved = new ArrayList<>(mediaItems.size());
            for (MediaItem item : mediaItems) {
                if (item.requestMetadata.mediaUri == null) continue;
                resolved.add(item.buildUpon().setUri(item.requestMetadata.mediaUri).build());
            }
            return Futures.immediateFuture(resolved);
        }
    }
}
