#!/bin/bash
# CONVIERTE EL PROYECTO DE IPHONE EN «TL PRUEBAS» (17 dic 2026). Solo lo corre `.github/workflows/ios-tl-pruebas.yml`, en la nube, después de `npx cap sync ios`.
# El repositorio guarda la app como «Training Lab» (com.traininglabapp.app): así la arma `.github/workflows/ios-testflight.yml` sin cambiar nada.
# Aquí, sobre la copia de la nube, se cambia lo que distingue a TL Pruebas:
#   · identificador com.traininglabapp.pruebas (la app, la pantalla bloqueada y el reloj; `agrega_extensiones.rb` lo toma de APP_BUNDLE);
#   · nombre «TL Pruebas» y el ícono con la franja naranja «PRUEBAS»;
#   · sin «Continuar con Apple», sin links de app.traininglabapp.com (esos abren Training Lab) y sin la vuelta de Google.
# Se detiene si algo no quedó como debe.
set -euo pipefail
NUEVO=com.traininglabapp.pruebas
PB=/usr/libexec/PlistBuddy

sed -i '' "s/PRODUCT_BUNDLE_IDENTIFIER = com.traininglabapp.app;/PRODUCT_BUNDLE_IDENTIFIER = $NUEVO;/g" ios/App/App.xcodeproj/project.pbxproj
$PB -c "Set :CFBundleDisplayName TL Pruebas" ios/App/App/Info.plist
$PB -c "Delete :CFBundleURLTypes" ios/App/App/Info.plist || true
$PB -c "Set :WKCompanionAppBundleIdentifier $NUEVO" ios/App/TrainingLabWatch/Info.plist
$PB -c "Set :CFBundleDisplayName TL Pruebas" ios/App/TrainingLabWatch/Info.plist
$PB -c "Delete :com.apple.developer.applesignin" ios/App/App/App.entitlements || true
$PB -c "Delete :com.apple.developer.associated-domains" ios/App/App/App.entitlements || true
if [ -f ios/App/App/capacitor.config.json ]; then
  sed -i '' -e "s/\"appId\": *\"com.traininglabapp.app\"/\"appId\": \"$NUEVO\"/" -e 's/"appName": *"Training Lab"/"appName": "TL Pruebas"/' ios/App/App/capacitor.config.json
fi
cp ios/ci/tl-pruebas/AppIcon-512@2x.png ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
cp ios/ci/tl-pruebas/icon-reloj.png ios/App/TrainingLabWatch/Assets.xcassets/AppIcon.appiconset/icon.png

# Revisión: nada de Training Lab debe quedar.
if grep -q "com.traininglabapp.app" ios/App/App.xcodeproj/project.pbxproj ios/App/TrainingLabWatch/Info.plist; then
  echo "ERROR: todavía queda com.traininglabapp.app en el proyecto"; exit 1
fi
[ "$($PB -c 'Print :CFBundleDisplayName' ios/App/App/Info.plist)" = "TL Pruebas" ] || { echo "ERROR: el nombre no quedó"; exit 1; }
echo "TL Pruebas: proyecto convertido ($NUEVO)"
