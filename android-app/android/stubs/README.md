Only the names and shapes of what Health.java uses from newer Android versions, written by hand, so the app can be compiled against android-23.
They are never put in the APK: the phone has the real ones. `android-tests/robolectric/HealthTest.java` runs Health.java against the real Android 14 classes.
