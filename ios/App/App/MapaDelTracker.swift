import UIKit
import MapKit
import CoreLocation

/* EL MAPA DE LA CARRERA NATIVA, DETRÁS DE SU PROPIA INTERFAZ (Entrega 2, 10 dic 2026).
   La pantalla (`VistasDeCarrera.swift`) solo habla con `MapaDelTracker`. Hoy lo cumple `MapaDeApple` (MapKit); en la Entrega 3, uno de MapLibre, sin tocar la
   pantalla. Reglas:
     a) NO SE DESTRUYE mientras la app está abierta: es UNO (`MapaDeApple.compartido`, se crea al cargar la app), aparte del mapa del plugin
        `@capgo/capacitor-native-map` que usan el resumen y el paso con GPS del plan (son dos `MKMapView` distintos y cada uno es de su dueño). Oculto (detrás
        de los números, o la app al fondo): no mueve la cámara ni usa la brújula (el cuadro por cuadro se detiene).
     b) LA CÁMARA LA ESCRIBE UNA SOLA MANO, cuadro por cuadro (`CADisplayLink`), igual que `SeguidorDeCamara` del parche del mapa de la página (27-30 oct
        2026; revisión de la Entrega 2, punto A): el centro se desliza del punto anterior al nuevo en el tiempo que hubo entre los dos puntos del GPS; el giro, la
        inclinación y la distancia se acercan poco a poco. Nada de `UIView.animate` sobre la cámara mientras sigue: se pisaban.
        La brújula: TODAS sus lecturas, suavizadas 0.4 por lectura por el camino corto; a más de 2 m/s gira el rumbo del GPS. La cámara se escribe solo si cambió
        algo que se note (medio punto en pantalla, 0.2° de giro o de inclinación, 0.5 % de distancia): así no tiembla ni ahoga a MapKit. El punto y el cono se
        mueven en ese mismo cuadro: nunca se separan de la cámara.
   Lo de siempre del mapa de la página: la línea «con brillo» (halo, borde oscuro y la línea en degradado), el punto blanco de la salida, el punto del corredor
   con su círculo de precisión y su cono, 2D/3D, norte arriba, tipo de mapa y «volver a mí» si lo movió con el dedo. */

protocol MapaDelTracker: AnyObject {
    /// La vista del mapa (la pone la pantalla detrás de todo).
    var vista: UIView { get }
    /// Visible (sigue al corredor y gira con la brújula) u oculto (quieto, sin brújula). Nunca se destruye.
    func activa(_ si: Bool)
    /// La ruta (las muestras de la carrera; vacía antes de salir).
    func ponRuta(_ muestras: [Muestra])
    /// Dónde está el corredor (o el punto azul antes de salir).
    func ponCorredor(_ p: Punto?)
    /// El panel de abajo (alto desde el fondo de la pantalla, en puntos) y la barra de la app que tapa la parte de abajo (antes de salir; corriendo, 0). El
    /// corredor queda centrado en lo que se ve arriba del panel y el logo de Apple justo arriba de él.
    func ponPanel(_ alto: CGFloat, barra: CGFloat)
    /// 'Normal' | 'Satellite' | 'Hybrid'.
    func ponTipo(_ tipo: String)
    func pon3D(_ si: Bool)
    func ponNorteArriba(_ si: Bool)
    /// Vuelve a seguir al corredor (si lo movió con el dedo).
    func recentra()
    /// Avisa si sigue al corredor y hacia dónde mira el mapa (para la flecha y la aguja de la brújula).
    var alCambiar: ((_ siguiendo: Bool, _ rumbo: Double) -> Void)? { get set }
}

private let azul = UIColor(red: 0x2F / 255, green: 0x55 / 255, blue: 0xF0 / 255, alpha: 1)
private let azulClaro = UIColor(red: 0x7F / 255, green: 0xA0 / 255, blue: 0xFF / 255, alpha: 1)
private let bordeOscuro = UIColor(red: 0x0B / 255, green: 0x0C / 255, blue: 0x12 / 255, alpha: 1)

/// Una capa de la línea «con brillo» (0 halo, 1 borde, 2 línea).
final class LineaDeRuta: MKPolyline { var capa = 0 }
final class SalidaDeRuta: MKPointAnnotation {}

/// El contenedor recorta y acomoda el mapa cada vez que cambia de tamaño.
private final class ContenedorDelMapa: UIView {
    var alAcomodar: (() -> Void)?
    override func layoutSubviews() { super.layoutSubviews(); alAcomodar?() }
}

/// El corredor (copia de `VistaDelCorredor` del parche del mapa): halo azul, aro blanco, punto azul y el cono de dirección con degradado. No recibe toques.
final class MarcadorDelCorredor: UIView {
    private let cono = CALayer()
    private let formaDelCono = CAShapeLayer()
    private let degradado = CAGradientLayer()
    private var aberturaActual: Double = -1
    private let haloFijo = CAShapeLayer()
    private let haloDePrecision = CAShapeLayer()
    private var radioDelHalo: CGFloat = -1
    private static let lado: CGFloat = 140

