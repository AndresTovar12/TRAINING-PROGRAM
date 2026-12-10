import Foundation
import UIKit
import CoreLocation

/* LA CARRERA CON MAPA, EN SWIFT (Entrega 2, 10 dic 2026). Antes la carrera vivía en la página: si iOS dormía la página, dejaba de contar. Ahora vive aquí,
   en el iPhone, y la página solo la refleja.

   Qué hace (todo en el hilo principal):
     · EL MOTOR: el mismo de la página, copiado a Swift (`ios/MotorDeCarrera`, comparado con el de JS en cada `npm run pruebas`). Cada punto del GPS y cada aviso
       de rebote pasan por `pasoDeCarrera`, igual que en `useCronometroLibre`.
     · UN SOLO GPS: el del plugin de la página (`@capgo/background-geolocation`, su parche). Se pide con el aviso «TLGpsPide» y cada punto llega con «TLGpsPunto».
       Antes de salir se pide sin segundo plano (para el punto azul); con la carrera en curso, con segundo plano. Al soltarlo, si la página no lo usa, se apaga.
     · UN SOLO SENSOR: `SensorDelTelefono` (en `MovimientoPlugin.swift`), solo mientras corre con GPS.
     · LO QUE SE VE FUERA DE LA APP: la pantalla bloqueada (Live Activity) y el Apple Watch, cada 2 s y al pausar o seguir, directo desde aquí.
     · EN EL DISCO: la carrera que va se guarda cada 5 s y en cada pausa (`en-curso.json`) y su traza cada 10 s (`traza.json`). Si iOS cierra la app, al abrirla
       sigue donde iba (el tiempo se cuenta con fechas: no se pierde).
     · NADA SE PIERDE AL TERMINAR: «Finalizar» deja la carrera en la BANDEJA (`bandeja/<id>.json`, con su ruta y su traza) y avisa a la página, que la guarda
       como siempre (`guardaEntrenoLibre`) y la confirma. Si la página no alcanza (la app se cerró), la guarda la próxima vez que abra.
   La pantalla (`PantallaDeCarreraNativa.swift`) y el puente con la página (`CarreraPlugin.swift`) solo leen y piden cosas de aquí. */

/// Una carrera terminada esperando a que la página la guarde.
struct EntradaDeBandeja: Codable {
    var id: String
    var usuario: String
    var deporte: String
    var actividad: ActividadDeCarrera
    var inicioMs: Double
    var duracionS: Double
    var muestras: [Muestra]
    var traza: Traza?
}

/// Lo que se avisa a la página (lo implementa `CarreraPlugin`).
protocol OyenteDeCarrera: AnyObject {
    func avisa(_ evento: String, _ datos: [String: Any])
}

final class CarreraEnVivo {
    static let compartida = CarreraEnVivo()

    typealias Fase = FaseDeCarrera

    // MARK: Estado

    private(set) var fase: Fase = .cerrada
    private(set) var actividad: ActividadDeCarrera?
    private(set) var estado: EstadoDeCarrera?
    private(set) var usuario = ""
    /// La pantalla que se ve (la arma `PantallaDeCarreraNativa`).
    let pantalla = ModeloDePantalla()
    weak var oyente: OyenteDeCarrera?

    private var sensor: Sensor?
    private var sensorEncendido = false
    private var traza: Traza?
    /// Lo último que se le pidió al GPS (`nil`: no se sabe; se vuelve a pedir).
    private var gpsPedido: (quiere: Bool, enCurso: Bool)?
    /// La pausa en la que se soltó el GPS (5 min de pausa): al reanudar, vuelve solo.
    private var dormidoEn: Double?
    /// «Finalizar» ya la dejó en la bandeja con este id: esperando a que la página la confirme.
    private var terminando: String?
    private var tic: Timer?
    private var ultimaPublicacion = Date.distantPast
    private var ultimoGuardado = Date.distantPast
    private var ultimaTraza = Date.distantPast
    private var cambiosSinGuardar = false
    private var ultimoPulso = Date.distantPast
    private var avisoAlIniciar: String?
    /// Cuándo llegó el punto azul (`pantalla.aqui`): uno de hace más de 30 s ya no se enseña.
    private var aquiEn: Date?
    private static let aquiVigenteS = 30.0
    private let disco = DispatchQueue(label: "tl.carrera.disco")

