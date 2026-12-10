import UIKit
import AVFoundation
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Los pitidos del entreno (WebAudio) se callan con el interruptor de silencio si la app no declara que reproduce audio.
        // `.playback` los deja sonar siempre, y `.mixWithOthers` no corta la música (Spotify, Apple Music) del atleta.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        // Al correr el teléfono se sacude, y iOS ofrecía «Deshacer» (agitar para deshacer) en medio del entreno.
        application.applicationSupportsShakeToEdit = false
        // Lo que el Apple Watch terminó sin el iPhone se guarda en disco en cuanto llega, aunque la web todavía no corra (ver `EntrenoWatchPlugin.swift`).
        ReceptorDelReloj.compartido.arranca()
        // La carrera con mapa que iba cuando iOS cerró la app sigue donde iba (Entrega 2, `CarreraEnVivo.swift`); así también responde al botón de pausa
        // de la pantalla bloqueada aunque la página no haya cargado. El GPS se le vuelve a pedir cuando carga su plugin (`CarreraPlugin.load`).
        CarreraEnVivo.compartida.restaura()
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    // AVISOS DEL SERVIDOR (1 dic 2026): Apple le da al teléfono su dirección para recibir avisos y aquí se la pasamos al complemento de Capacitor
    // (`@capacitor/push-notifications`), que la entrega a la página (`src/lib/avisosPush.js`) para guardarla en `dispositivos_push`.
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
