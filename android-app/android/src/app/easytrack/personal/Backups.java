package app.easytrack.personal;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Writes the whole log to one file the person picked, such as one in their Google Drive. */
class Backups {
    private static final int READ_WRITE = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private final Context context;
    private final Runnable done;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();  // one after the other, and off the screen's thread

    Backups(Context context, Runnable done) {
        this.context = context.getApplicationContext();
        this.done = done;
    }

    private SharedPreferences kept() {
        return context.getSharedPreferences("backup", Context.MODE_PRIVATE);
    }

    void start(Uri file) {
        stop();
        context.getContentResolver().takePersistableUriPermission(file, READ_WRITE);  // otherwise it's gone when the app closes
        kept().edit().putString("file", file.toString()).apply();
    }

    void stop() {
        String file = kept().getString("file", null);
        kept().edit().clear().apply();
        if (file == null) return;
        try {
            context.getContentResolver().releasePersistableUriPermission(Uri.parse(file), READ_WRITE);
        } catch (SecurityException gone) { /* it was already taken back */ }
    }

    void save(final String text) {
        final String file = kept().getString("file", null);
        if (file == null) return;
        worker.execute(new Runnable() {
            public void run() {
                boolean saved = false;
                try (OutputStream out = context.getContentResolver().openOutputStream(Uri.parse(file), "wt")) {
                    out.write(text.getBytes("UTF-8"));
                    saved = true;
                } catch (IOException | RuntimeException problem) { /* the file was deleted or moved, or there's no access any more */ }
                if (!file.equals(kept().getString("file", null))) return;  // another place was picked meanwhile
                SharedPreferences.Editor edit = kept().edit().putBoolean("failed", !saved);
                if (saved) edit.putLong("at", System.currentTimeMillis());
                edit.apply();
                done.run();
            }
        });
    }

    /** {"on": true, "at": when the last one was saved, "failed": whether the newest try failed} */
    String state() {
        try {
            return new JSONObject().put("on", kept().contains("file")).put("at", kept().getLong("at", 0)).put("failed", kept().getBoolean("failed", false)).toString();
        } catch (JSONException never) {
            return "{}";
        }
    }
}
