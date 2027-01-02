#!/bin/sh
# Makes public/exam-hall.apk. Works on Ubuntu, also in WSL on Windows. Install the tools once:
# sudo apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 android-framework-res openjdk-17-jdk-headless
set -e
cd "$(dirname "$0")"
rm -rf build
mkdir -p build/classes

aapt package -M AndroidManifest.xml -S res -I /usr/share/android-framework-res/framework-res.apk -F build/app.apk
javac -nowarn -source 8 -target 8 -bootclasspath /usr/lib/android-sdk/platforms/android-23/android.jar -d build/classes src/*.java
dalvik-exchange --dex --output=build/classes.dex build/classes
cd build
aapt add app.apk classes.dex
zipalign -f 4 app.apk ready.apk
apksigner sign --ks ../key/exam-hall.jks --ks-pass file:../key/password.txt --v4-signing-enabled false \
  --out ../../public/exam-hall.apk ready.apk