    init() {
        super.init(frame: CGRect(x: 0, y: 0, width: MarcadorDelCorredor.lado, height: MarcadorDelCorredor.lado))
        isUserInteractionEnabled = false
        backgroundColor = .clear
        let medio = CGPoint(x: bounds.midX, y: bounds.midY)
        cono.frame = bounds
        degradado.frame = bounds
        degradado.type = .radial
        degradado.colors = [azul.withAlphaComponent(0.55).cgColor, azul.withAlphaComponent(0).cgColor]
        degradado.startPoint = CGPoint(x: 0.5, y: 0.5)
        degradado.endPoint = CGPoint(x: 1, y: 1)
        degradado.mask = formaDelCono
        formaDelCono.frame = bounds
        haloDePrecision.fillColor = azul.withAlphaComponent(0.12).cgColor
        haloDePrecision.strokeColor = azul.withAlphaComponent(0.35).cgColor
        haloDePrecision.lineWidth = 1
        haloDePrecision.isHidden = true
        layer.addSublayer(haloDePrecision)
        cono.addSublayer(degradado)
        layer.addSublayer(cono)
        let circulo = { (radio: CGFloat, color: UIColor) -> CAShapeLayer in
            let c = CAShapeLayer()
            c.path = UIBezierPath(arcCenter: medio, radius: radio, startAngle: 0, endAngle: .pi * 2, clockwise: true).cgPath
            c.fillColor = color.cgColor
            return c
        }
        haloFijo.path = UIBezierPath(arcCenter: medio, radius: 22, startAngle: 0, endAngle: .pi * 2, clockwise: true).cgPath
        haloFijo.fillColor = azul.withAlphaComponent(0.18).cgColor
        layer.addSublayer(haloFijo)
        let aro = circulo(10, .white)
        aro.shadowColor = UIColor.black.cgColor
        aro.shadowOpacity = 0.3
        aro.shadowRadius = 3
        aro.shadowOffset = CGSize(width: 0, height: 1)
        layer.addSublayer(aro)
        layer.addSublayer(circulo(7.5, azul))
        ponCono(visible: false)
    }

    required init?(coder: NSCoder) { fatalError("no se usa desde un storyboard") }

    /// `nil`: el halo fijo. Con un radio (puntos): el círculo de precisión del GPS de ese tamaño.
    func ponHalo(radio: CGFloat?) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        if let r = radio, r > 22 {
            haloFijo.isHidden = true
            haloDePrecision.isHidden = false
            if abs(r - radioDelHalo) > 0.5 {
                radioDelHalo = r
                haloDePrecision.path = UIBezierPath(arcCenter: CGPoint(x: bounds.midX, y: bounds.midY), radius: r, startAngle: 0, endAngle: .pi * 2, clockwise: true).cgPath
            }
        } else {
            haloFijo.isHidden = false
            haloDePrecision.isHidden = true
        }
        CATransaction.commit()
    }

    /// Gira el cono `grados` (0 = hacia arriba de la pantalla) y lo abre `abertura` grados hacia cada lado.
    func ponCono(visible: Bool, grados: Double = 0, abertura: Double = 30) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        cono.isHidden = !visible
        if visible {
            if abs(abertura - aberturaActual) > 1 {
                aberturaActual = abertura
                let medio = CGPoint(x: bounds.midX, y: bounds.midY)
                let arriba = -Double.pi / 2
                let a = abertura * .pi / 180
                let ruta = UIBezierPath()
                ruta.move(to: medio)
                ruta.addArc(withCenter: medio, radius: bounds.width / 2, startAngle: CGFloat(arriba - a), endAngle: CGFloat(arriba + a), clockwise: true)
                ruta.close()
                formaDelCono.path = ruta.cgPath
            }
            cono.setAffineTransform(CGAffineTransform(rotationAngle: CGFloat(grados * .pi / 180)))
        }
        CATransaction.commit()
    }
}

final class MapaDeApple: NSObject, MapaDelTracker, MKMapViewDelegate, CLLocationManagerDelegate, UIGestureRecognizerDelegate {
    /// UNO para toda la app (regla a). Se crea al cargar la app (`CarreraPlugin.load`): al abrir la carrera ya está.
    static let compartido = MapaDeApple()

    private let contenedor = ContenedorDelMapa()
    private let mapa = MKMapView()
    private let marcador = MarcadorDelCorredor()
    var vista: UIView { contenedor }
    var alCambiar: ((_ siguiendo: Bool, _ rumbo: Double) -> Void)?

