package app.sakina.quran;

import android.content.Context;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Saved recordings, one file per track id. A file only gets its final name once it is complete. */
final class AudioDownloads {

    interface Progress {
        void onProgress(int percent);
    }

    private static final String SUFFIX = ".mp3";
    private static final int FLAGS = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;

    private AudioDownloads() {}

    private static File directory(Context context) {
        File directory = new File(context.getFilesDir(), "audio");
        //noinspection ResultOfMethodCallIgnored
        directory.mkdirs();
        return directory;
    }

    static File file(Context context, String id) {
        return new File(directory(context), Base64.encodeToString(id.getBytes(StandardCharsets.UTF_8), FLAGS) + SUFFIX);
    }

    static List<String> ids(Context context) {
        List<String> ids = new ArrayList<>();
        File[] files = directory(context).listFiles((dir, name) -> name.endsWith(SUFFIX));
        if (files == null) return ids;
        for (File file : files) {
            String name = file.getName().substring(0, file.getName().length() - SUFFIX.length());
            ids.add(new String(Base64.decode(name, FLAGS), StandardCharsets.UTF_8));
        }
        return ids;
    }

    static void download(Context context, String id, String url, Progress progress) throws IOException {
        File target = file(context, id);
        if (target.exists()) return;
        File partial = new File(target.getPath() + ".part");
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(20_000);
        connection.setReadTimeout(30_000);
        try {
            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
            long total = connection.getContentLengthLong();
            long done = 0;
            int lastPercent = -1;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(partial)) {
                byte[] buffer = new byte[64 * 1024];
                for (int read = in.read(buffer); read != -1; read = in.read(buffer)) {
                    out.write(buffer, 0, read);
                    done += read;
                    int percent = total > 0 ? (int) (done * 100 / total) : 0;
                    if (percent != lastPercent) {
                        lastPercent = percent;
                        progress.onProgress(percent);
                    }
                }
            }
            if (total > 0 && done != total) throw new IOException("Incomplete download");
            if (!partial.renameTo(target)) throw new IOException("Could not save the file");
        } finally {
            connection.disconnect();
            //noinspection ResultOfMethodCallIgnored
            partial.delete();
        }
    }
}
