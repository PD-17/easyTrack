package app.easytrack.personal;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Gets newer versions of easyTrack from its own GitHub repository, and hands them to Android to install over this one.
 * Android refuses a file that isn't signed with the same key as the installed app, and the page can't name another address.
 */
class Updates {
    static String from = "https://raw.githubusercontent.com/PD-17/easyTrack/main/android-app/";  // the tests change it
    private static final int MOST = 60000000, MUTABLE = 0x02000000, NO_QUESTION = 2;  // the last two are newer than the Android version we compile against
    private static Updates open;  // the one on screen, for Android's answer

    /** problem: offline, missing, late (the file on GitHub isn't the one described yet), wrong, space, stopped, blocked or failed. */
    interface Answer { void give(JSONObject answer); }

    private final Activity activity;
    private final Answer answer;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final File file;
    private JSONObject found;  // used on the worker only, as is got
    private boolean got;

    Updates(Activity activity, Answer answer) {
        this.activity = activity;
        this.answer = answer;
        file = new File(activity.getCacheDir(), "update.apk");
        open = this;
    }

    void close() {
        if (open == this) open = null;
        worker.shutdownNow();
    }

    private PackageInfo mine() {
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
        } catch (PackageManager.NameNotFoundException never) {
            throw new IllegalStateException(never);
        }
    }

    /** {"code": 27, "name": "3.6", "allowed": whether this app may ask Android to install something} */
    String version() {
        boolean allowed = true;
        try {  // added in Android 8, which is newer than what we compile against
            allowed = (Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(activity.getPackageManager());
        } catch (ReflectiveOperationException | RuntimeException unknown) { /* Android asks by itself when it's needed */ }
        try {
            return new JSONObject().put("code", mine().versionCode).put("name", mine().versionName).put("allowed", allowed).toString();
        } catch (JSONException never) {
            throw new IllegalStateException(never);
        }
    }

    private interface Work { void run() throws Exception; }

    private void work(final Work work) {
        if (worker.isShutdown()) return;
        worker.execute(new Runnable() {
            public void run() {
                try {
                    work.run();
                } catch (FileNotFoundException none) {
                    say("problem", "missing");
                } catch (IOException offline) {
                    say("problem", file.getParentFile().getUsableSpace() < 20000000 ? "space" : "offline");
                } catch (Exception other) {
                    android.util.Log.w("easyTrack", "update", other);
                    say("problem", "failed");
                }
            }
        });
    }

    private void say(final String what, final Object value) {
        activity.runOnUiThread(new Runnable() {
            public void run() {
                if (activity.isDestroyed()) return;
                try { answer.give(new JSONObject().put(what, value)); } catch (JSONException never) { throw new IllegalStateException(never); }
            }
        });
    }

    private static HttpURLConnection connect(String name) throws IOException {
        HttpURLConnection line = (HttpURLConnection) new URL(from + name).openConnection();
        line.setConnectTimeout(15000);
        line.setReadTimeout(20000);
        line.setUseCaches(false);
        int status = line.getResponseCode();
        if (status == 404) throw new FileNotFoundException(name);
        if (status != 200) throw new IOException("status " + status);
        return line;
    }

    /** Looks at version.json, which build.sh writes next to the app. */
    private void look() throws IOException, JSONException {
        HttpURLConnection line = connect("version.json");
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        try (InputStream in = line.getInputStream()) {
            byte[] part = new byte[8192];
            for (int size; (size = in.read(part)) > 0; ) {
                all.write(part, 0, size);
                if (all.size() > 100000) throw new IllegalStateException("too long");
            }
        } finally {
            line.disconnect();
        }
        JSONObject newest = new JSONObject(all.toString("UTF-8"));
        newest.getInt("code");
        if (found == null || !found.getString("sha256").equals(newest.getString("sha256"))) got = false;
        found = newest;
        say("found", newest);
    }

    void check() {
        work(new Work() {
            public void run() throws Exception { look(); }
        });
    }

    /** Downloads the newest version, and makes sure it's the one that version.json describes. */
    void get() {
        work(new Work() {
            public void run() throws Exception {
                look();  // it may have changed since the page last heard
                if (got && file.exists()) { say("got", true); return; }
                HttpURLConnection line = connect("easyTrack.apk");
                MessageDigest digest = digest();
                long all = Math.max(1, found.optLong("size", 1)), done = 0;
                int told = -1;
                try (InputStream in = line.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                    byte[] part = new byte[32768];
                    for (int size; (size = in.read(part)) > 0; ) {
                        out.write(part, 0, size);
                        digest.update(part, 0, size);
                        done += size;
                        if (done > MOST) throw new IllegalStateException("too big");
                        int percent = (int) Math.min(100, 100 * done / all);
                        if (percent / 5 != told / 5 || told < 0) say("part", (told = percent) / 100.0);
                    }
                } finally {
                    line.disconnect();
                }
                StringBuilder sum = new StringBuilder();
                for (byte one : digest.digest()) sum.append(String.format("%02x", one));
                if (!sum.toString().equals(found.getString("sha256"))) {  // GitHub can hand out the older file for a few minutes after a push
                    file.delete();
                    say("problem", "late");
                    return;
                }
                PackageInfo inside = activity.getPackageManager().getPackageArchiveInfo(file.getPath(), 0);
                if (inside == null || !activity.getPackageName().equals(inside.packageName) || inside.versionCode <= mine().versionCode) {
                    file.delete();
                    say("problem", "wrong");
                    return;
                }
                got = true;
                say("got", true);
            }
        });
    }

    private static MessageDigest digest() {
        try { return MessageDigest.getInstance("SHA-256"); } catch (NoSuchAlgorithmException never) { throw new IllegalStateException(never); }
    }

    /** Android takes over from here. It closes the app to replace it, so an answer only comes back if it has a question or a problem. */
    void install() {
        work(new Work() {
            public void run() throws Exception {
                if (!got || !file.exists()) throw new IllegalStateException("nothing to install");
                PackageInstaller installer = activity.getPackageManager().getPackageInstaller();
                for (PackageInstaller.SessionInfo old : installer.getMySessions()) {
                    try { installer.abandonSession(old.getSessionId()); } catch (RuntimeException gone) { /* it had already ended */ }
                }
                PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(activity.getPackageName());
                params.setSize(file.length());
                if (Build.VERSION.SDK_INT >= 31) {  // from Android 12, an app may update itself without a question. Android still asks when it wants to
                    try { PackageInstaller.SessionParams.class.getMethod("setRequireUserAction", int.class).invoke(params, NO_QUESTION); } catch (ReflectiveOperationException asks) { /* then it asks */ }
                }
                int id = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(id)) {
                    try (InputStream in = new FileInputStream(file); OutputStream out = session.openWrite("easyTrack", 0, file.length())) {
                        byte[] part = new byte[65536];
                        for (int size; (size = in.read(part)) > 0; ) out.write(part, 0, size);
                        session.fsync(out);
                    }
                    Intent back = new Intent(activity, Answered.class);
                    session.commit(PendingIntent.getBroadcast(activity, 0, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? MUTABLE : 0)).getIntentSender());
                }
            }
        });
    }

    /** Android's answer to an install: a question for the person, or why it didn't happen. */
    public static class Answered extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            Updates here = open;
            if (here == null) return;
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent question = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                try {
                    here.activity.startActivity(question);
                    here.say("asked", true);
                } catch (ActivityNotFoundException | NullPointerException | SecurityException none) {
                    here.say("problem", "blocked");
                }
            } else if (status != PackageInstaller.STATUS_SUCCESS) {
                android.util.Log.w("easyTrack", "update refused: " + status + " " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                here.say("problem", status == PackageInstaller.STATUS_FAILURE_ABORTED ? "stopped" : status == PackageInstaller.STATUS_FAILURE_STORAGE ? "space"
                        : status == PackageInstaller.STATUS_FAILURE_BLOCKED ? "blocked" : status == PackageInstaller.STATUS_FAILURE_CONFLICT || status == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE || status == PackageInstaller.STATUS_FAILURE_INVALID ? "wrong" : "failed");
            }
        }
    }
}
