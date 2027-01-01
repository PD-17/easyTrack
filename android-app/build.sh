#!/bin/bash
# Builds easyTrack.apk on Ubuntu, without Android Studio or Gradle. First:
#   sudo apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java openjdk-21-jdk-headless
# signing/easytrack.jks signs every version. Keep it: Android only installs an update over the app if it's signed with the same file.
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir "$TMP/classes" "$TMP/apk"
aapt package -f -m -J "$TMP" -M android/AndroidManifest.xml -S android/res -I $JAR
javac -nowarn -Xlint:-options -proc:none -source 8 -target 8 -encoding UTF-8 -bootclasspath $JAR -d "$TMP/classes" "$TMP/app/easytrack/personal/R.java" android/src/app/easytrack/personal/*.java
dalvik-exchange --dex --min-sdk-version=26 --output="$TMP/apk/classes.dex" "$TMP/classes"
aapt package -f -M android/AndroidManifest.xml -S android/res -A app -I $JAR -0 arsc -F "$TMP/raw.apk" "$TMP/apk"
zipalign -f 4 "$TMP/raw.apk" "$TMP/aligned.apk"
apksigner sign --ks signing/easytrack.jks --ks-pass file:signing/password.txt --out easyTrack.apk "$TMP/aligned.apk"
rm -f easyTrack.apk.idsig
apksigner verify --verbose --min-sdk-version 26 easyTrack.apk 2>/dev/null | head -5
ls -l easyTrack.apk
