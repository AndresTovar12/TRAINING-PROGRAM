import UIKit
import Capacitor

/// La pantalla principal de la app: igual que la de Capacitor, pero registra los puentes propios: la pantalla bloqueada (`EntrenoLivePlugin`), el reloj (`EntrenoWatchPlugin`) el sensor de movimiento (`MovimientoPlugin`) el carrete de la hoja de compartir (`CarretePlugin`) y la carrera nativa (`CarreraPlugin`).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(EntrenoLivePlugin())
        bridge?.registerPluginInstance(EntrenoWatchPlugin())
        bridge?.registerPluginInstance(MovimientoPlugin())
        bridge?.registerPluginInstance(CarretePlugin())
        bridge?.registerPluginInstance(CompraApplePlugin())
        // La carrera con mapa en Swift (Entrega 2, 10 dic 2026): `CarreraEnVivo.swift`.
        bridge?.registerPluginInstance(CarreraPlugin())
    }
}