    private var activo = false
    private(set) var siguiendo = true
    private var en3d = false
    private var norteArriba = false
    private var corredor: Punto?
    private var panel: CGFloat = 0
    private var barra: CGFloat = 0
    /// El tamaño fijo del mapa (revisión del build 168): con el que se midió la distancia de la cámara. Si alguna vez cambia, se vuelve a medir.
    private var tamanoMedido: CGSize = .zero
    /// La precarga (al abrir la app, sin que se vea): el lugar donde se pone la cámara y a quién avisar cuando el mapa terminó de dibujarse.
    private var precargaEn: CLLocationCoordinate2D?
    private var alTerminarPrecarga: (() -> Void)?
    private let brujula = CLLocationManager()
    /// La brújula suavizada (0.4 por lectura) y su error (grados): el cono se abre más cuanto menos segura.
    private var brujulaSuave: Double?
    private var errorDeBrujula: Double?
    /// Hacia dónde se mueve según el GPS (solo a más de 2 m/s): entonces gira el mapa el GPS y no la brújula.
    private var rumboGps: Double?
    private var precisionGps: Double?

    // La cámara (como `SeguidorDeCamara`): lo que se pidió y por dónde va.
    private var enlace: CADisplayLink?
    private var desde = CLLocationCoordinate2D()
    private var hacia = CLLocationCoordinate2D()
    private var centro = CLLocationCoordinate2D()
    private var inicio: CFTimeInterval = 0
    private var duracion: Double = 0
    private var ultimoPunto: CFTimeInterval = 0
    /// La distancia de la cámara (m): la de ~160 m de ancho de pantalla, medida una vez (`calibra`).
    private var distancia: Double = 0
    private var giro: Double = 0
    private var giroActual: Double = 0
    private var inclinacionActual: Double = 0
    private var distanciaActual: Double = 0
    private var giroDelCono: Double?
    private var regresoDesde: CLLocationCoordinate2D?
    private var regresoInicio: CFTimeInterval = 0
    private var ultimoPuntoEscrito: CGPoint?
    private var ultimoGiroEscrito: Double = .nan
    private var ultimaInclinacionEscrita: Double = .nan
    private var ultimaDistanciaEscrita: Double = .nan
    private var congeladoHasta: CFTimeInterval = 0
    private var ultimoGiroAvisado: Double = .nan
    /// La cámara todavía no se ha puesto desde que se abrió (o se volvió a enseñar): la primera va sin animación.
    private var primera = true
    /// Se enseñó sin ninguna lectura de la brújula: la primera se toma tal cual, sin deslizar (revisión de 8ba8d1a).
    private var esperaPrimeraLectura = false
    /// El tipo de mapa que tiene puesto y desde cuándo está a la vista: cambiar de tipo congela la cámara 1 s, pero nunca al crear ni al abrir.
    private var tipoPuesto: String?
    private var activoDesde: CFTimeInterval = 0

    private var rutaPuesta: [Muestra] = []
    private var rutaPendiente: [Muestra]?
    private var capas: [LineaDeRuta] = []
    private let salida = SalidaDeRuta()
    private var conSalida = false
    private var ultimoEnvioDeRuta = Date.distantPast

    private static let anchoVisibleM = 160.0
    private static let angulo3D = 45.0
    private static let velocidadParaRumboGps = 2.0
    /// La ruta se dibuja con a lo mucho estos puntos (`MAX_PUNTOS_RUTA`): una carrera larga junta miles y al mapa le bastan unos cientos.
    private static let maxPuntosDeRuta = 700

