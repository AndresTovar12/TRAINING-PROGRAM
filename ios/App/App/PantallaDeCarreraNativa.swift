import UIKit
import SwiftUI
import Combine

/* DÓNDE VIVE LA PANTALLA DE CARRERA NATIVA (Entrega 2, 10 dic 2026): una vista encima de la página (el `WKWebView`), dentro de la pantalla principal.
   · Antes de salir NO tapa la barra de abajo de la app: la página dice cuánto mide (`altoDeBarra`) y la vista termina justo arriba de ella; la barra queda a
     la vista y se puede tocar (al cambiar de sección, la página cierra la carrera).
   · Corriendo tapa todo. «Minimizar» la esconde: la carrera sigue (en `CarreraEnVivo`) y la página enseña «Entreno en curso»; al volver, se enseña otra vez.
   · El mapa (`MapaDelTracker`) va DENTRO de la vista de SwiftUI, siempre en el mismo lugar: se crea una vez y nunca se destruye mientras la app está abierta. */

/// El mapa como vista de SwiftUI: siempre la MISMA vista de UIKit (no se crea otra cada vez).
struct MapaComoVista: UIViewRepresentable {
    let mapa: MapaDelTracker
    func makeUIView(context: Context) -> UIView { mapa.vista }
    func updateUIView(_ v: UIView, context: Context) {}
}

/// El marco de la vista nativa. Antes de salir lleva un HUECO redondo donde sobresale el ● de la barra de la app (revisión de la Entrega 2, punto C): ahí se
/// ve la página y los toques le llegan a ella.
final class MarcoConHueco: UIView {
    /// Centro y radio del hueco, en las coordenadas del marco; `nil`: sin hueco.
    var hueco: (centro: CGPoint, radio: CGFloat)? { didSet { ponMascara() } }

    override func layoutSubviews() { super.layoutSubviews(); ponMascara() }

    private func ponMascara() {
        guard let h = hueco else { layer.mask = nil; return }
        let forma = (layer.mask as? CAShapeLayer) ?? CAShapeLayer()
        let ruta = UIBezierPath(rect: bounds)
        ruta.append(UIBezierPath(arcCenter: h.centro, radius: h.radio, startAngle: 0, endAngle: .pi * 2, clockwise: true))
        forma.frame = bounds
        forma.path = ruta.cgPath
        forma.fillRule = .evenOdd
        layer.mask = forma
    }

    override func hitTest(_ punto: CGPoint, with evento: UIEvent?) -> UIView? {
        if let h = hueco, hypot(punto.x - h.centro.x, punto.y - h.centro.y) <= h.radio { return nil }
        return super.hitTest(punto, with: evento)
    }
}

final class PantallaDeCarreraNativa {
    static let compartida = PantallaDeCarreraNativa()

    private weak var principal: UIViewController?
    private var marco: MarcoConHueco?
    /// El ● de la barra (centro y radio, en la pantalla), que sobresale arriba de ella.
    private var circuloDeLaBarra: (centro: CGPoint, radio: CGFloat)?
    private var hosting: UIHostingController<VistaDeCarrera<MapaComoVista>>?
    private lazy var mapa: MapaDelTracker = MapaDeApple.compartido
    private var modelo: ModeloDePantalla { CarreraEnVivo.compartida.pantalla }
    private var suscripciones = Set<AnyCancellable>()
    private var pendiente = false
    private var rutaPuesta: (Int, Muestra?) = (-1, nil)
    private var corredorPuesto: Punto?
    private var tipoPuesto = ""

