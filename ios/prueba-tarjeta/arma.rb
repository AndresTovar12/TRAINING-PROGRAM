require 'xcodeproj'
cual = ARGV[0]
Dir.chdir(__dir__)
proj = Xcodeproj::Project.new("Prueba-#{cual}.xcodeproj")
comun = { 'SWIFT_VERSION' => '5.0', 'MARKETING_VERSION' => '1.0', 'CURRENT_PROJECT_VERSION' => '1', 'CODE_SIGN_IDENTITY' => '-', 'CODE_SIGN_STYLE' => 'Manual', 'DEVELOPMENT_TEAM' => '', 'TARGETED_DEVICE_FAMILY' => '1' }
pon = ->(t, h) { t.build_configurations.each { |c| c.build_settings.merge!(comun).merge!(h) } }
app = proj.new_target(:application, 'Prueba', :ios, '17.0', nil, :swift)
ext = proj.new_target(:app_extension, 'EntrenoWidget', :ios, '17.0', nil, :swift)
ui = proj.new_target(:ui_test_bundle, 'PruebaUI', :ios, '17.0', nil, :swift)
g = proj.main_group
datos = g.new_file("#{cual}/EntrenoLiveActivity.swift")
app.add_file_references([datos, g.new_file('App/Prueba.swift')])
app.resources_build_phase.add_file_reference(g.new_file('App/caso.json'))
ext.add_file_references([datos, g.new_file("#{cual}/EntrenoWidget.swift")])
ui.add_file_references([g.new_file('UI/Toca.swift')])
pon.(app, 'PRODUCT_BUNDLE_IDENTIFIER' => 'mx.prueba.tarjeta', 'PRODUCT_NAME' => 'Prueba', 'GENERATE_INFOPLIST_FILE' => 'YES', 'INFOPLIST_KEY_NSSupportsLiveActivities' => 'YES', 'INFOPLIST_KEY_UILaunchScreen_Generation' => 'YES', 'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks'])
pon.(ext, 'PRODUCT_BUNDLE_IDENTIFIER' => 'mx.prueba.tarjeta.EntrenoWidget', 'PRODUCT_NAME' => 'EntrenoWidget', 'INFOPLIST_FILE' => 'Widget-Info.plist', 'SKIP_INSTALL' => 'YES', 'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks'])
pon.(ui, 'PRODUCT_BUNDLE_IDENTIFIER' => 'mx.prueba.tarjeta.ui', 'PRODUCT_NAME' => 'PruebaUI', 'GENERATE_INFOPLIST_FILE' => 'YES', 'TEST_TARGET_NAME' => 'Prueba')
app.add_dependency(ext)
ui.add_dependency(app)
f = app.new_copy_files_build_phase('Embed Foundation Extensions')
f.symbol_dst_subfolder_spec = :plug_ins
f.add_file_reference(ext.product_reference, true).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
proj.save
s = Xcodeproj::XCScheme.new
s.add_build_target(app)
s.add_test_target(ui)
s.set_launch_target(app)
s.save_as(proj.path, 'Prueba', true)
