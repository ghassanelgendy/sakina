package app.sakina.quran;

import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** Bridge between the page and {@link PlaybackService}. All player access happens on the main thread. */
@CapacitorPlugin(name = "Player")
public class PlayerPlugin extends Plugin {

    private interface Command {
        void run(MediaController controller);
    }

    private static final long TICK_MS = 1000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService downloads = Executors.newFixedThreadPool(2);

    @Nullable
    private ListenableFuture<MediaController> connection;

    @Nullable
    private MediaController controller;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (controller == null || !controller.isPlaying()) return;
            notifyListeners("state", state(controller));
            main.postDelayed(this, TICK_MS);
        }
    };

    private final Player.Listener listener = new Player.Listener() {
        @Override
        public void onEvents(@NonNull Player player, @NonNull Player.Events events) {
            notifyListeners("state", state(player));
            restartTicker();
        }

        @Override
        public void onPlayerError(@NonNull PlaybackException error) {
            notifyListeners("error", new JSObject().put("code", error.getErrorCodeName()));
        }
    };

    @PluginMethod
    public void play(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null || items.length() == 0) {
            call.reject("items is required");
            return;
        }
        int index = Math.max(0, Math.min(items.length() - 1, call.getInt("index", 0)));
        long position = millis(call.getDouble("position", 0.0));
        float rate = call.getFloat("rate", 1f);
        List<MediaItem> queue = new ArrayList<>(items.length());
        for (int i = 0; i < items.length(); i++) queue.add(mediaItem(items.optJSONObject(i)));
        run(call, player -> {
            player.setMediaItems(queue, index, position);
            player.setPlaybackSpeed(rate);
            player.prepare();
            player.play();
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {
        withController(call, player -> {
            if (player.getMediaItemCount() == 0) {
                // Android stopped the service in the meantime; the page has to send the queue again.
                call.reject("Nothing is loaded");
                return;
            }
            // Idle after a dropped connection, ended after the last recording.
            if (player.getPlaybackState() == Player.STATE_IDLE) player.prepare();
            if (player.getPlaybackState() == Player.STATE_ENDED) player.seekToDefaultPosition();
            player.play();
            call.resolve();
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        if (!PlaybackService.isRunning()) {
            call.resolve();
            return;
        }
        run(call, Player::pause);
    }

    @PluginMethod
    public void seek(PluginCall call) {
        long position = millis(call.getDouble("position", 0.0));
        run(call, player -> player.seekTo(position));
    }

    @PluginMethod
    public void setRate(PluginCall call) {
        float rate = call.getFloat("rate", 1f);
        run(call, player -> player.setPlaybackSpeed(rate));
    }

    @PluginMethod
    public void sleepAfter(PluginCall call) {
        PlaybackService.sleepAfter(millis(call.getDouble("seconds", 0.0)));
        call.resolve();
    }

    /** What is playing now. Lets a reopened page pick up audio that kept going without it. */
    @PluginMethod
    public void getState(PluginCall call) {
        if (!PlaybackService.isRunning()) {
            call.resolve(new JSObject());
            return;
        }
        withController(call, player -> call.resolve(state(player)));
    }

    @PluginMethod
    public void download(PluginCall call) {
        String id = call.getString("id");
        String url = call.getString("url");
        if (id == null || url == null || !url.startsWith("https://")) {
            call.reject("id and an https url are required");
            return;
        }
        downloads.execute(() -> {
            try {
                AudioDownloads.download(getContext(), id, url, percent ->
                    notifyListeners("download", new JSObject().put("id", id).put("percent", percent)));
                call.resolve();
            } catch (IOException e) {
                call.reject("Download failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void listDownloads(PluginCall call) {
        call.resolve(new JSObject().put("ids", new JSONArray(AudioDownloads.ids(getContext()))));
    }

    @PluginMethod
    public void deleteDownload(PluginCall call) {
        String id = call.getString("id");
        if (id == null) {
            call.reject("id is required");
            return;
        }
        File file = AudioDownloads.file(getContext(), id);
        if (file.exists() && !file.delete()) {
            call.reject("Could not delete the file");
            return;
        }
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (controller != null) notifyListeners("state", state(controller));
        restartTicker();
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        // Nobody is looking at the seek bar; player events still arrive.
        main.removeCallbacks(tick);
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacks(tick);
        downloads.shutdown();
        if (controller != null) controller.removeListener(listener);
        if (connection != null) MediaController.releaseFuture(connection);
        controller = null;
        connection = null;
        super.handleOnDestroy();
    }

    private void restartTicker() {
        main.removeCallbacks(tick);
        main.postDelayed(tick, TICK_MS);
    }

    private void run(PluginCall call, Command command) {
        withController(call, player -> {
            command.run(player);
            call.resolve();
        });
    }

    private void withController(PluginCall call, Command command) {
        main.post(() -> {
            if (controller != null && controller.isConnected()) {
                command.run(controller);
                return;
            }
            if (connection == null || controller != null) {
                controller = null;
                SessionToken token = new SessionToken(getContext(), new ComponentName(getContext(), PlaybackService.class));
                connection = new MediaController.Builder(getContext(), token).buildAsync();
            }
            ListenableFuture<MediaController> pending = connection;
            pending.addListener(() -> {
                try {
                    MediaController ready = pending.get();
                    if (controller != ready) {
                        controller = ready;
                        ready.addListener(listener);
                    }
                    command.run(ready);
                } catch (Exception e) {
                    if (connection == pending) connection = null;
                    call.reject("Player is not available", e);
                }
            }, ContextCompat.getMainExecutor(getContext()));
        });
    }

    private MediaItem mediaItem(JSONObject item) {
        String id = item.optString("id");
        File saved = AudioDownloads.file(getContext(), id);
        Uri uri = saved.exists() ? Uri.fromFile(saved) : Uri.parse(item.optString("url"));
        return new MediaItem.Builder()
            .setMediaId(id)
            .setUri(uri)
            .setRequestMetadata(new MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(new MediaMetadata.Builder()
                .setTitle(item.optString("title"))
                .setArtist(item.optString("artist"))
                .build())
            .build();
    }

    private static JSObject state(Player player) {
        JSObject out = new JSObject();
        MediaItem item = player.getCurrentMediaItem();
        if (item != null) out.put("id", item.mediaId);
        // "playing" is the listener's intent, so buffering keeps the pause button on screen.
        boolean active = player.getPlaybackState() != Player.STATE_IDLE && player.getPlaybackState() != Player.STATE_ENDED;
        out.put("playing", player.getPlayWhenReady() && active);
        out.put("buffering", player.getPlaybackState() == Player.STATE_BUFFERING);
        out.put("position", player.getCurrentPosition() / 1000.0);
        out.put("duration", player.getDuration() == C.TIME_UNSET ? 0 : player.getDuration() / 1000.0);
        return out;
    }

    private static long millis(@Nullable Double seconds) {
        return seconds == null ? 0 : Math.max(0, Math.round(seconds * 1000));
    }
}
