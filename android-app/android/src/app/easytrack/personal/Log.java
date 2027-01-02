package app.easytrack.personal;

import android.content.Context;
import android.database.Cursor;
import android.database.DatabaseErrorHandler;
import android.database.sqlite.SQLiteDatabase;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Everything the person saves, in a small database: one row for each entry, and one for each of the other things.
 * A change is either written completely or not at all, and it's on the phone's storage before the page says "Saved".
 */
class Log {
    private static Log only;
    private final Context context;
    private SQLiteDatabase db;

    /** There's one for the whole app, so two can never write at the same time. */
    static synchronized Log of(Context context) {
        if (only == null) only = new Log(context.getApplicationContext());
        return only;
    }

    Log(Context context) { this.context = context; }

    private File file() { return context.getDatabasePath("easytrack.db"); }

    private SQLiteDatabase open() {
        if (db != null && db.isOpen()) return db;
        file().getParentFile().mkdirs();
        // Without this handler, Android deletes a damaged database by itself
        db = SQLiteDatabase.openDatabase(file().getPath(), null, SQLiteDatabase.CREATE_IF_NECESSARY, new DatabaseErrorHandler() {
            @Override public void onCorruption(SQLiteDatabase damaged) { /* it stays where it is, and the page is told */ }
        });
        db.disableWriteAheadLogging();  // so a change is on the storage when the call returns
        db.execSQL("CREATE TABLE IF NOT EXISTS kept (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id))");
        return db;
    }

    /** [[kind, id, value], ...], or "!" and the reason when it can't be read. */
    synchronized String read() {
        try (Cursor rows = open().rawQuery("SELECT kind, id, value FROM kept", null)) {
            JSONArray all = new JSONArray();
            while (rows.moveToNext()) all.put(new JSONArray().put(rows.getString(0)).put(rows.getString(1)).put(rows.getString(2)));
            return all.toString();
        } catch (RuntimeException problem) {
            close();
            return "!" + problem.getMessage();
        }
    }

    /** {"put": [[kind, id, value], ...], "drop": [[kind, id], ...]}. Returns "", or the reason nothing was changed. */
    synchronized String write(String changes) {
        try {
            JSONObject all = new JSONObject(changes);
            JSONArray put = all.getJSONArray("put"), drop = all.getJSONArray("drop");
            SQLiteDatabase log = open();
            log.beginTransaction();
            try {
                for (int i = 0; i < put.length(); i++) {
                    JSONArray row = put.getJSONArray(i);
                    log.execSQL("INSERT OR REPLACE INTO kept (kind, id, value) VALUES (?, ?, ?)", new Object[] {row.getString(0), row.getString(1), row.getString(2)});
                }
                for (int i = 0; i < drop.length(); i++) {
                    JSONArray row = drop.getJSONArray(i);
                    log.execSQL("DELETE FROM kept WHERE kind = ? AND id = ?", new Object[] {row.getString(0), row.getString(1)});
                }
                log.setTransactionSuccessful();
            } finally {
                log.endTransaction();
            }
            return "";
        } catch (JSONException | RuntimeException problem) {
            close();
            return "Not saved: " + problem.getMessage();
        }
    }

    /** Puts a database that can't be read out of the way, without deleting it. The next change starts a new one. */
    synchronized boolean setAside() {
        close();
        boolean moved = true;
        long now = System.currentTimeMillis();
        for (String end : new String[] {"", "-journal", "-wal", "-shm"}) {
            File part = new File(file().getPath() + end);
            if (part.exists()) moved &= part.renameTo(new File(file().getParentFile(), "damaged-" + now + ".db" + end));
        }
        return moved;
    }

    private void close() {
        try {
            if (db != null) db.close();
        } catch (RuntimeException broken) { /* it's opened again next time */ }
        db = null;
    }

    // ---- The Gemini key ----
    // Android never copies this folder into the phone's own backup

    private File secret(String name) { return new File(context.getNoBackupFilesDir(), name); }

    synchronized String key(String name) {
        try (InputStream in = new FileInputStream(secret(name))) {
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[1024];
            for (int size; (size = in.read(part)) > 0; ) all.write(part, 0, size);
            return all.toString("UTF-8");
        } catch (IOException none) {
            return "";
        }
    }

    synchronized boolean keepKey(String name, String key) {
        if (key.isEmpty()) return !secret(name).exists() || secret(name).delete();
        try (OutputStream out = new FileOutputStream(secret(name))) {
            out.write(key.getBytes("UTF-8"));
            return true;
        } catch (IOException problem) {
            return false;
        }
    }
}