    private static let pausaLargaMs = 5.0 * 60 * 1000
    private static let cadaPublicaS = 2.0
    private static let cadaGuardaS = 5.0
    private static let cadaTrazaS = 10.0
    private static let llaveUltimoLugar = "tl.carrera.ultimoLugar"
    static let minimoDeSegundos = 30.0

    private init() {
        let nc = NotificationCenter.default
        nc.addObserver(forName: Notification.Name("TLGpsPunto"), object: nil, queue: .main) { [weak self] aviso in
            if let l = aviso.object as? CLLocation { self?.alPunto(l) }
        }
        nc.addObserver(forName: Notification.Name("TLGpsError"), object: nil, queue: .main) { [weak self] aviso in
            self?.pantalla.problema = (aviso.userInfo?["codigo"] as? String) == "negado" ? "negado" : "sin_senal"
        }
        // El botón redondo de la tarjeta en la pantalla bloqueada (`AccionDeLaTarjeta`): pausa o sigue aquí, aunque la página duerma.
        nc.addObserver(forName: avisoDeLaTarjeta, object: nil, queue: .main) { [weak self] aviso in
            guard let self = self, self.fase == .enCurso, let accion = aviso.userInfo?["accion"] as? String else { return }
            if accion == "pausa" { self.pausa() } else if accion == "reanuda" { self.reanuda() }
        }
        // El pulso que manda el Apple Watch (`ReceptorDelReloj`).
        nc.addObserver(forName: Notification.Name("TLRelojPulso"), object: nil, queue: .main) { [weak self] aviso in
            guard let self = self, let bpm = aviso.userInfo?["bpm"] as? Int else { return }
            self.ultimoPulso = Date()
            self.pantalla.pulso = bpm > 0 ? bpm : nil
        }
        // Al irse al fondo o al cerrarse: se escribe ya y se espera (iOS puede suspender la app en cuanto regresa de aquí).
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.guardaYa(sincrono: true) }
        nc.addObserver(forName: UIApplication.willTerminateNotification, object: nil, queue: .main) { [weak self] _ in self?.guardaYa(sincrono: true) }
    }

    private var ahoraMs: Double { Date().timeIntervalSince1970 * 1000 }

    // MARK: Lo que pide la página o la pantalla

    /// Abre la pantalla. Sin carrera: «antes de salir» con `actividad` (el GPS se pide, sin segundo plano). Con una en curso: esa.
    func abre(usuario: String, actividad nueva: ActividadDeCarrera?, pausaAutomatica: Bool, tipoDeMapa: String, avisoAlIniciar: String?) {
        if !usuario.isEmpty { self.usuario = usuario }
        self.avisoAlIniciar = avisoAlIniciar
        pantalla.pausaAutomatica = pausaAutomatica
        pantalla.tipoDeMapa = tipoDeMapa
        if fase != .enCurso, let a = nueva {
            actividad = a
            fase = .antes
            pantalla.problema = nil
            ponPuntoAlInstante()
            pideGps(quiere: true, enCurso: false)
            arrancaTic()
        }
        refresca()
    }

    /// EL PUNTO AZUL AL INSTANTE (revisión de la Entrega 2, punto B; la regla de la tanda 2): uno viejo (más de 30 s) se quita, y si el iPhone ya tiene una
    /// ubicación de 30 s o menos con 100 m de error o menos, sale en el acto. Los puntos del GPS la afinan después.
    private func ponPuntoAlInstante() {
        if let en = aquiEn, Date().timeIntervalSince(en) > Self.aquiVigenteS { pantalla.aqui = nil; aquiEn = nil }
        guard pantalla.aqui == nil, let l = CLLocationManager().location, -l.timestamp.timeIntervalSinceNow <= Self.aquiVigenteS,
              l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 100 else { return }
        pantalla.aqui = Punto(lat: l.coordinate.latitude, lon: l.coordinate.longitude, precision: l.horizontalAccuracy)
        aquiEn = l.timestamp
    }

    /// «INICIAR».
    func inicia() {
        guard fase == .antes, let a = actividad else { return }
        if let aviso = avisoAlIniciar { pantalla.muestraAviso(aviso); return }
        var c = Cronometro(deporte: a.deporte, inicio: ahoraMs)
        c.gps = true
        c.desplazamiento = a.desplazamiento ?? familiaDelDeporte(a.deporte)
        c.actividadId = a.id
        estado = EstadoDeCarrera(cronometro: c)
        fase = .enCurso
        terminando = nil
        dormidoEn = nil
        pantalla.vista = "numeros"
        pantalla.guardando = false
        pantalla.error = nil
        traza = Traza(deporte: a.deporte, desplazamiento: c.desplazamiento, actividad: a.id, inicioMs: c.inicio, app: "iphone")
        ajustaGpsYSensor()
        avisaEstado()
        guardaYa()
        publica(forzado: true)
        refresca()
    }

    func pausa() {
        // Mientras se guarda («Finalizar»), nada la mueve (revisión de la Entrega 2, punto D).
        guard fase == .enCurso, !pantalla.guardando, var e = estado, e.cronometro.pausadoEn == nil else { return }
        e.cronometro = e.cronometro.pausa(ahoraMs)
        estado = e
        cambio(importante: true)
    }

    func reanuda() {
        // Mientras se guarda, no sigue: si la página alcanzaba a guardarla, quedaba guardada Y corriendo, con «Guardando…» pegado (revisión, punto D).
        guard fase == .enCurso, !pantalla.guardando, var e = estado, e.cronometro.pausadoEn != nil else { return }
        // «Finalizar» la había dejado en la bandeja y la página no pudo guardarla: sigue corriendo, se quita de la bandeja.
        if let id = terminando { borraDeLaBandeja(id); terminando = nil }
        let ahora = ahoraMs
        e.arranque = ahora
        e.reanudadoEn = ahora
        e.cronometro = e.cronometro.reanuda(ahora)
        estado = e
        pantalla.corta = false
        pantalla.error = nil
        cambio(importante: true)
    }

    /// «Finalizar» (mantenido 1 s). Menos de 30 s: «demasiado corta». Si no, a la bandeja y aviso a la página.
    func finaliza() {
        guard fase == .enCurso, let e = estado, let a = actividad, !pantalla.guardando else { return }
        let ahora = ahoraMs
        let duracion = e.cronometro.segundos(ahora)
        if duracion < Self.minimoDeSegundos { pantalla.corta = true; return }
        if e.cronometro.pausadoEn == nil { estado?.cronometro = e.cronometro.pausa(ahora) }
        let id = terminando ?? UUID().uuidString.lowercased()
        let entrada = EntradaDeBandeja(id: id, usuario: usuario, deporte: a.deporte, actividad: a, inicioMs: e.cronometro.inicio,
                                       duracionS: duracion, muestras: e.muestras, traza: traza)
        guard escribeEnLaBandeja(entrada) else {
            pantalla.error = "No se pudo guardar en el teléfono. Inténtalo otra vez."
            return
        }
        terminando = id
        pantalla.guardando = true
        pantalla.error = nil
        guardaYa()
        avisaEstado()
        oyente?.avisa("terminada", ["id": id])
    }

    /// La página la guardó: se borra de la bandeja y, si es la que va, se cierra todo.
    func confirma(_ id: String) {
        borraDeLaBandeja(id)
        guard terminando == id else { return }
        termina()
    }

    /// La página no pudo guardarla: sigue en pausa con el error a la vista (y fuera de la bandeja: si la persona sigue corriendo, no se guarda dos veces).
    func fallo(_ id: String, texto: String) {
        guard terminando == id else { return }
        borraDeLaBandeja(id)
        terminando = nil
        pantalla.guardando = false
        pantalla.error = texto
        guardaYa()
    }

    /// «Descartar» (la carrera muy corta) o la página la tiró.
    func descarta() {
        guard fase == .enCurso else { return }
        if let id = terminando { borraDeLaBandeja(id) }
        // Primero «descartada» y luego el `estado` vacío de `termina`: ese desmonta la pantalla de la página y ya no lo oiría (revisión, punto F).
        oyente?.avisa("descartada", [:])
        termina()
    }

    /// Se acabó la carrera (guardada o descartada): GPS y sensor sueltos, fuera de la pantalla bloqueada y del reloj, nada en el disco.
    private func termina() {
        estado = nil
        traza = nil
        terminando = nil
        dormidoEn = nil
        fase = .cerrada
        pantalla.guardando = false
        pantalla.corta = false
        pantalla.error = nil
        pantalla.visible = false
        ajustaGpsYSensor()
        detieneTic()
        pantalla.aqui = nil
        aquiEn = nil
        PantallaBloqueadaDeCarrera.quita()
        // El reloj guarda su entreno en Salud; la página va por el pulso (`AVISO_RELOJ_TERMINO`), como cuando lo cerraba ella. Se avisa ANTES del `estado`.
        if RelojDeCarrera.termina() { oyente?.avisa("relojTermino", ["fin": ahoraMs]) }
        borraLoEnCurso()
        avisaEstado()
        refresca()
    }

    /// Cerrar la pantalla: antes de salir se suelta el GPS; con una carrera en curso, solo se esconde (sigue contando).
    func cierra() {
        pantalla.visible = false
        pantalla.ajustesAbiertos = false
        if fase == .antes {
            fase = .cerrada
            actividad = nil
            pantalla.aqui = nil
            aquiEn = nil
            ajustaGpsYSensor()
            detieneTic()
        }
        refresca()
    }

    func cambiaVista(_ v: String) { pantalla.vista = v; guardaPronto(); refresca() }
    func cambiaPausaAutomatica(_ si: Bool) {
        pantalla.pausaAutomatica = si
        oyente?.avisa("ajuste", ["pausaAutomatica": si])
    }
    func cambiaTipoDeMapa(_ t: String) {
        pantalla.tipoDeMapa = t
        oyente?.avisa("ajuste", ["tipoDeMapa": t])
    }

    // MARK: El GPS y el sensor

    private var gpsActivo: Bool {
        guard fase == .enCurso, let c = estado?.cronometro else { return false }
        return !(c.pausadoEn != nil && dormidoEn == c.pausadoEn)
    }

    private func ajustaGpsYSensor() {
        switch fase {
        case .cerrada: pideGps(quiere: false, enCurso: false)
        case .antes: pideGps(quiere: true, enCurso: false)
        case .enCurso: pideGps(quiere: gpsActivo, enCurso: gpsActivo)
        }
        if gpsActivo { enciendeSensor() } else { apagaSensor() }
    }

    private func pideGps(quiere: Bool, enCurso: Bool) {
        if let p = gpsPedido, p == (quiere, enCurso) { return }
        gpsPedido = (quiere, enCurso)
        NotificationCenter.default.post(name: Notification.Name("TLGpsPide"), object: nil, userInfo: ["quiere": quiere, "enCurso": enCurso])
    }

    /// El plugin del GPS ya cargó (`CarreraPlugin.load`): lo que se pidió antes pudo no llegarle. Se pide otra vez.
    func repitePedidoDelGps() {
        gpsPedido = nil
        ajustaGpsYSensor()
    }

    private func enciendeSensor() {
        guard !sensorEncendido else { return }
        sensorEncendido = true
        let ahora = ahoraMs
        sensor = Sensor(desde: ahora)
        anotaEvento("enciende", [:], ahora)
        let r = SensorDelTelefono.compartido.enciende("carrera") { [weak self] tipo, datos in self?.alAviso(tipo, datos) }
        let inicio: [String: ValorJSON] = [
            "actividad": .logico(r["actividad"] as? Bool ?? false), "pasos": .logico(r["pasos"] as? Bool ?? false),
            "hayRebote": .logico(r["hayRebote"] as? Bool ?? false), "permiso": (r["permiso"] as? String).map { ValorJSON.texto($0) } ?? .nulo,
        ]
        sensor = sensor?.conInicio(actividad: inicio["actividad"]!.verdad, pasos: inicio["pasos"]!.verdad, hayRebote: inicio["hayRebote"]!.verdad, permiso: r["permiso"] as? String)
        anotaEvento("inicio", inicio, ahoraMs)
    }

    private func apagaSensor() {
        guard sensorEncendido else { return }
        sensorEncendido = false
        SensorDelTelefono.compartido.apaga("carrera")
        if sensor != nil { anotaEvento("apaga", [:], ahoraMs) }
        sensor = nil
    }

    /// Un aviso del sensor, como `sigueMovimiento` en `lib/movimientoNativo.js`.
    private func alAviso(_ tipo: String, _ datos: [String: Any]) {
        guard sensorEncendido, let s = sensor else { return }
        let ahora = ahoraMs
        var d: [String: ValorJSON] = [:]
        for (k, v) in datos { d[k] = valor(v) }
        anotaEvento(tipo, d, ahora)
        switch tipo {
        case "movimiento": sensor = s.conActividad(estado: d["estado"]?.texto, confianza: d["confianza"]?.numero, en: d["en"]?.numero, ahoraMs: ahora)
        case "pasos": sensor = s.conPasos(d["pasos"]?.numero)
        case "rebote": sensor = s.conRebote(en: d["en"]?.numero, valor: d["valor"]?.numero, ahoraMs: ahora)
        case "permiso": sensor = s.conPermiso(d["permiso"]?.texto)
        case "falla": if d["cual"]?.texto == "pasos" { sensor = s.sinPasos() }
        default: break
        }
        // Cada aviso de rebote también decide la pausa (sin esperar al siguiente punto del GPS).
        if tipo == "rebote" { procesa(nil) }
    }

    private func valor(_ x: Any) -> ValorJSON {
        if let b = x as? Bool, type(of: x) == Bool.self { return .logico(b) }
        if let i = x as? Int { return .numero(Double(i)) }
        if let d = x as? Double { return .numero(d) }
        if let s = x as? String { return .texto(s) }
        return ValorJSON(x)
    }

    private func alPunto(_ l: CLLocation) {
        let p = Punto(lat: l.coordinate.latitude, lon: l.coordinate.longitude, precision: l.horizontalAccuracy, alt: l.altitude,
                      vel: l.speed >= 0 ? l.speed : nil, rumbo: l.course >= 0 ? l.course : nil)
        guard fase != .cerrada else { return }
        if let pre = p.precision, pre <= 100 {
            pantalla.problema = nil
            pantalla.aqui = p
            aquiEn = Date()
            UserDefaults.standard.set([p.lat, p.lon, ahoraMs], forKey: Self.llaveUltimoLugar)
        }
        guard gpsActivo else { return }
        procesa(p)
    }

    /// Lo que hace la página con cada punto (`procesa` de `useCronometroLibre`): `pasoDeCarrera`, la traza y lo que cambió.
    private func procesa(_ p: Punto?) {
        guard fase == .enCurso, let e = estado else { return }
        let ahora = ahoraMs
        let n = pasoDeCarrera(e, p, ahora, sensor: sensor, pausaAutomatica: pantalla.pausaAutomatica)
        // La traza se cambia en su lugar (sin copiarla entera en cada punto: revisión, punto G).
        if let t0 = traza?.inicioMs {
            if let p = p, (traza?.filas.count ?? maximoDeFilas) < maximoDeFilas { traza?.filas.append(filaDeTraza(p, n.v, ahora, t0)) }
            if n.marcha != nil, traza?.eventos == nil { traza?.eventos = [] }
            if let m = n.marcha { traza?.eventos?.append(eventoDeTraza("marcha", ["a": .texto(m.a), "motivo": .texto(m.motivo)], ahora, t0)) }
        }
        estado = n
        cambiosSinGuardar = true
        if n.accion != nil {
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            cambio(importante: true)
        } else {
            refresca()
        }
    }

    private func anotaEvento(_ tipo: String, _ datos: [String: ValorJSON], _ ahora: Double) {
        guard let t0 = traza?.inicioMs, (traza?.eventos?.count ?? 0) < maximoDeEventos else { return }
        if traza?.eventos == nil { traza?.eventos = [] }
        traza?.eventos?.append(eventoDeTraza(tipo, datos, ahora, t0))
    }

    // MARK: El reloj de cada segundo

    private func arrancaTic() {
        guard tic == nil else { return }
        let t = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.cadaSegundo() }
        RunLoop.main.add(t, forMode: .common)
        tic = t
    }

    private func detieneTic() { tic?.invalidate(); tic = nil }

    private func cadaSegundo() {
        if Date().timeIntervalSince(ultimoPulso) > 20, pantalla.pulso != nil { pantalla.pulso = nil }
        guard fase == .enCurso, let c = estado?.cronometro else { refresca(); return }
        // UNA PAUSA LARGA APAGA EL GPS (como la página): a los 5 min se suelta el GPS; una pausa automática pasa a ser manual (sin GPS no se sabría si volvió).
        if let p = c.pausadoEn, dormidoEn != p, ahoraMs - p >= Self.pausaLargaMs {
            if c.automatica { estado?.cronometro.automatica = false }
            dormidoEn = p
            ajustaGpsYSensor()
            cambio(importante: true)
            return
        }
        let ahora = Date()
        if ahora.timeIntervalSince(ultimaPublicacion) >= Self.cadaPublicaS { publica() }
        if cambiosSinGuardar, ahora.timeIntervalSince(ultimoGuardado) >= Self.cadaGuardaS { guardaYa() }
        refresca()
    }

    /// Algo importante cambió (pausa, sigue, la pausa larga): se avisa, se guarda y se publica ya.
    private func cambio(importante: Bool) {
        ajustaGpsYSensor()
        avisaEstado()
        guardaYa()
        publica(forzado: true)
        refresca()
    }

    // MARK: Lo que se ve

    /// Los números de ahora a la pantalla.
    private func refresca() {
        let m = pantalla
        m.fase = fase
        m.actividad = actividad
        guard let e = estado, fase == .enCurso else {
            m.pausado = false; m.automatica = false; m.segundos = 0; m.distanciaM = 0; m.ritmoSKm = nil; m.ruta = []
            return
        }
        let ahora = ahoraMs
        let vivo = e.enVivoAhora(ahora)
        m.pausado = e.cronometro.pausadoEn != nil
        m.automatica = e.cronometro.automatica
        m.segundos = e.cronometro.segundos(ahora)
        m.distanciaM = vivo.distanciaM
        m.ritmoSKm = vivo.ritmoSKm
        if m.ruta.count != e.muestras.count || m.ruta.last != e.muestras.last { m.ruta = e.muestras }
        // El punto del corredor es la última muestra (una parada se queda en su lugar: no tiembla).
        if let u = e.muestras.last { m.aqui = Punto(lat: u.lat, lon: u.lon, precision: u.pre, vel: u.vel, rumbo: u.rumbo) }
    }

    /// La pantalla bloqueada y el reloj (lo de `PantallaDeCarrera.jsx`).
    private func publica(forzado: Bool = false) {
        guard fase == .enCurso, let e = estado, let a = actividad else { return }
        ultimaPublicacion = Date()
        let ahora = ahoraMs
        let vivo = e.enVivoAhora(ahora)
        let segundos = e.cronometro.segundos(ahora)
        let pausado = e.cronometro.pausadoEn != nil
        let km = vivo.distanciaM / 1000
        let promedio: Double? = km > 0.05 ? segundos / km : nil
        let enBici = a.deporte == "bici"
        let enAgua = a.deporte == "natacion"
        let ritmo = Formato.ritmo(pausado ? promedio : vivo.ritmoSKm, enBici: enBici, enAgua: enAgua)
        let detalle: String
        if pausado { detalle = e.cronometro.automatica ? "Pausa automática" : "En pausa" }
        else if enAgua { detalle = "\(Formato.miles(km * 1000)) m · \(ritmo) /100 m" }
        else { detalle = "\(Formato.fijo(km, 2)) km · \(ritmo) \(enBici ? "km/h" : "/km")" }
        let datos = DatosDeLaTarjeta(
            nombre: a.nombre, titulo: a.nombre, detalle: detalle, tipo: pausado ? "pausa" : "cardio", distancia: Formato.fijo(km, 2), ritmo: ritmo,
            etiquetaRitmo: Formato.etiquetaDelRitmo(enBici: enBici, pausado: pausado, enAgua: enAgua), simbolo: a.simbolo, pulso: pantalla.pulso,
            inicioMs: pausado ? nil : e.cronometro.inicio + e.cronometro.pausas, transcurridoS: pausado ? segundos : nil
        )
        PantallaBloqueadaDeCarrera.muestra(datos)
        RelojDeCarrera.manda(datos, deporte: a.deporte)
    }

    /// La página refleja la carrera: el cronómetro con la forma de `useCronometroLibre` (`nativa: true`), o `null`.
    func cronometroParaLaPagina() -> Any {
        guard fase == .enCurso, let c = estado?.cronometro, let a = actividad else { return NSNull() }
        var d: [String: Any] = ["deporte": c.deporte, "inicio": c.inicio, "pausadoEn": c.pausadoEn ?? NSNull(), "pausas": c.pausas, "gps": true, "nativa": true,
                                "actividad": a.paraLaPagina]
        if let x = c.desplazamiento { d["desplazamiento"] = x }
        if c.automatica { d["automatica"] = true }
        if terminando != nil { d["terminando"] = true }
        return d
    }

    private func avisaEstado() {
        oyente?.avisa("estado", ["cronometro": cronometroParaLaPagina(), "visible": pantalla.visible])
    }

    /// El último lugar conocido (al abrir el mapa, antes de que llegue un punto): `(lat, lon)` si es de las últimas 24 h.
    func ultimoLugar() -> CLLocationCoordinate2D? {
        if let p = pantalla.aqui { return CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon) }
        if let l = CLLocationManager().location, -l.timestamp.timeIntervalSinceNow < 3600 { return l.coordinate }
        guard let g = UserDefaults.standard.array(forKey: Self.llaveUltimoLugar) as? [Double], g.count == 3, ahoraMs - g[2] < 24 * 3600 * 1000 else { return nil }
        return CLLocationCoordinate2D(latitude: g[0], longitude: g[1])
    }

    // MARK: El disco

    private struct Guardada: Codable {
        var usuario: String
        var actividad: ActividadDeCarrera
        var estado: EstadoDeCarrera
        var vista: String
        var dormidoEn: Double?
        var pausaAutomatica: Bool
        var terminando: String?
    }

    private lazy var carpeta: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
        let url = base.appendingPathComponent("TrainingLab/carrera", isDirectory: true)
        try? FileManager.default.createDirectory(at: url.appendingPathComponent("bandeja", isDirectory: true), withIntermediateDirectories: true)
        return url
    }()
    private var archivoEnCurso: URL { carpeta.appendingPathComponent("en-curso.json") }
    private var archivoDeTraza: URL { carpeta.appendingPathComponent("traza.json") }
    private func archivoDeBandeja(_ id: String) -> URL {
        carpeta.appendingPathComponent("bandeja/\(id.filter { $0.isLetter || $0.isNumber || $0 == "-" }).json")
    }

    private func guardaPronto() { cambiosSinGuardar = true }

    /// Guarda la carrera que va (y su traza cada 10 s). Se arma aquí y se escribe aparte.
    private func guardaYa(sincrono: Bool = false) {
        guard fase == .enCurso, let e = estado, let a = actividad else { return }
        cambiosSinGuardar = false
        ultimoGuardado = Date()
        let g = Guardada(usuario: usuario, actividad: a, estado: e, vista: pantalla.vista, dormidoEn: dormidoEn, pausaAutomatica: pantalla.pausaAutomatica, terminando: terminando)
        var t: Traza?
        if Date().timeIntervalSince(ultimaTraza) >= Self.cadaTrazaS || e.cronometro.pausadoEn != nil {
            ultimaTraza = Date()
            t = traza
        }
        let (a1, a2) = (archivoEnCurso, archivoDeTraza)
        // Se arma el JSON en la cola del disco, no en el hilo principal (una carrera larga son miles de puntos: revisión, punto G). Lo que se copia aquí son
        // valores: el hilo principal sigue sumando puntos a los suyos.
        let escribe = {
            if let d = try? JSONEncoder().encode(g) { try? d.write(to: a1, options: .atomic) }
            if let t = t, let d = try? JSONEncoder().encode(t) { try? d.write(to: a2, options: .atomic) }
        }
        if sincrono { disco.sync(execute: escribe) } else { disco.async(execute: escribe) }
    }

    private func borraLoEnCurso() {
        let (a1, a2) = (archivoEnCurso, archivoDeTraza)
        disco.async {
            try? FileManager.default.removeItem(at: a1)
            try? FileManager.default.removeItem(at: a2)
        }
    }

    /// Al abrir la app: la carrera que iba (si iOS cerró la app a media carrera) sigue donde iba.
    func restaura() {
        guard fase == .cerrada else { return }
        let g: Guardada? = disco.sync { (try? Data(contentsOf: archivoEnCurso)).flatMap { try? JSONDecoder().decode(Guardada.self, from: $0) } }
        guard let g = g else { return }
        // Ya estaba en la bandeja: la guarda la página (la bandeja manda). Una carrera de hace más de 24 h se da por olvidada (como `cronometroVigente`).
        if let id = g.terminando, disco.sync(execute: { FileManager.default.fileExists(atPath: archivoDeBandeja(id).path) }) { borraLoEnCurso(); return }
        if ahoraMs - g.estado.cronometro.inicio >= 24 * 3600 * 1000 { borraLoEnCurso(); return }
        usuario = g.usuario
        actividad = g.actividad
        estado = g.estado
        dormidoEn = g.dormidoEn
        pantalla.vista = g.vista
        pantalla.pausaAutomatica = g.pausaAutomatica
        traza = disco.sync { (try? Data(contentsOf: archivoDeTraza)).flatMap { try? JSONDecoder().decode(Traza.self, from: $0) } }
            ?? Traza(deporte: g.actividad.deporte, desplazamiento: g.estado.cronometro.desplazamiento, actividad: g.actividad.id, inicioMs: g.estado.cronometro.inicio, app: "iphone")
        fase = .enCurso
        ajustaGpsYSensor()
        arrancaTic()
        refresca()
        // La pantalla bloqueada se vuelve a poner en cuanto la app está al frente (iOS no deja crearla desde el fondo).
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { self.publica(forzado: true) }
    }

    private func escribeEnLaBandeja(_ entrada: EntradaDeBandeja) -> Bool {
        guard let datos = try? JSONEncoder().encode(entrada) else { return false }
        let url = archivoDeBandeja(entrada.id)
        return disco.sync { (try? datos.write(to: url, options: .atomic)) != nil }
    }

    private func borraDeLaBandeja(_ id: String) {
        let url = archivoDeBandeja(id)
        disco.async { try? FileManager.default.removeItem(at: url) }
    }

    /// Las carreras terminadas que la página todavía no guarda, como texto JSON (la página las lee con `JSON.parse`).
    func bandeja() -> [String] {
        let dir = carpeta.appendingPathComponent("bandeja", isDirectory: true)
        return disco.sync {
            let archivos = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
            return archivos.filter { $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
                .compactMap { (try? Data(contentsOf: $0)).flatMap { String(data: $0, encoding: .utf8) } }
        }
    }
}