    /// La pantalla principal de la app (la de la página): ahí se pone la vista cuando haga falta.
    func instala(en vc: UIViewController) {
        principal = vc
        guard suscripciones.isEmpty else { return }
        // Lo que cambia el modelo llega aquí una vez por vuelta del hilo principal (no una por cada propiedad).
        modelo.objectWillChange.sink { [weak self] _ in
            guard let self = self, !self.pendiente else { return }
            self.pendiente = true
            DispatchQueue.main.async { self.pendiente = false; self.sincroniza() }
        }.store(in: &suscripciones)
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.sincroniza() }
    }

    /// Enseña la vista (la crea la primera vez). `false` si todavía no hay dónde ponerla (la página usa entonces la suya).
    @discardableResult
    func muestra() -> Bool {
        guard let vc = principal else { return false }
        if marco == nil { arma(en: vc) }
        guard marco != nil else { return false }
        // La primera vez con la app recién abierta el panel todavía no está medido (0): el mapa se acomodaba sin él y al llegar la medida de SwiftUI todo se
        // movía ~37 pt (revisión del build 167). Antes de salir el panel mide siempre lo mismo: la fila de «INICIAR» (96) y lo de abajo (30 con la barra de la
        // app; sin ella, 26 y la zona de abajo del iPhone). Se pone esa medida desde el primer cuadro; la de SwiftUI la corrige si difiere.
        if modelo.fase == .antes, modelo.altoDelPanel == 0 {
            modelo.altoDelPanel = modelo.altoBarra > 0 ? 96 + 30 : 96 + 26 + vc.view.safeAreaInsets.bottom
        }
        modelo.visible = true
        sincroniza()
        return true
    }

    func oculta() {
        modelo.visible = false
        modelo.ajustesAbiertos = false
        modelo.capasAbiertas = false
        sincroniza()
    }

    /// Solo el alto (al abrir): el ● se queda como estaba. Solo `ponAltoBarra` (el aviso `altoDeBarra` de la página) pone o quita el ● (revisión del build 166).
    func ponSoloAltoBarra(_ alto: CGFloat) {
        modelo.altoBarra = max(0, alto)
        acomoda()
    }

    /// `alto`: de la orilla de arriba de la barra al fondo de la pantalla. `circulo`: el ● que sobresale (con su aro), o `nil`.
    func ponAltoBarra(_ alto: CGFloat, circulo: (centro: CGPoint, radio: CGFloat)? = nil) {
        modelo.altoBarra = max(0, alto)
        circuloDeLaBarra = circulo
        acomoda()
    }

    private func arma(en vc: UIViewController) {
        let carrera = CarreraEnVivo.compartida
        let m = modelo
        let mapa = self.mapa
        m.acciones = AccionesDeCarrera(
            iniciar: { carrera.inicia() },
            cambiarActividad: { [weak self] in self?.oculta(); carrera.oyente?.avisa("eligeActividad", [:]) },
            minimizar: { [weak self] in self?.oculta(); carrera.cierra(); carrera.oyente?.avisa("minimizada", [:]) },
            pausar: { carrera.pausa() },
            reanudar: { carrera.reanuda() },
            finalizar: { carrera.finaliza() },
            descartar: { carrera.descarta() },
            seguir: { m.corta = false; carrera.reanuda() },
            cambiarVista: { carrera.cambiaVista($0) },
            cambiarPausaAutomatica: { carrera.cambiaPausaAutomatica($0) },
            cambiarTipoDeMapa: { carrera.cambiaTipoDeMapa($0) },
            empezarSinGps: { [weak self] in self?.oculta(); carrera.cierra(); carrera.oyente?.avisa("empiezaSinGps", [:]) },
            alterna3D: { m.en3d.toggle(); mapa.pon3D(m.en3d) },
            alternaNorte: { m.norteArriba.toggle(); mapa.ponNorteArriba(m.norteArriba) },
            recentra: { mapa.recentra() }
        )
        mapa.alCambiar = { siguiendo, rumbo in
            if m.siguiendo != siguiendo { m.siguiendo = siguiendo }
            if abs(m.rumboDelMapa - rumbo) >= 0.5 { m.rumboDelMapa = rumbo }
        }
        let h = UIHostingController(rootView: VistaDeCarrera(m: m, fondo: MapaComoVista(mapa: mapa)))
        h.view.backgroundColor = .clear
        let v = MarcoConHueco(frame: vc.view.bounds)
        v.backgroundColor = .clear
        v.clipsToBounds = true
        v.isHidden = true
        v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        vc.addChild(h)
        h.view.frame = v.bounds
        h.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        v.addSubview(h.view)
        vc.view.addSubview(v)
        h.didMove(toParent: vc)
        hosting = h
        marco = v
    }

    /// Antes de salir, la vista termina arriba de la barra de la app; corriendo, toda la pantalla.
    private func acomoda() {
        guard let vc = principal, let v = marco else { return }
        let b = vc.view.bounds
        let abajo = modelo.fase == .antes ? modelo.altoBarra : 0
        let nuevo = CGRect(x: 0, y: 0, width: b.width, height: max(0, b.height - abajo))
        if v.frame != nuevo { v.frame = nuevo }
        // El hueco del ● solo antes de salir (con la barra a la vista). El marco empieza arriba a la izquierda de la pantalla: las mismas coordenadas.
        let hueco = abajo > 0 ? circuloDeLaBarra : nil
        if v.hueco?.centro != hueco?.centro || v.hueco?.radio != hueco?.radio { v.hueco = hueco }
    }

    /// Lo que dice el modelo, al mapa y a la vista.
    private func sincroniza() {
        guard let v = marco else { return }
        let visible = modelo.visible && modelo.fase != .cerrada
        if v.isHidden == visible {
            v.isHidden = !visible
            if visible, let vc = principal { vc.view.bringSubviewToFront(v) }
        }
        acomoda()
        let alFrente = UIApplication.shared.applicationState != .background
        mapa.activa(visible && alFrente && modelo.pantalla != "numeros")
        if modelo.tipoDeMapa != tipoPuesto { tipoPuesto = modelo.tipoDeMapa; mapa.ponTipo(tipoPuesto) }
        let ruta = modelo.fase == .enCurso ? modelo.ruta : []
        if rutaPuesta.0 != ruta.count || rutaPuesta.1 != ruta.last {
            rutaPuesta = (ruta.count, ruta.last)
            mapa.ponRuta(ruta)
        }
        if corredorPuesto != modelo.aqui {
            corredorPuesto = modelo.aqui
            mapa.ponCorredor(modelo.aqui)
        }
        mapa.ponPanel(modelo.altoDelPanel)
    }
}
