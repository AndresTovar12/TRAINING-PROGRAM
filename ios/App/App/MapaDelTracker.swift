import UIKit
import MapKit
import CoreLocation

/* EL MAPA DE LA CARRERA NATIVA, DETRÁS DE SU PROPIA INTERFAZ (Entrega 2, 10 dic 2026).
   La pantalla (`VistasDeCarrera.swift`) solo habla con `MapaDelTracker`. Hoy lo cumple `MapaDeApple` (MapKit); en la Entrega 3, uno de MapLibre, sin tocar la
   pantalla. Reglas:
     a) NO SE DESTRUYE mientras la app está abierta: es UNO (`MapaDeApple.compartido`), aparte del mapa del plugin `@capgo/capacitor-native-map` que usan el
        resumen y el paso con GPS del plan (no chocan: son dos `MKMapView` distintos y cada uno es de su dueño). Oculto (detrás de los números, o la app al
        fondo): no mueve la cámara ni usa la brújula.
     b) LA BRÚJULA: el mapa gira solo si el rumbo cambió 1° o más (así no tiembla), y SIEMPRE termina en el rumbo real: si se queda una diferencia menor, se
        pone exacta en cuanto la brújula se calma (`convergeEn`).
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
    /// El panel de abajo (alto, en puntos): el corredor queda centrado arriba de él y el logo de Apple también.
    func ponPanel(_ alto: CGFloat)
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
final class Corredor: MKPointAnnotation {}
final class CirculoDePrecision: MKCircle {}

/// El contenedor recorta y acomoda el mapa cada vez que cambia de tamaño.
private final class ContenedorDelMapa: UIView {
    var alAcomodar: (() -> Void)?
    override func layoutSubviews() { super.layoutSubviews(); alAcomodar?() }
}

/// El punto del corredor: azul con borde blanco y halo, y el cono hacia donde mira el iPhone.
final class VistaDelCorredor: MKAnnotationView {
    private let cono = CAShapeLayer()
    private let halo = CALayer()
    private let punto = CALayer()

    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        frame = CGRect(x: 0, y: 0, width: 96, height: 96)
        let c = CGPoint(x: 48, y: 48)
        // El cono: un abanico de 60° que se desvanece hacia afuera.
        let r: CGFloat = 46
        let camino = UIBezierPath()
        camino.move(to: c)
        camino.addArc(withCenter: c, radius: r, startAngle: -.pi / 2 - .pi / 6, endAngle: -.pi / 2 + .pi / 6, clockwise: true)
        camino.close()
        let degradado = CAGradientLayer()
        degradado.type = .radial
        degradado.colors = [azul.withAlphaComponent(0.55).cgColor, azul.withAlphaComponent(0).cgColor]
        degradado.startPoint = CGPoint(x: 0.5, y: 0.5)
        degradado.endPoint = CGPoint(x: 1, y: 1)
        degradado.frame = bounds
        cono.path = camino.cgPath
        degradado.mask = cono
        let capaDelCono = CALayer()
        capaDelCono.frame = bounds
        capaDelCono.addSublayer(degradado)
        layer.addSublayer(capaDelCono)
        conoContenedor = capaDelCono
        halo.frame = CGRect(x: 48 - 18, y: 48 - 18, width: 36, height: 36)
        halo.cornerRadius = 18
        halo.backgroundColor = azul.withAlphaComponent(0.22).cgColor
        layer.addSublayer(halo)
        punto.frame = CGRect(x: 48 - 9, y: 48 - 9, width: 18, height: 18)
        punto.cornerRadius = 9
        punto.backgroundColor = azul.cgColor
        punto.borderColor = UIColor.white.cgColor
        punto.borderWidth = 3
        punto.shadowColor = UIColor.black.cgColor
        punto.shadowOpacity = 0.35
        punto.shadowRadius = 3
        punto.shadowOffset = .zero
        layer.addSublayer(punto)
        conoContenedor?.isHidden = true
    }
    required init?(coder: NSCoder) { fatalError() }
    private var conoContenedor: CALayer?

    /// `angulo`: hacia dónde apunta el cono en la pantalla (grados, 0 = arriba). `nil`: sin cono.
    func apunta(_ angulo: Double?) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        conoContenedor?.isHidden = angulo == nil
        if let a = angulo { conoContenedor?.setAffineTransform(CGAffineTransform(rotationAngle: CGFloat(a * .pi / 180))) }
        CATransaction.commit()
    }
}

final class MapaDeApple: NSObject, MapaDelTracker, MKMapViewDelegate, CLLocationManagerDelegate, UIGestureRecognizerDelegate {
    /// UNO para toda la app (regla a: no se destruye mientras la app está abierta).
    static let compartido = MapaDeApple()

    private let contenedor = ContenedorDelMapa()
    private let mapa = MKMapView()
    var vista: UIView { contenedor }
    var alCambiar: ((_ siguiendo: Bool, _ rumbo: Double) -> Void)?

    private var activo = false
    private var siguiendo = true
    private var en3d = false
    private var norteArriba = false
    /// El rumbo que tiene el mapa ahora y el último que dio la brújula.
    private var rumbo: Double = 0
    private var rumboDeLaBrujula: Double?
    private let brujula = CLLocationManager()
    private var convergeEn: DispatchWorkItem?
    private var corredor: Punto?
    private var panel: CGFloat = 0
    /// La distancia de la cámara (m): la de ~160 m de ancho de pantalla, medida una vez (`calibra`).
    private var distancia: CLLocationDistance = 0
    private var rutaPuesta: [Muestra] = []
    private var rutaPendiente: [Muestra]?
    private var capas: [LineaDeRuta] = []
    private let salida = SalidaDeRuta()
    private var conSalida = false
    private let yo = Corredor()
    private var conYo = false
    private var circulo: CirculoDePrecision?
    private var ultimoEnvioDeRuta = Date.distantPast

    private static let anchoVisibleM = 160.0
    private static let angulo3D = 45.0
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
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.alFondo() }
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.alVolver() }
    }

    // MARK: Lo que pide la pantalla

    func activa(_ si: Bool) {
        guard si != activo else { return }
        activo = si
        if si {
            if !norteArriba { enciendeBrujula() }
            if let r = rutaPendiente { rutaPendiente = nil; dibujaRuta(r) }
            poneCamara(animado: false)
        } else {
            apagaBrujula()
        }
    }

    private var activoAntesDelFondo = false
    private func alFondo() { activoAntesDelFondo = activo; activa(false) }
    private func alVolver() { if activoAntesDelFondo { activa(true) } }

    func ponRuta(_ muestras: [Muestra]) {
        guard activo else { rutaPendiente = muestras; return }
        // A lo mucho una vez por segundo (como la página): la cámara y el punto sí se mueven con cada punto.
        guard Date().timeIntervalSince(ultimoEnvioDeRuta) >= 1 || muestras.count < 2 || rutaPuesta.count < 2 else { rutaPendiente = muestras; return }
        dibujaRuta(muestras)
    }

    func ponCorredor(_ p: Punto?) {
        corredor = p
        if let r = rutaPendiente, activo, Date().timeIntervalSince(ultimoEnvioDeRuta) >= 1 { rutaPendiente = nil; dibujaRuta(r) }
        guard let p = p else {
            if conYo { mapa.removeAnnotation(yo); conYo = false }
            if let c = circulo { mapa.removeOverlay(c); circulo = nil }
            return
        }
        let donde = CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)
        if distancia == 0 { calibra(en: donde) }
        yo.coordinate = donde
        if !conYo { mapa.addAnnotation(yo); conYo = true }
        // El círculo de precisión (el error del GPS, en metros).
        if let c = circulo { mapa.removeOverlay(c); circulo = nil }
        if let pre = p.precision, pre >= 8 {
            let nuevo = CirculoDePrecision(center: donde, radius: pre)
            mapa.addOverlay(nuevo, level: .aboveRoads)
            circulo = nuevo
        }
        poneCamara(animado: true)
        apuntaElCono()
    }

    func ponPanel(_ alto: CGFloat) {
        guard abs(alto - panel) > 0.5 else { return }
        panel = alto
        acomoda()
        poneCamara(animado: false)
    }

    func ponTipo(_ tipo: String) {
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

    func pon3D(_ si: Bool) {
        en3d = si
        if siguiendo { poneCamara(animado: true, duracion: 0.6) }
        else {
            let c = mapa.camera.copy() as! MKMapCamera
            c.pitch = si ? Self.angulo3D : 0
            UIView.animate(withDuration: 0.6) { self.mapa.setCamera(c, animated: false) }
        }
    }

    func ponNorteArriba(_ si: Bool) {
        norteArriba = si
        if si { apagaBrujula(); rumbo = 0 } else if activo { enciendeBrujula() }
        if siguiendo { poneCamara(animado: true, duracion: 0.6) }
        else if si {
            let c = mapa.camera.copy() as! MKMapCamera
            c.heading = 0
            UIView.animate(withDuration: 0.6) { self.mapa.setCamera(c, animated: false) }
        }
        avisa()
    }

    func recentra() {
        siguiendo = true
        if !norteArriba, activo { enciendeBrujula() }
        distancia = 0
        if let p = corredor { calibra(en: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)) }
        poneCamara(animado: true, duracion: 0.8)
        avisa()
    }

    // MARK: La cámara

    /// El corredor queda centrado entre arriba y el panel: el mapa se hace más alto que la pantalla (centrado en ese punto) y el logo y «Legal» de Apple
    /// quedan justo arriba del panel (`layoutMargins`).
    private func acomoda() {
        let b = contenedor.bounds
        guard b.width > 0, b.height > 0 else { return }
        let arriba = max(0, panel - b.height * 0.1)
        let centro = (arriba + (b.height - panel)) / 2
        let mitad = max(centro, b.height - centro)
        let marco = CGRect(x: 0, y: centro - mitad, width: b.width, height: mitad * 2)
        if mapa.frame != marco { mapa.frame = marco }
        let abajo = marco.maxY - (b.height - panel)
        mapa.layoutMargins = UIEdgeInsets(top: max(0, -marco.minY) + 8, left: 8, bottom: max(8, abajo + 4), right: 8)
    }

    /// La distancia de la cámara para ~160 m de ancho de pantalla (como el zoom 18.8 de la página).
    private func calibra(en donde: CLLocationCoordinate2D) {
        let ancho = Double(max(1, mapa.bounds.width))
        let alto = Double(max(1, mapa.bounds.height))
        mapa.setRegion(MKCoordinateRegion(center: donde, latitudinalMeters: Self.anchoVisibleM * alto / ancho, longitudinalMeters: Self.anchoVisibleM), animated: false)
        distancia = max(150, mapa.camera.centerCoordinateDistance)
    }

    private func poneCamara(animado: Bool, duracion: TimeInterval = 1) {
        guard activo, siguiendo, let p = corredor else { return }
        if distancia == 0 { calibra(en: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)) }
        let c = MKMapCamera(lookingAtCenter: CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon), fromDistance: distancia,
                            pitch: en3d ? Self.angulo3D : 0, heading: norteArriba ? 0 : rumbo)
        if animado {
            UIView.animate(withDuration: duracion, delay: 0, options: [.curveLinear, .beginFromCurrentState, .allowUserInteraction]) {
                self.mapa.setCamera(c, animated: false)
            }
        } else {
            mapa.setCamera(c, animated: false)
        }
    }

    // MARK: La brújula (regla b)

    private func enciendeBrujula() {
        guard CLLocationManager.headingAvailable() else { return }
        brujula.startUpdatingHeading()
    }

    private func apagaBrujula() {
        brujula.stopUpdatingHeading()
        convergeEn?.cancel()
        convergeEn = nil
        rumboDeLaBrujula = nil
    }

    func locationManager(_ manager: CLLocationManager, didUpdateHeading h: CLHeading) {
        guard activo, !norteArriba, h.headingAccuracy >= 0 else { return }
        let real = h.trueHeading >= 0 ? h.trueHeading : h.magneticHeading
        rumboDeLaBrujula = real
        convergeEn?.cancel()
        if abs(diferencia(real, rumbo)) >= 1 {
            giraA(real)
        } else {
            // Menos de 1°: no se mueve ahora, pero si la brújula se calma aquí, se pone exacto (siempre llega al rumbo real).
            let w = DispatchWorkItem { [weak self] in
                guard let self = self, let r = self.rumboDeLaBrujula, self.activo, !self.norteArriba, abs(self.diferencia(r, self.rumbo)) > 0.05 else { return }
                self.giraA(r, duracion: 0.3)
            }
            convergeEn = w
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: w)
        }
        apuntaElCono()
    }

    func locationManagerShouldDisplayHeadingCalibration(_ manager: CLLocationManager) -> Bool { false }

    private func giraA(_ r: Double, duracion: TimeInterval = 0.25) {
        rumbo = r
        if siguiendo {
            poneCamara(animado: true, duracion: duracion)
        }
        avisa()
    }

    /// De `a` a `b` por el lado corto, en grados (−180…180].
    private func diferencia(_ a: Double, _ b: Double) -> Double {
        var d = (a - b).truncatingRemainder(dividingBy: 360)
        if d > 180 { d -= 360 }
        if d <= -180 { d += 360 }
        return d
    }

    private func apuntaElCono() {
        guard conYo, let v = mapa.view(for: yo) as? VistaDelCorredor else { return }
        guard let r = rumboDeLaBrujula ?? corredor?.rumbo else { v.apunta(nil); return }
        v.apunta(diferencia(r, mapa.camera.heading))
    }

    private func avisa() { alCambiar?(siguiendo, norteArriba ? 0 : rumbo) }

    // MARK: El dedo

    @objc private func dedo(_ g: UIGestureRecognizer) {
        guard g.state == .began, siguiendo else { return }
        siguiendo = false
        avisa()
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
        if let l = overlay as? LineaDeRuta {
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
        if let c = overlay as? CirculoDePrecision {
            let r = MKCircleRenderer(circle: c)
            r.fillColor = azul.withAlphaComponent(0.12)
            r.strokeColor = azul.withAlphaComponent(0.3)
            r.lineWidth = 1
            return r
        }
        return MKOverlayRenderer(overlay: overlay)
    }

    func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
        if annotation is Corredor {
            let v = (mapView.dequeueReusableAnnotationView(withIdentifier: "corredor") as? VistaDelCorredor) ?? VistaDelCorredor(annotation: annotation, reuseIdentifier: "corredor")
            v.annotation = annotation
            v.displayPriority = .required
            v.zPriority = .max
            DispatchQueue.main.async { self.apuntaElCono() }
            return v
        }
        if annotation is SalidaDeRuta {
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
        return nil
    }

    func mapView(_ mapView: MKMapView, regionDidChangeAnimated animated: Bool) { apuntaElCono() }
}
