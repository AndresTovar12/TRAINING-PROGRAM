# Agrega al proyecto de Xcode las piezas que Capacitor no trae: la extensión de pantalla bloqueada (Live Activity) y, si existe, la app del Apple Watch.
# Se corre en la nube justo antes de compilar (ver .github/workflows/ios-testflight.yml). Es idempotente: si ya están, no las repite.
# Usa la librería `xcodeproj` (la misma de CocoaPods).
require 'xcodeproj'

RUTA = 'ios/App/App.xcodeproj'
EQUIPO = 'UQ99Q69ULQ'
# Training Lab por omisión; TL Completa lo cambia con APP_BUNDLE (ver ios/ci/tl-pruebas.sh).
BUNDLE = ENV.fetch('APP_BUNDLE', 'com.traininglabapp.app')

proj = Xcodeproj::Project.open(RUTA)
app = proj.targets.find { |t| t.name == 'App' } or abort 'No encuentro el objetivo App'
grupo_app = proj.main_group['App'] or abort 'No encuentro el grupo App'

# --- Archivos nuevos del objetivo App (la app) -------------------------------------------------
def agrega_fuente(grupo, objetivo, nombre)
  return grupo.files.find { |f| f.path == nombre } if grupo.files.any? { |f| f.path == nombre }
  ref = grupo.new_file(nombre)
  objetivo.add_file_references([ref])
  ref
end

compartido = nil
# VERSIÓN 1, SIN COBROS (21 dic 2026): `CompraApplePlugin.swift` (StoreKit) sigue en el repositorio pero NO se compila: es de la versión 2. Los dos armados revisan que no venga.
# La carrera con mapa en Swift (Entrega 2, 10 dic 2026): el control, la pantalla, el mapa, el puente con la página y lo que publica fuera de la app.
%w[EntrenoLiveActivity.swift EntrenoLivePlugin.swift EntrenoWatchPlugin.swift MovimientoPlugin.swift CarretePlugin.swift ComponeVideo.swift MainViewController.swift
   CarreraEnVivo.swift ModeloDePantalla.swift MapaDelTracker.swift VistasDeCarrera.swift PantallaDeCarreraNativa.swift CarreraPlugin.swift PublicaCarrera.swift].each do |n|
  ref = agrega_fuente(grupo_app, app, n)
  compartido = ref if n == 'EntrenoLiveActivity.swift'
end

# --- El motor de la carrera (Entrega 2): los MISMOS archivos del paquete `ios/MotorDeCarrera` (el que se compara con el de JS en `npm run pruebas`),
# compilados dentro de la app. Un grupo que apunta a esa carpeta: no hay copias.
grupo_motor = proj.main_group['MotorDeCarrera'] || proj.main_group.new_group('MotorDeCarrera', '../MotorDeCarrera/Sources/MotorDeCarrera')
%w[Numeros.swift Ruta.swift Sensor.swift Marcha.swift Carrera.swift Traza.swift].each { |n| agrega_fuente(grupo_motor, app, n) }

# --- El sonido del aviso de 3 segundos (1 dic 2026): 3 pitidos cortos y uno largo. iOS solo suena un aviso con un sonido que venga DENTRO de la app.
%w[cuenta-regresiva.caf].each do |n|
  next if grupo_app.files.any? { |f| f.path == n }
  ref = grupo_app.new_file(n)
  app.resources_build_phase.add_file_reference(ref, true)
end

# --- La extensión de pantalla bloqueada --------------------------------------------------------
unless proj.targets.any? { |t| t.name == 'EntrenoWidget' }
  ext = proj.new_target(:app_extension, 'EntrenoWidget', :ios, '16.2', proj.products_group, :swift)
  grupo_ext = proj.main_group.new_group('EntrenoWidget', 'EntrenoWidget')
  grupo_ext.new_file('Info.plist')
  fuente = grupo_ext.new_file('EntrenoWidget.swift')
  ext.add_file_references([fuente, compartido])
  ext.resources_build_phase.add_file_reference(grupo_ext.new_file('PrivacyInfo.xcprivacy'), true)
  ext.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{BUNDLE}.EntrenoWidget"
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = 'EntrenoWidget/Info.plist'
    s['SWIFT_VERSION'] = '5.0'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = '16.2'
    s['TARGETED_DEVICE_FAMILY'] = '1'
    s['DEVELOPMENT_TEAM'] = EQUIPO
    s['CODE_SIGN_STYLE'] = 'Automatic'
    s['SKIP_INSTALL'] = 'YES'
    s['MARKETING_VERSION'] = '1.0'
    s['CURRENT_PROJECT_VERSION'] = '1'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  end
  app.add_dependency(ext)
  embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
  bf = embed.add_file_reference(ext.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  puts 'Extensión EntrenoWidget agregada'
end

# --- La app del Apple Watch ---------------------------------------------------------------------
unless proj.targets.any? { |t| t.name == 'TrainingLabWatch' }
  reloj = proj.new_target(:application, 'TrainingLabWatch', :watchos, '10.0', proj.products_group, :swift)
  grupo_w = proj.main_group.new_group('TrainingLabWatch', 'TrainingLabWatch')
  grupo_w.new_file('Info.plist')
  grupo_w.new_file('TrainingLabWatch.entitlements')
  # Parte 3 (1 nov 2026, el reloj sin el iPhone): el plan en disco, el entreno, lo que mide y sus pantallas.
  fuentes = %w[
    TrainingLabWatchApp.swift ModeloDelEntreno.swift VistaDelEntreno.swift PlanDelReloj.swift EntrenoDelReloj.swift MedidorDelReloj.swift VistasDelReloj.swift
  ].map { |n| grupo_w.new_file(n) }
  reloj.add_file_references(fuentes)
  iconos = grupo_w.new_file('Assets.xcassets')
  reloj.resources_build_phase.add_file_reference(iconos)
  # La lista de datos que pide Apple: cada pieza lleva la suya (docs/app-store.md).
  reloj.resources_build_phase.add_file_reference(grupo_w.new_file('PrivacyInfo.xcprivacy'), true)
  reloj.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{BUNDLE}.watchkitapp"
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = 'TrainingLabWatch/Info.plist'
    s['CODE_SIGN_ENTITLEMENTS'] = 'TrainingLabWatch/TrainingLabWatch.entitlements'
    s['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
    s['SWIFT_VERSION'] = '5.0'
    s['SDKROOT'] = 'watchos'
    s['WATCHOS_DEPLOYMENT_TARGET'] = '10.0'
    s['TARGETED_DEVICE_FAMILY'] = '4'
    s['DEVELOPMENT_TEAM'] = EQUIPO
    s['CODE_SIGN_STYLE'] = 'Automatic'
    s['SKIP_INSTALL'] = 'YES'
    s['MARKETING_VERSION'] = '1.0'
    s['CURRENT_PROJECT_VERSION'] = '1'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks']
  end
  app.add_dependency(reloj)
  embed_w = app.new_copy_files_build_phase('Embed Watch Content')
  embed_w.dst_subfolder_spec = '16'
  embed_w.dst_path = '$(CONTENTS_FOLDER_PATH)/Watch'
  bw = embed_w.add_file_reference(reloj.product_reference, true)
  bw.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  puts 'App del reloj TrainingLabWatch agregada'
end

proj.save
puts 'Proyecto guardado'
