import UIKit
import Capacitor

/// La pantalla principal de la app: igual que la de Capacitor, pero registra los puentes propios: la pantalla bloqueada (`EntrenoLivePlugin`), el reloj (`EntrenoWatchPlugin`) el sensor de movimiento (`MovimientoPlugin`) el carrete de la hoja de compartir (`CarretePlugin`), la carrera nativa (`CarreraPlugin`) y la imagen de arranque (`ImagenDeArranquePlugin`).
class MainViewController: CAPBridgeViewController {
    /// LA IMAGEN DE ARRANQUE, PUESTA DESDE EL PRIMER CUADRO (FALLA 1, 16 dic 2026). En el build 191 el azul del arranque se desvanecía a gris ~0.3 s y luego
    /// volvía: el plugin `@capacitor/splash-screen` pone su imagen con `DispatchQueue.main.async` y toma el tamaño de `delegate?.window`, que con
    /// `SceneDelegate` es nil. Mientras tanto se veía la web, gris (`ios.backgroundColor`). Aquí la imagen (la misma de `LaunchScreen.storyboard`) se pone en
    /// `viewDidLoad`, antes del primer cuadro, pegada a las orillas con Auto Layout (en `viewDidLoad` el tamaño todavía es cero). La quita la web cuando su
    /// pantalla azul, idéntica, ya está pintada (`src/lib/nativo.js`). Si en 10 s nadie la quitó, se quita sola.
    private var imagenDeArranque: UIImageView?

    override func viewDidLoad() {
        super.viewDidLoad()
        let imagen = UIImageView(image: UIImage(named: "Splash"))
        imagen.contentMode = .scaleAspectFill
        imagen.clipsToBounds = true
        imagen.isUserInteractionEnabled = false
        imagen.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(imagen)
        NSLayoutConstraint.activate([
            imagen.topAnchor.constraint(equalTo: view.topAnchor),
            imagen.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            imagen.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            imagen.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        imagenDeArranque = imagen
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in self?.quitaImagenDeArranque() }
    }

    /// Quita la imagen de arranque, sin animación. Se puede llamar las veces que sea.
    func quitaImagenDeArranque() {
        imagenDeArranque?.removeFromSuperview()
        imagenDeArranque = nil
    }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(EntrenoLivePlugin())
        bridge?.registerPluginInstance(EntrenoWatchPlugin())
        bridge?.registerPluginInstance(MovimientoPlugin())
        bridge?.registerPluginInstance(CarretePlugin())
        // La compra con Apple (`CompraApplePlugin.swift`) no se compila ni se registra hasta la versión 2 (ver CLAUDE.md).
        // La carrera con mapa en Swift (Entrega 2, 10 dic 2026): `CarreraEnVivo.swift`.
        bridge?.registerPluginInstance(CarreraPlugin())
        bridge?.registerPluginInstance(ImagenDeArranquePlugin())
    }
}

/// Desde la web: `ImagenDeArranque.quita()` (`src/lib/nativo.js`). Va en este archivo porque solo habla con `MainViewController`.
@objc(ImagenDeArranquePlugin)
public class ImagenDeArranquePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ImagenDeArranquePlugin"
    public let jsName = "ImagenDeArranque"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "quita", returnType: CAPPluginReturnPromise)
    ]

    @objc func quita(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            (self?.bridge?.viewController as? MainViewController)?.quitaImagenDeArranque()
            call.resolve()
        }
    }
}
