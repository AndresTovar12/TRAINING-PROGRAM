#!/bin/bash
# Abre la app del reloj en el simulador de Apple con datos inventados y le toma fotos. Compila las MISMAS pantallas de ios/App/TrainingLabWatch.
set -uo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(cd "$AQUI/../../.." && pwd)"; T="${RUNNER_TEMP:-/tmp}/reloj"; SAL="$T/fotos"; APP="$T/Reloj.app"
mkdir -p "$T/src" "$SAL" "$APP"
cp "$RAIZ"/ios/App/TrainingLabWatch/*.swift "$T/src/"
python3 - "$T/src/ModeloDelEntreno.swift" "$AQUI/Demo.swift.txt" <<'PY'
import sys
f, d = sys.argv[1:]; s = open(f).read()
a = "    override init() {\n        super.init()\n"
assert s.count(a) == 1
s = s.replace(a, a + "        if let escena = Self.escena { montaEscena(escena); return }\n")
open(f, 'w').write(s + open(d).read())
PY
xcodebuild -version
SDK=$(xcrun --sdk watchsimulator --show-sdk-path); echo "SDK $SDK"
xcrun --sdk watchsimulator swiftc -parse-as-library -swift-version 5 -O -target "$(uname -m)-apple-watchos10.0-simulator" -sdk "$SDK" "$T"/src/*.swift -o "$APP/Reloj" || exit 1
cp "$RAIZ/ios/App/TrainingLabWatch/Info.plist" "$APP/Info.plist"
P() { /usr/libexec/PlistBuddy -c "$1" "$APP/Info.plist"; }
P "Set :CFBundleExecutable Reloj"; P "Set :CFBundleIdentifier com.traininglabapp.fotos"; P "Set :CFBundleName Reloj"; P "Set :CFBundlePackageType APPL"; P "Set :CFBundleDevelopmentRegion es"
P "Set :CFBundleShortVersionString 1.0"; P "Set :CFBundleVersion 219"; P "Delete :WKCompanionAppBundleIdentifier"; P "Add :WKWatchOnly bool true"; P "Add :MinimumOSVersion string 10.0"
P "Add :CFBundleSupportedPlatforms array"; P "Add :CFBundleSupportedPlatforms:0 string WatchSimulator"
codesign --force --sign - "$APP"
xcrun simctl list runtimes | grep -i watch; xcrun simctl list devicetypes | grep -i "46mm"
RT=$(xcrun simctl list runtimes available -j | python3 -c "import json,sys;r=[x for x in json.load(sys.stdin)['runtimes'] if 'watchOS' in x['identifier']];r.sort(key=lambda x:[int(n) for n in x['version'].split('.')]);print(r[-1]['identifier'] if r else '')")
[ -n "$RT" ] || { echo "no hay simulador de reloj"; exit 1; }
ID=""
for TIPO in $(xcrun simctl list devicetypes -j | python3 -c "import json,sys;print(' '.join(reversed([x['identifier'] for x in json.load(sys.stdin)['devicetypes'] if '46mm' in x['name']])))"); do
  ID=$(xcrun simctl create fotos "$TIPO" "$RT" 2>/dev/null) && { echo "reloj $TIPO con $RT"; break; }
done
[ -n "$ID" ] || { echo "no se pudo crear el reloj"; exit 1; }
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -2
xcrun simctl install "$ID" "$APP" || exit 1
HOY=$(date +%m%d); ANO=$(date +%Y)
sudo systemsetup -setusingnetworktime off >/dev/null 2>&1
N=0
for E in inicio inicio detalle serie descanso carrera fin; do   # la primera calienta el simulador
  N=$((N+1)); xcrun simctl terminate "$ID" com.traininglabapp.fotos 2>/dev/null
  sudo date "${HOY}0941${ANO}.05" >/dev/null
  SIMCTL_CHILD_ESCENA=$E xcrun simctl launch "$ID" com.traininglabapp.fotos -AppleLanguages "(es-MX)" -AppleLocale es_MX
  [ $N = 1 ] && sleep 25 || sleep 6
  xcrun simctl io "$ID" screenshot --type=png --mask=ignored "$SAL/$E.png"
done
sudo systemsetup -setusingnetworktime on >/dev/null 2>&1; sudo sntp -sS time.apple.com >/dev/null 2>&1
sips -g pixelWidth -g pixelHeight "$SAL"/*.png