    private override init() {
        super.init()
        contenedor.backgroundColor = UIColor(red: 0x1B / 255, green: 0x1F / 255, blue: 0x2E / 255, alpha: 1)
        contenedor.clipsToBounds = true
        contenedor.alAcomodar = { [weak self] in self?.acomoda() }
        mapa.delegate = self
        mapa.overrideUserInterfaceStyle = .dark
        mapa.showsCompass = false
        mapa.showsScale = false
        mapa.showsTraffic = false
        mapa.showsBuildings = true
        mapa.showsUserLocation = false
        mapa.isRotateEnabled = false
        mapa.isPitchEnabled = false
        mapa.pointOfInterestFilter = .excludingAll
        contenedor.addSubview(mapa)
        marcador.isHidden = true
        contenedor.addSubview(marcador)
        // Si lo mueve con el dedo, deja de seguir (la flecha se vacía); tocarla vuelve.
        for g in [UIPanGestureRecognizer(target: self, action: #selector(dedo(_:))), UIPinchGestureRecognizer(target: self, action: #selector(dedo(_:)))] {
            g.delegate = self
            mapa.addGestureRecognizer(g)
        }
        brujula.delegate = self
        brujula.headingFilter = kCLHeadingFilterNone
        ponTipo("Normal")
        // Abre donde estaba (o todo México, sin datos).
        if let c = CarreraEnVivo.compartida.ultimoLugar() {
            mapa.setRegion(MKCoordinateRegion(center: c, latitudinalMeters: 400, longitudinalMeters: 400), animated: false)
        } else {
            mapa.setRegion(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 23.6, longitude: -102.5), latitudinalMeters: 2_000_000, longitudinalMeters: 2_000_000), animated: false)
        }
        let camara = mapa.camera
        centro = camara.centerCoordinate; desde = centro; hacia = centro
        distanciaActual = camara.centerCoordinateDistance
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.alFondo() }
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.alVolver() }
        // La brújula, encendida mientras la app esté al frente (como el mapa de la página): al abrir el mapa ya sabe hacia dónde mira el iPhone.
        if UIApplication.shared.applicationState != .background { enciendeBrujula() }
    }

    // MARK: Lo que pide la pantalla

    func activa(_ si: Bool) {
        guard si != activo else { return }
        activo = si
        if si {
            activoDesde = CACurrentMediaTime()
            if let r = rutaPendiente { rutaPendiente = nil; dibujaRuta(r) }
            // Abre mirando hacia donde mira el iPhone AHORA (no con un rumbo viejo que luego gira); sin lectura todavía, la primera se toma tal cual.
            if !norteArriba, rumboGps == nil {
                if let b = brujulaSuave { giro = b; esperaPrimeraLectura = false } else { esperaPrimeraLectura = true }
            }
            // Al enseñarse, la cámara va directo al corredor (sin animación) y de ahí sigue cuadro por cuadro.
            primera = true
            if corredor != nil { llegaYa() }
            arranca()
        } else {
            para()
        }
    }

    private var activoAntesDelFondo = false
    private func alFondo() {
        activoAntesDelFondo = activo
        activa(false)
        apagaBrujula()
        // Al volver, la brújula empieza de nuevo (no con lo que marcaba antes de irse).
        brujulaSuave = nil
    }
    private func alVolver() {
        enciendeBrujula()
        if activoAntesDelFondo { activa(true) }
    }

    func ponRuta(_ muestras: [Muestra]) {
        guard activo else { rutaPendiente = muestras; return }
        // A lo mucho una vez por segundo (como la página): la cámara y el punto sí se mueven con cada punto.
        guard Date().timeIntervalSince(ultimoEnvioDeRuta) >= 1 || muestras.count < 2 || rutaPuesta.count < 2 else { rutaPendiente = muestras; return }
        dibujaRuta(muestras)
    }

    func ponCorredor(_ p: Punto?) {
        if let r = rutaPendiente, activo, Date().timeIntervalSince(ultimoEnvioDeRuta) >= 1 { rutaPendiente = nil; dibujaRuta(r) }
        corredor = p
        guard let p = p else { marcador.isHidden = true; return }
        let donde = CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)
        precisionGps = p.precision
        // A más de 2 m/s gira el rumbo del GPS (como Apple Maps al manejar); lento o parado, la brújula. El cambio se suaviza igual (0.4).
        if let v = p.vel, v > Self.velocidadParaRumboGps, let r = p.rumbo { rumboGps = r } else { rumboGps = nil }
        if !norteArriba, let r = rumboGps { giro = acerca(giro, a: r) }
        // El centro se desliza desde donde va AHORA hasta el punto nuevo, en el tiempo que hubo entre los dos puntos del GPS (entre 0 y 3 s).
        let ahora = CACurrentMediaTime()
        let entre = ultimoPunto > 0 ? min(3, max(0, ahora - ultimoPunto)) : 0
        ultimoPunto = ahora
        desde = centro
        hacia = donde
        inicio = ahora
        duracion = entre
        if distancia == 0 { calibra(en: donde) }
        marcador.isHidden = false
        if primera || !activo { llegaYa() }
        if activo { arranca() }
    }

    func ponPanel(_ alto: CGFloat, barra nuevaBarra: CGFloat) {
        guard abs(alto - panel) > 0.5 || abs(nuevaBarra - barra) > 0.5 else { return }
        panel = alto
        barra = nuevaBarra
        acomoda()
        if activo, corredor != nil { ultimoPuntoEscrito = nil; pinta() }
    }

    func ponTipo(_ tipo: String) {
        // Un segundo con la cámara quieta: MapKit alcanza a bajar las imágenes del tipo nuevo (corriendo, el satelital no terminaba de aparecer). Solo si el tipo
        // cambia de verdad con el mapa ya a la vista más de 1 s: al crearlo o al abrirlo, no (la cámara se quedaba congelada y luego brincaba; revisión del
        // build 166).
        let antes = tipoPuesto
        tipoPuesto = tipo
        guard tipo != antes else { return }
        if antes != nil, activo, CACurrentMediaTime() - activoDesde > 1 { congeladoHasta = CACurrentMediaTime() + 1 }
        if #available(iOS 16.0, *) {
            switch tipo {
            case "Satellite": mapa.preferredConfiguration = MKImageryMapConfiguration(elevationStyle: .realistic)
            case "Hybrid":
                let h = MKHybridMapConfiguration(elevationStyle: .realistic)
                h.pointOfInterestFilter = .includingAll
                mapa.preferredConfiguration = h
            default:
                let s = MKStandardMapConfiguration(elevationStyle: .realistic, emphasisStyle: .default)
                s.pointOfInterestFilter = .excludingAll
                s.showsTraffic = false
                mapa.preferredConfiguration = s
            }
        } else {
            mapa.mapType = tipo == "Satellite" ? .satellite : tipo == "Hybrid" ? .hybrid : .standard
            // El híbrido lleva los nombres de lugares y calles encima; los otros, el mapa limpio.
            mapa.pointOfInterestFilter = tipo == "Hybrid" ? .includingAll : .excludingAll
        }
    }

    /// 2D o 3D: la inclinación se acerca sola, cuadro por cuadro.
    func pon3D(_ si: Bool) {
        en3d = si
        if !siguiendo {
            // Suelto, la cámara es del dedo: se inclina una vez, sin animación de UIKit.
            let c = mapa.camera.copy() as! MKMapCamera
            c.pitch = si ? Self.angulo3D : 0
            mapa.camera = c
        }
    }

    func ponNorteArriba(_ si: Bool) {
        norteArriba = si
        if si {
            giro = 0
            if !siguiendo { let c = mapa.camera.copy() as! MKMapCamera; c.heading = 0; mapa.camera = c }
        } else if let r = rumboGps ?? brujulaSuave {
            giro = r
        }
        avisa(forzado: true)
    }

    /// Vuelve a seguir: desde donde dejó el dedo la cámara (centro, zoom, inclinación, giro) se desliza al corredor en 0.8 s.
    func recentra() {
        guard !siguiendo else { return }
        let camara = mapa.camera
        regresoDesde = camara.centerCoordinate
        regresoInicio = CACurrentMediaTime()
        distanciaActual = camara.centerCoordinateDistance
        inclinacionActual = Double(camara.pitch)
        giroActual = camara.heading
        if distancia == 0, let p = corredor { calibra(en: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)) }
        siguiendo = true
        avisa(forzado: true)
    }

    // MARK: La precarga (revisión del build 168)
    /* La primera vez que se enseña, MapKit baja el mapa y se veían ~0.17 s de cuadrícula vacía. Al abrir la app, sin que se vea, se pone la cámara donde
       estuvo la persona (a 160 m) para que MapKit lo baje desde ya (`PantallaDeCarreraNativa.precarga`). Sin marcador y sin tocar `activo` ni `primera`. */

    /// Precarga en `lugar`; `alTerminar` cuando MapKit termina de dibujarlo (o nunca: quien la pide pone su tiempo límite).
    func precarga(en lugar: CLLocationCoordinate2D, alTerminar: @escaping () -> Void) {
        precargaEn = lugar
        alTerminarPrecarga = alTerminar
        acomoda()
    }

    /// Con el mapa ya medido, la cámara de la precarga. `true` si la puso.
    @discardableResult
    private func aplicaPrecarga() -> Bool {
        guard let lugar = precargaEn, !activo, mapa.bounds.width > 0, mapa.bounds.height > 0 else { return false }
        precargaEn = nil
        if distancia == 0 { calibra(en: lugar) }
        mapa.camera = MKMapCamera(lookingAtCenter: lugar, fromDistance: distancia > 0 ? distancia : 300, pitch: 0, heading: brujulaSuave ?? 0)
        return true
    }

    /// Ya no hace falta (se abrió el tracker): no se avisa nada.
    func cancelaPrecarga() {
        precargaEn = nil
        alTerminarPrecarga = nil
    }

    func mapViewDidFinishRenderingMap(_ mapView: MKMapView, fullyRendered: Bool) {
        guard fullyRendered, let f = alTerminarPrecarga else { return }
        alTerminarPrecarga = nil
        f()
    }

    // MARK: La cámara, cuadro por cuadro

    /* EL MAPA NUNCA CAMBIA DE TAMAÑO mientras la app está abierta, solo de lugar (revisión del build 168: al entrar al tracker desde otra pestaña el mapa
       brincaba a 0.881 de su tamaño; con la misma distancia de cámara, otro alto es otra escala y MapKit enseñaba un cuadro con la vieja). Mide siempre lo
       ancho del contenedor (la pantalla entera) y 1.1 veces su alto. Lo que se ve es el contenedor menos la barra de la app (antes de salir); el corredor
       queda centrado entre arriba y el panel visible (mitad = 0.45 de lo visible con el panel de siempre), y el logo y «Legal» de Apple justo arriba del panel
       (`layoutMargins`). Con ese tamaño y ese centro el mapa siempre cubre todo lo que se ve. */
    private func acomoda() {
        let b = contenedor.bounds
        guard b.width > 0, b.height > 0 else { return }
        let fijo = CGSize(width: b.width, height: (b.height * 1.1).rounded())
        let visible = b.height - barra
        let panelVisible = panel - barra
        let arriba = max(0, panelVisible - 0.1 * visible)
        let mitad = (arriba + (visible - panelVisible)) / 2
        let marco = CGRect(x: 0, y: (mitad - fijo.height / 2).rounded(), width: fijo.width, height: fijo.height)
        let abajo = marco.maxY - (b.height - panel)
        let margenes = UIEdgeInsets(top: max(0, -marco.minY) + 8, left: 8, bottom: max(8, abajo + 4), right: 8)
        let cambio = mapa.frame != marco || mapa.layoutMargins != margenes
        if mapa.frame != marco { mapa.frame = marco }
        if mapa.layoutMargins != margenes { mapa.layoutMargins = margenes }
        // El tamaño solo cambia si cambió el contenedor (nunca, con la app abierta): entonces la distancia de la cámara se vuelve a medir.
        if mapa.bounds.size != tamanoMedido { tamanoMedido = mapa.bounds.size; distancia = 0 }
        if aplicaPrecarga() { return }
        // Con tamaño por fin: si faltaba medir la distancia de la cámara (el mapa todavía medía 0 cuando llegó el punto), se mide y la cámara va directo.
        if distancia == 0, let p = corredor, mapa.bounds.width > 0, mapa.bounds.height > 0 {
            calibra(en: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon))
            llegaYa()
            return
        }
        // Cambió el marco o los márgenes: la cámara se vuelve a escribir ya (no hasta el siguiente cambio que se note).
        if cambio, activo, siguiendo, corredor != nil { pinta(forzado: true) } else { colocaMarcador() }
    }

    /// La distancia de la cámara para ~160 m de ancho de pantalla (como el zoom 18.8 de la página). Se pone la región, se lee y se regresa la cámara: no se ve.
    /// Solo con el mapa ya medido (revisión del build 166): con 0 de ancho, `setRegion` daba una distancia sin sentido y el mapa abría a ~40 m. Sin tamaño se
    /// deja en 0 y lo mide `acomoda` en cuanto lo tenga.
    private func calibra(en donde: CLLocationCoordinate2D) {
        guard mapa.bounds.width > 0, mapa.bounds.height > 0 else { return }
        let ancho = Double(mapa.bounds.width)
        let alto = Double(mapa.bounds.height)
        let antes = mapa.camera.copy() as? MKMapCamera
        mapa.setRegion(MKCoordinateRegion(center: donde, latitudinalMeters: Self.anchoVisibleM * alto / ancho, longitudinalMeters: Self.anchoVisibleM), animated: false)
        distancia = max(150, mapa.camera.centerCoordinateDistance)
        if let antes = antes { mapa.camera = antes }
    }

    /// Todo llega de golpe: al abrir, al enseñarse o con el primer punto.
    private func llegaYa() {
        primera = false
        desde = hacia; centro = hacia; duracion = 0
        regresoDesde = nil
        distanciaActual = distancia > 0 ? distancia : distanciaActual
        inclinacionActual = en3d ? Self.angulo3D : 0
        giroActual = giro
        ultimoPuntoEscrito = nil
        guard activo, siguiendo else { colocaMarcador(); return }
        pinta(forzado: true)
    }

    private func arranca() {
        guard enlace == nil, activo else { return }
        let e = CADisplayLink(target: self, selector: #selector(cuadro))
        e.add(to: .main, forMode: .common)
        enlace = e
    }

    private func para() {
        enlace?.invalidate()
        enlace = nil
    }

    /// Un rumbo que se acerca 0.4 hacia otro por el camino corto (355° → 5° no da la vuelta entera).
    private func acerca(_ desde: Double, a hacia: Double) -> Double {
        (desde + 0.4 * diferencia(desde, hacia) + 360).truncatingRemainder(dividingBy: 360)
    }

    /// De `a` a `b` por el lado corto, en grados (−180…180).
    private func diferencia(_ a: Double, _ b: Double) -> Double {
        var d = (b - a).truncatingRemainder(dividingBy: 360)
        if d > 180 { d -= 360 }
        if d < -180 { d += 360 }
        return d
    }

    @objc private func cuadro() {
        guard activo else { para(); return }
        let f = duracion > 0 ? min(1, (CACurrentMediaTime() - inicio) / duracion) : 1
        let nuevoCentro = CLLocationCoordinate2D(latitude: desde.latitude + (hacia.latitude - desde.latitude) * f,
                                                longitude: desde.longitude + (hacia.longitude - desde.longitude) * f)
        // Suelto: la cámara es del dedo. Solo el punto y el cono van con el corredor, con el giro que tenga el mapa en ese momento.
        if !siguiendo {
            centro = nuevoCentro
            giroActual = mapa.camera.heading
            mueveCono()
            colocaMarcador()
            avisa()
            return
        }
        let objetivoGiro = norteArriba ? 0 : giro
        let inclinacion = en3d ? Self.angulo3D : 0
        let dGiro = diferencia(giroActual, objetivoGiro)
        let quieto = regresoDesde == nil && f >= 1 && abs(nuevoCentro.latitude - centro.latitude) < 1e-9 && abs(nuevoCentro.longitude - centro.longitude) < 1e-9
            && abs(dGiro) < 0.05 && abs(inclinacion - inclinacionActual) < 0.05 && abs(distancia - distanciaActual) < 0.05
        mueveCono()
        if quieto { return }
        centro = nuevoCentro
        // Giro, inclinación y distancia: una fracción por cuadro (a 60 cuadros por segundo, ~0.3 s para llegar casi entero).
        giroActual = (giroActual + dGiro * 0.15 + 360).truncatingRemainder(dividingBy: 360)
        inclinacionActual += (inclinacion - inclinacionActual) * 0.12
        distanciaActual += (distancia - distanciaActual) * 0.12
        pinta()
        avisa()
    }

    /// Escribe la cámara (solo si cambió algo que se note) y pone el punto en el mismo cuadro.
    private func pinta(forzado: Bool = false) {
        guard distanciaActual > 0 else { colocaMarcador(); return }
        var mira = centro
        if let r = regresoDesde {
            let g = min(1, (CACurrentMediaTime() - regresoInicio) / 0.8)
            let suave = g * g * (3 - 2 * g)
            mira = CLLocationCoordinate2D(latitude: r.latitude + (centro.latitude - r.latitude) * suave, longitude: r.longitude + (centro.longitude - r.longitude) * suave)
            if g >= 1 { regresoDesde = nil }
        }
        if !forzado, regresoDesde == nil {
            if CACurrentMediaTime() < congeladoHasta { colocaMarcador(); return }
            let pantalla = mapa.convert(mira, toPointTo: mapa)
            let poco = (ultimoPuntoEscrito.map { hypot(pantalla.x - $0.x, pantalla.y - $0.y) < 0.5 } ?? false)
                && abs(diferencia(ultimoGiroEscrito, giroActual)) < 0.2
                && abs(inclinacionActual - ultimaInclinacionEscrita) < 0.2
                && abs(distanciaActual - ultimaDistanciaEscrita) < ultimaDistanciaEscrita * 0.005
            if poco { colocaMarcador(); return }
        }
        mapa.camera = MKMapCamera(lookingAtCenter: mira, fromDistance: distanciaActual, pitch: CGFloat(inclinacionActual), heading: giroActual)
        ultimoPuntoEscrito = mapa.convert(mira, toPointTo: mapa)
        ultimoGiroEscrito = giroActual
        ultimaInclinacionEscrita = inclinacionActual
        ultimaDistanciaEscrita = distanciaActual
        colocaMarcador()
    }

    /// El punto justo donde quedó el corredor (en el mismo cuadro que la cámara) y, con más de 15 m de error, su círculo de precisión del tamaño real.
    private func colocaMarcador() {
        guard corredor != nil else { marcador.isHidden = true; return }
        let punto = mapa.convert(centro, toPointTo: contenedor)
        marcador.center = punto
        if let p = precisionGps, p > 15 {
            let norte = CLLocationCoordinate2D(latitude: centro.latitude + p / 111195, longitude: centro.longitude)
            let otro = mapa.convert(norte, toPointTo: contenedor)
            marcador.ponHalo(radio: hypot(otro.x - punto.x, otro.y - punto.y))
        } else {
            marcador.ponHalo(radio: nil)
        }
    }

    /// El cono apunta hacia donde va (GPS, si va rápido) o hacia donde mira el iPhone (brújula), visto en la pantalla: menos lo que ya giró el mapa.
    private func mueveCono() {
        guard let fuente = rumboGps ?? brujulaSuave else { marcador.ponCono(visible: false); return }
        let objetivo = diferencia(0, fuente - giroActual)
        let actual = giroDelCono ?? objetivo
        let nuevo = actual + diferencia(actual, objetivo) * 0.25
        giroDelCono = nuevo
        let abertura = rumboGps != nil ? 20.0 : max(20, min(errorDeBrujula ?? 30, 50))
        marcador.ponCono(visible: true, grados: nuevo, abertura: abertura)
    }

    /// A la pantalla (la flecha y la aguja de la brújula), solo si cambió medio grado o más.
    private func avisa(forzado: Bool = false) {
        let r = norteArriba ? 0 : giroActual
        if !forzado, !ultimoGiroAvisado.isNaN, abs(diferencia(ultimoGiroAvisado, r)) < 0.5 { return }
        ultimoGiroAvisado = r
        alCambiar?(siguiendo, r)
    }

    // MARK: La brújula

    private func enciendeBrujula() {
        guard CLLocationManager.headingAvailable() else { return }
        brujula.startUpdatingHeading()
    }

    private func apagaBrujula() {
        brujula.stopUpdatingHeading()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateHeading h: CLHeading) {
        // Una precisión negativa quiere decir que la brújula no está calibrada: no se usa.
        guard h.headingAccuracy >= 0 else { return }
        let real = h.trueHeading >= 0 ? h.trueHeading : h.magneticHeading
        let suave = brujulaSuave.map { acerca($0, a: real) } ?? real
        brujulaSuave = suave
        errorDeBrujula = h.headingAccuracy
        // La brújula NO toca la cámara: solo cambia el giro objetivo (lo mueve `cuadro`). Yendo rápido manda el GPS y la brújula se calla.
        guard activo, !norteArriba, rumboGps == nil else { return }
        if esperaPrimeraLectura {
            // Se enseñó sin lectura: esta se toma tal cual, sin deslizar.
            esperaPrimeraLectura = false
            giro = real
            giroActual = real
            if siguiendo, corredor != nil { pinta(forzado: true) }
            avisa(forzado: true)
            return
        }
        giro = acerca(giro, a: suave)
    }

    func locationManagerShouldDisplayHeadingCalibration(_ manager: CLLocationManager) -> Bool { false }

    // MARK: El dedo

    @objc private func dedo(_ g: UIGestureRecognizer) {
        guard g.state == .began, siguiendo else { return }
        siguiendo = false
        regresoDesde = nil
        avisa(forzado: true)
    }
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith otro: UIGestureRecognizer) -> Bool { true }

    // MARK: La ruta

    private func dibujaRuta(_ muestras: [Muestra]) {
        ultimoEnvioDeRuta = Date()
        rutaPuesta = muestras
        var coords = adelgaza(muestras).map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
        // Primero la línea nueva y luego se quita la vieja: así no parpadea.
        var nuevas: [LineaDeRuta] = []
        if coords.count >= 2 {
            for capa in 0..<3 {
                let l = LineaDeRuta(coordinates: &coords, count: coords.count)
                l.capa = capa
                nuevas.append(l)
            }
            mapa.addOverlays(nuevas, level: .aboveRoads)
        }
        mapa.removeOverlays(capas)
        capas = nuevas
        // La salida (el punto blanco) solo con ruta.
        if coords.count >= 2 {
            salida.coordinate = coords[0]
            if !conSalida { mapa.addAnnotation(salida); conSalida = true }
        } else if conSalida {
            mapa.removeAnnotation(salida)
            conSalida = false
        }
    }

    /// `adelgazaRuta`: a lo mucho `maxPuntosDeRuta` repartidos parejo, siempre con el primero y el último.
    private func adelgaza(_ m: [Muestra]) -> [Muestra] {
        guard m.count > Self.maxPuntosDeRuta else { return m }
        let paso = Double(m.count - 1) / Double(Self.maxPuntosDeRuta - 1)
        return (0..<Self.maxPuntosDeRuta).map { m[min(m.count - 1, Int((Double($0) * paso).rounded()))] }
    }

    // MARK: MKMapViewDelegate

    func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
        guard let l = overlay as? LineaDeRuta else { return MKOverlayRenderer(overlay: overlay) }
        switch l.capa {
        case 0:
            let r = MKPolylineRenderer(polyline: l)
            r.strokeColor = azul.withAlphaComponent(0.45)
            r.lineWidth = 18
            r.lineCap = .round
            r.lineJoin = .round
            return r
        case 1:
            let r = MKPolylineRenderer(polyline: l)
            r.strokeColor = bordeOscuro.withAlphaComponent(0.9)
            r.lineWidth = 12
            r.lineCap = .round
            r.lineJoin = .round
            return r
        default:
            let r = MKGradientPolylineRenderer(polyline: l)
            r.setColors([azulClaro, azul], locations: [0, 1])
            r.lineWidth = 7.5
            r.lineCap = .round
            r.lineJoin = .round
            return r
        }
    }

    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        guard annotation is SalidaDeRuta else { return nil }
        let v = mapView.dequeueReusableAnnotationView(withIdentifier: "salida") ?? MKAnnotationView(annotation: annotation, reuseIdentifier: "salida")
        v.annotation = annotation
        v.frame = CGRect(x: 0, y: 0, width: 19, height: 19)
        v.layer.cornerRadius = 9.5
        v.backgroundColor = .white
        v.layer.borderColor = bordeOscuro.cgColor
        v.layer.borderWidth = 3
        v.displayPriority = .required
        return v
    }

    /// El dedo movió el mapa: el punto sigue pegado a su lugar.
    func mapViewDidChangeVisibleRegion(_ mapView: MKMapView) {
        if !siguiendo { colocaMarcador() }
    }
}
