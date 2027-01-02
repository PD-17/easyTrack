package app.easytrack.personal;

import android.Manifest;
import android.accounts.Account;
import android.accounts.AccountManager;
import android.accounts.AccountManagerCallback;
import android.accounts.AccountManagerFuture;
import android.accounts.AuthenticatorException;
import android.accounts.OperationCanceledException;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Shows the screens in app/ and gives them the phone's voice typing, files and back button. */
public class MainActivity extends Activity {
    /** Google keeps this address for apps that show their own files. Nothing is fetched from the internet for it. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final int ASK_MIC = 1, SAVE = 2, OPEN = 3, ASK_CAMERA = 4, BACKUP = 5, LOCK = 6, STATEMENT = 7, PICTURE = 8, ACCOUNT = 9, HEALTH = 10;
    /** Only easyTrack's own hidden folder in the person's Google Drive. */
    private static final String GOOGLE = "com.google", FOLDER = "oauth2:https://www.googleapis.com/auth/drive.appdata";
    private static final long GRACE = 60000;  // how long the app can be left before it locks

    private WebView page;
    private Backups backups;
    private Updates updates;
    private Health health;  // null before Android 14, which has no Health Connect
    private boolean ready, resumed;
    private SpeechRecognizer recognizer;
    private PermissionRequest wantsCamera;
    private boolean locked, unlocking, refused;
    private Boolean lockWanted;  // the lock is being turned on or off, once the person shows it is them
    private long leftAt;
    private String heardSoFar = "", fileText, asked;  // asked: what a widget was tapped for, until the page is ready

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        backups = new Backups(this, new Runnable() {
            public void run() { runOnUiThread(new Runnable() { public void run() { if (!isDestroyed()) tell("backup-done", ""); } }); }
        });
        if (Health.here()) health = new Health(this);
        updates = new Updates(this, new Updates.Answer() {
            public void give(JSONObject answer) { tell("update", answer.toString()); }
        });
        page = new WebView(this);
        page.setBackgroundColor(0xff000000);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.addJavascriptInterface(new Phone(), "Phone");
        page.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                return HOST.equals(url.getHost()) ? file(url.getLastPathSegment()) : null;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                ready = true;
                openAsked();
            }

            // No @Override: the Android version we compile against is older than this method. Phones do call it.
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (HOST.equals(request.getUrl().getHost())) return false;
                openInBrowser(request.getUrl());
                return true;
            }
        });
        page.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) { allowCamera(request); }
        });
        setContentView(page);
        hideFromRecents();
        if (lockIsOn()) lock();
        // Coming back from the list of recent apps repeats the first intent, which shouldn't start listening again
        if (state == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) take(getIntent());
        page.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        take(intent);
    }

    private void take(Intent intent) {
        // Health Connect asks an app to show what it uses the data for
        asked = "android.intent.action.VIEW_PERMISSION_USAGE".equals(intent.getAction()) ? "health" : intent.getStringExtra(Widget.OPEN);
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (locked && !unlocking && !refused) unlock();
        openAsked();
    }

    @Override
    protected void onPause() {
        super.onPause();
        resumed = false;
    }

    /** Goes where the tapped widget points: speak, money or food. */
    private void openAsked() {
        if (!ready || !resumed || locked || asked == null) return;
        tell("open", asked);
        asked = null;
    }

    private void holdIcon(String mine) {
        ShortcutManager manager = getSystemService(ShortcutManager.class);
        if (manager == null) return;
        List<ShortcutInfo> all = new ArrayList<>();
        try {
            all.add(held("speak", "Speak", R.mipmap.hold_speak, 0));
            JSONArray cuts = new JSONArray(mine);
            for (int i = 0; i < cuts.length() && all.size() < manager.getMaxShortcutCountPerActivity(); i++) {
                JSONObject cut = cuts.getJSONObject(i);
                all.add(held("cut:" + cut.getString("id"), cut.getString("name"), cut.optBoolean("food") ? R.mipmap.hold_food : R.mipmap.hold_money, i + 1));
            }
            manager.setDynamicShortcuts(all);
        } catch (JSONException | RuntimeException refused) {
            // The app works the same without them
        }
    }

    private ShortcutInfo held(String what, String name, int icon, int rank) {
        return new ShortcutInfo.Builder(this, what).setShortLabel(name).setLongLabel(name).setIcon(Icon.createWithResource(this, icon)).setRank(rank)
                .setIntent(new Intent(this, MainActivity.class).setAction(what).putExtra(Widget.OPEN, what)).build();
    }

    /** The page may use the camera, and nothing else, once the person allows it for the app. */
    private void allowCamera(PermissionRequest request) {
        if (!HOST.equals(request.getOrigin().getHost()) || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
            request.deny();
        } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            wantsCamera = request;
            requestPermissions(new String[] {Manifest.permission.CAMERA}, ASK_CAMERA);
        }
    }

    private WebResourceResponse file(String name) {
        try {
            if (name.endsWith(".woff2")) return new WebResourceResponse("font/woff2", null, getAssets().open(name));
            String type = name.endsWith(".js") ? "text/javascript" : name.endsWith(".css") ? "text/css" : "text/html";
            return new WebResourceResponse(type, "utf-8", getAssets().open(name));
        } catch (IOException | RuntimeException missing) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private void openInBrowser(Uri url) {
        if (!"https".equals(url.getScheme())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException none) {
            tell("failed", "There's no browser to open that link.");
        }
    }

    /** Calls fromPhone in app.js. */
    private void tell(String what, String text) {
        page.evaluateJavascript("fromPhone(" + JSONObject.quote(what) + "," + JSONObject.quote(text) + ")", null);
    }

    private final Health.Answer toPage = new Health.Answer() {
        public void give(JSONObject answer) { if (!isDestroyed()) tell("health", answer.toString()); }
    };

    /** What app.js can ask for. These calls arrive on another thread. */
    private class Phone {
        @JavascriptInterface
        public void listen() {
            runOnUiThread(new Runnable() { public void run() { askThenListen(); } });
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(new Runnable() { public void run() { if (recognizer != null) recognizer.stopListening(); } });
        }

        /** What the home screen widgets show. It's kept outside the page, because they're drawn while the app is closed. */
        @JavascriptInterface
        public void widgets(String shown) {
            Widget.keep(MainActivity.this, shown);
        }

        /** What shows when the app's icon is held down: Speak, then the person's first shortcuts. */
        @JavascriptInterface
        public void shortcuts(String mine) {
            holdIcon(mine);
        }

        /** A short touch on the finger. The phone skips it when touch feedback is off in its settings. */
        @JavascriptInterface
        public void buzz(final String kind) {
            runOnUiThread(new Runnable() {
                public void run() {
                    boolean newer = Build.VERSION.SDK_INT >= 30;  // 16 and 17 are CONFIRM and REJECT, added in Android 11
                    page.performHapticFeedback("done".equals(kind) ? (newer ? 16 : HapticFeedbackConstants.LONG_PRESS)
                            : "wrong".equals(kind) ? (newer ? 17 : HapticFeedbackConstants.LONG_PRESS)
                            : "press".equals(kind) ? HapticFeedbackConstants.VIRTUAL_KEY : HapticFeedbackConstants.CLOCK_TICK);
                }
            });
        }

        /** The phone's page for this app, where the microphone can be allowed. */
        @JavascriptInterface
        public void openSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
                }
            });
        }

        @JavascriptInterface
        public void openLink(final String link) {
            runOnUiThread(new Runnable() { public void run() { openInBrowser(Uri.parse(link)); } });
        }

        @JavascriptInterface
        public void saveFile(final String name, final String text, final String type) {
            runOnUiThread(new Runnable() {
                public void run() {
                    fileText = text;
                    choose(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
                }
            });
        }

        /** Picks the file that automatic backups go to. In Google Drive, it stays up to date there. */
        @JavascriptInterface
        public void chooseBackup(final String name) {
            runOnUiThread(new Runnable() {
                public void run() {
                    choose(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name)
                            .addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION), BACKUP);
                }
            });
        }

        /** The log, in its own database. These answer straight away, so the page knows whether it was saved. */
        @JavascriptInterface
        public String logRead() { return Log.of(MainActivity.this).read(); }

        @JavascriptInterface
        public String logWrite(String changes) { return Log.of(MainActivity.this).write(changes); }

        @JavascriptInterface
        public boolean logSetAside() { return Log.of(MainActivity.this).setAside(); }

        @JavascriptInterface
        public String geminiKey() { return Log.of(MainActivity.this).key("gemini-key"); }

        @JavascriptInterface
        public boolean keepGeminiKey(String key) { return Log.of(MainActivity.this).keepKey("gemini-key", key); }

        /** Asks which of the phone's Google accounts to use, and for access to easyTrack's folder in its Drive. */
        @JavascriptInterface
        public void googleSignIn() {
            runOnUiThread(new Runnable() { public void run() { chooseAccount(); } });
        }

        /** A new key to that folder, without showing anything. stale: one that Google has stopped taking. */
        @JavascriptInterface
        public void googleKey(final String stale) {
            runOnUiThread(new Runnable() { public void run() { quietKey(stale); } });
        }

        @JavascriptInterface
        public void googleSignOut() { Log.of(MainActivity.this).keepKey("google", ""); }

        /** What Health Connect lets this app do, as a list. Empty text on a phone without it. */
        @JavascriptInterface
        public String healthAllowed() { return health == null ? "" : health.allowed().toString(); }

        @JavascriptInterface
        public void connectHealth() {
            runOnUiThread(new Runnable() { public void run() { if (health != null) requestPermissions(Health.permissions(), HEALTH); } });
        }

        @JavascriptInterface
        public void healthSend(final String changes) {
            runOnUiThread(new Runnable() { public void run() { if (health != null) health.send(changes, toPage); } });
        }

        @JavascriptInterface
        public void healthRead(final String wanted) {
            runOnUiThread(new Runnable() { public void run() { if (health != null) health.read(wanted, toPage); } });
        }

        @JavascriptInterface
        public void openHealth() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try { startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")); } catch (ActivityNotFoundException | SecurityException none) { tell("failed", "Couldn't open Health Connect. Look for it in your phone's settings."); }
                }
            });
        }

        /** This version, and the newer ones in easyTrack's GitHub repository. The answers arrive as "update". */
        @JavascriptInterface
        public String version() { return updates.version(); }

        @JavascriptInterface
        public void checkUpdate() { updates.check(); }

        @JavascriptInterface
        public void getUpdate() { updates.get(); }

        @JavascriptInterface
        public void installUpdate() { updates.install(); }

        @JavascriptInterface
        public void backup(String text) { backups.save(text); }

        @JavascriptInterface
        public boolean lockOn() { return lockIsOn(); }

        @JavascriptInterface
        public void setLock(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    lockWanted = on;
                    unlock();
                }
            });
        }

        @JavascriptInterface
        public void stopBackup() { backups.stop(); }

        @JavascriptInterface
        public String backupState() { return backups.state(); }

        @JavascriptInterface
        public void openFile() {
            runOnUiThread(new Runnable() {
                public void run() { choose(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN); }
            });
        }

        /** A bank or Google Pay statement. The page reads it: nothing is kept here. */
        @JavascriptInterface
        public void openStatement() {
            runOnUiThread(new Runnable() {
                public void run() { choose(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("application/pdf"), STATEMENT); }
            });
        }

        @JavascriptInterface
        public void openPicture() {
            runOnUiThread(new Runnable() {
                public void run() { choose(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*"), PICTURE); }
            });
        }
    }

    // ---- The lock ----

    private boolean lockIsOn() {
        return getSharedPreferences("lock", MODE_PRIVATE).getBoolean("on", false);
    }

    /** With the lock on, the list of recent apps and screenshots don't show the log either. */
    private void hideFromRecents() {
        getWindow().setFlags(lockIsOn() ? WindowManager.LayoutParams.FLAG_SECURE : 0, WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void lock() {
        locked = true;
        page.setVisibility(View.INVISIBLE);
    }

    private void open() {
        locked = false;
        page.setVisibility(View.VISIBLE);
        openAsked();
    }

    /** The phone's own screen for a fingerprint, PIN or pattern. */
    private void unlock() {
        Intent ask = ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).createConfirmDeviceCredentialIntent("easyTrack", lockWanted == null ? "Unlock to see your log" : "Confirm it's you");
        if (ask != null) {
            unlocking = true;
            startActivityForResult(ask, LOCK);
        } else if (lockWanted != null) {  // the phone has no screen lock
            lockWanted = null;
            tell("failed", "Set a PIN, pattern or fingerprint in your phone's settings first.");
        } else {
            open();
        }
    }

    private void unlocked(boolean yes) {
        unlocking = false;
        if (lockWanted != null) {
            if (yes) {
                getSharedPreferences("lock", MODE_PRIVATE).edit().putBoolean("on", lockWanted).apply();
                hideFromRecents();
                tell("lock", lockWanted ? "on" : "off");
            }
            lockWanted = null;
        } else if (yes) {
            open();
        } else {
            refused = true;  // until the app is opened again
            moveTaskToBack(true);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (lockIsOn() && !unlocking && leftAt > 0 && SystemClock.elapsedRealtime() - leftAt > GRACE) lock();
    }

    // ---- Voice ----

    private void askThenListen() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) listen();
        else requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, ASK_MIC);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] answers) {
        if (request == ASK_CAMERA && wantsCamera != null) {
            if (answers.length > 0 && answers[0] == PackageManager.PERMISSION_GRANTED) wantsCamera.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else wantsCamera.deny();
            wantsCamera = null;
        }
        if (request == HEALTH && health != null) {
            try { toPage.give(new JSONObject().put("allowed", health.allowed()).put("asked", true)); } catch (JSONException never) { throw new IllegalStateException(never); }
        }
        if (request != ASK_MIC) return;
        if (answers.length > 0 && answers[0] == PackageManager.PERMISSION_GRANTED) listen();
        else tell("mic-blocked", "Microphone blocked. Allow it for easyTrack, or type your entry instead.");
    }

    private void listen() {
        stopVoice();
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            tell("listen-failed", "This phone has no voice typing. Install or turn on the Google app, or use the mic on your keyboard.");
            return;
        }
        heardSoFar = "";
        recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        recognizer.setRecognitionListener(new Listener());
        recognizer.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName())
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L));
    }

    private void stopVoice() {
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    private static String best(Bundle results) {
        ArrayList<String> found = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return found == null || found.isEmpty() || found.get(0) == null ? "" : found.get(0).trim();
    }

    private class Listener implements RecognitionListener {
        @Override
        public void onPartialResults(Bundle results) {
            String text = best(results);
            if (text.isEmpty()) return;
            heardSoFar = text;
            tell("partial", text);
        }

        @Override
        public void onResults(Bundle results) {
            String text = best(results);
            finish(text.isEmpty() ? heardSoFar : text, "listen-failed", "I didn't hear anything. Try again.");
        }

        @Override
        public void onError(int error) {
            String why, what = "listen-failed";
            switch (error) {
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                case SpeechRecognizer.ERROR_SERVER:
                    what = "voice-offline";
                    why = "No connection, so voice typing can't work. Type your entry instead.";
                    break;
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                    why = "I didn't hear anything. Try again.";
                    break;
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                    why = "Voice typing isn't allowed to use the microphone. Allow it for the Google app in the phone's settings.";
                    break;
                case 12:  // language not supported, and not downloaded: added after the Android version we compile against
                case 13:
                    why = "Add English (India) in your phone's voice typing settings, then try again.";
                    break;
                default:
                    why = "Voice typing stopped (error " + error + "). Try again, or use the mic on your keyboard.";
            }
            finish(heardSoFar, what, why);
        }

        /** Uses what was heard, or says why there's nothing. */
        private void finish(String text, String what, String otherwise) {
            stopVoice();
            if (text.isEmpty()) tell(what, otherwise);
            else tell("heard", text);
        }

        @Override public void onReadyForSpeech(Bundle params) { }
        @Override public void onBeginningOfSpeech() { }
        @Override public void onRmsChanged(float loudness) { tell("level", String.valueOf(loudness)); }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onEndOfSpeech() { }
        @Override public void onEvent(int type, Bundle params) { }
    }

    // ---- Google ----

    private void chooseAccount() {
        try {
            startActivityForResult(AccountManager.newChooseAccountIntent(null, null, new String[] {GOOGLE}, null, null, null, null), ACCOUNT);
        } catch (ActivityNotFoundException none) {
            google(null, "setup");
        }
    }

    /** The first time, Google shows its own screen here and asks the person to allow it. */
    private void askGoogle(final String email) {
        AccountManager.get(this).getAuthToken(new Account(email, GOOGLE), FOLDER, null, this, new AccountManagerCallback<Bundle>() {
            @Override
            public void run(AccountManagerFuture<Bundle> answer) {
                String key = keyFrom(answer);
                if (key != null) Log.of(MainActivity.this).keepKey("google", email);
            }
        }, null);
    }

    private void quietKey(String stale) {
        String email = Log.of(this).key("google");
        if (email.isEmpty()) {
            google(null, "signed-out");
            return;
        }
        AccountManager accounts = AccountManager.get(this);
        if (!stale.isEmpty()) accounts.invalidateAuthToken(GOOGLE, stale);
        try {
            accounts.getAuthToken(new Account(email, GOOGLE), FOLDER, null, false, new AccountManagerCallback<Bundle>() {
                @Override
                public void run(AccountManagerFuture<Bundle> answer) { keyFrom(answer); }
            }, null);
        } catch (RuntimeException gone) {  // the account isn't on this phone any more
            google(null, "signed-out");
        }
    }

    /** Tells the page the key, or why there's none. */
    private String keyFrom(AccountManagerFuture<Bundle> answer) {
        String key = null, problem = null;
        try {
            key = answer.getResult().getString(AccountManager.KEY_AUTHTOKEN);
            if (key == null) problem = "signed-out";  // Google wants to ask the person something
        } catch (OperationCanceledException stopped) {
            problem = "stopped";
        } catch (IOException offline) {
            problem = "busy";
        } catch (AuthenticatorException refused) {
            android.util.Log.w("easyTrack", "Google refused", refused);
            problem = "setup";
        } catch (RuntimeException gone) {
            problem = "signed-out";
        }
        if (!isDestroyed()) google(key, problem);
        return key;
    }

    private void google(String key, String problem) {
        try {
            tell("google", new JSONObject().put("token", key).put("problem", problem).toString());
        } catch (org.json.JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    // ---- Files ----

    private void choose(Intent intent, int request) {
        try {
            startActivityForResult(intent.addCategory(Intent.CATEGORY_OPENABLE), request);
        } catch (ActivityNotFoundException none) {
            tell("failed", "This phone has no app for choosing files.");
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == LOCK) {
            unlocked(result == RESULT_OK);
            return;
        }
        if (request == ACCOUNT) {
            String email = result == RESULT_OK && data != null ? data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME) : null;
            if (email == null) google(null, "stopped"); else askGoogle(email);
            return;
        }
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        try {
            if (request == BACKUP) {
                backups.start(data.getData());
                tell("backup-on", "");
            } else if (request == SAVE && fileText != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    out.write(fileText.getBytes("UTF-8"));
                }
                fileText = null;
                tell("saved", "File saved");
            } else if (request == OPEN || request == STATEMENT || request == PICTURE) {
                ByteArrayOutputStream all = new ByteArrayOutputStream();
                try (InputStream in = getContentResolver().openInputStream(data.getData())) {
                    byte[] part = new byte[65536];
                    for (int size; (size = in.read(part)) > 0; ) {
                        all.write(part, 0, size);
                        if (all.size() > 20000000) throw new IOException("too big");
                    }
                }
                if (request == OPEN) tell("file", all.toString("UTF-8"));
                else tell(request == STATEMENT ? "statement" : "picture", Base64.encodeToString(all.toByteArray(), Base64.NO_WRAP));
            }
        } catch (IOException | RuntimeException problem) {
            tell("failed", request == SAVE || request == BACKUP ? "Couldn't save the file. Try another folder." : "Couldn't open that file.");
        }
    }

    // ---- The rest of the phone ----

    @Override
    public void onBackPressed() {
        page.evaluateJavascript("goBack()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String moved) {
                if (!"true".equals(moved)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!locked) leftAt = SystemClock.elapsedRealtime();
        refused = false;
        if (recognizer != null) {
            stopVoice();
            tell("listen-failed", "Stopped listening.");
        }
    }

    @Override
    protected void onDestroy() {
        stopVoice();
        updates.close();
        page.destroy();
        super.onDestroy();
    }
}
