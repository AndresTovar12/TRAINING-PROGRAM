import Foundation
import SwiftUI
import WatchConnectivity
import HealthKit
import WatchKit
import CoreLocation

/* EL RELOJ (1 nov 2026, encargo «inicio, sin conexión y reloj», parte 3). Dos maneras de entrenar:

   1. EL IPHONE GUÍA Y EL RELOJ ACOMPAÑA (como antes): el iPhone manda lo que toca (`envia` del plugin), el reloj mide el pulso, lo devuelve en vivo y deja tocar
      «Listo» en la muñeca. Al terminar, el reloj manda su pulso con `transferUserInfo` (modo «acompana»): le llega al entreno del iPhone.

   2. EL RELOJ SOLO (el iPhone en el carro): con el plan que le llegó (`PlanDelReloj`, por el contexto de WatchConnectivity, guardado en disco) entrena una sesión
      del plan o un entreno libre. Toda la lógica corre aquí (`EntrenoDelReloj.swift`) y se guarda en disco con cada serie. Al terminar se guarda en Salud con la
      marca de Training Lab y se manda al iPhone con `transferUserInfo`: Apple lo guarda y lo entrega aunque el iPhone esté lejos, apagado o con la app cerrada.
      Mientras tanto el reloj publica «tengo un entreno en curso» (su contexto): el iPhone lo dice y no deja empezar otro.

   El resultado se guarda en disco ANTES de mandarlo y se borra cuando WatchConnectivity dice que llegó: si la app se cierra en medio, se manda otra vez al
   abrirla (el iPhone no lo duplica: lo reconoce por su id). */

enum PantallaDelReloj: Equatable {
    case inicio
    case sesiones
    case detalle(String)
    case libres
    case catalogo
    case nadar
    /// «Fin de cada tramo» al empezar en el reloj una sesión con tramos de 200 m o más (4 dic 2026, fila 17 del plan).
    case finDeTramo
}

/// Lo que va a empezar en cuanto diga dónde nada: una actividad libre o una sesión del plan.
enum NadoPorEmpezar: Equatable {
    case libre(ActividadDelReloj)
    case sesion(SesionDelReloj, otraVez: Bool)
}

/// Lo que se cambió de la serie que toca antes de darle «Listo» (con + y −, o con la corona).
struct AjusteDelPaso: Equatable {
    var clave: String
    var reps: Double?
    var peso: Double?
}

/// Lo que se pregunta al acabar el reloj de un Set (solo lo que el reloj no sabe: las rondas de un AMRAP, las reps, las calorías…). Una pregunta a la vez.
struct PreguntaDelSet: Equatable {
    var clave: String
    var anota: String
    /// 1: la primera pregunta; 2: las reps sueltas de un AMRAP.
    var paso: Int
    var valor: Double
    var rondas: Double?
    var seg: Int
    /// Cuándo acabó (milisegundos de época): ahí se marca.
    var hora: Double

    var titulo: String {
        switch anota {
        case "rondas": return paso == 1 ? "Rondas completas" : "Reps sueltas"
        case "reps": return "Repeticiones"
        case "cal": return "Calorías"
        default: return "Distancia"
        }
    }
    var detalle: String? {
        switch anota {
        case "rondas": return paso == 2 ? "De la ronda sin terminar" : nil
        case "reps": return "En total"
        case "km": return "En km"
        case "m": return "En metros"
        default: return nil
        }
    }
    var salto: Double { anota == "km" ? 0.5 : anota == "m" ? 50 : 1 }
    var otraMas: Bool { anota == "rondas" && paso == 1 }
}

/// Lo que dice un límite al tocar «Listo»: «✓ Lo lograste» o «8 seg de más», y cuánto tardó. Se quita solo.
struct VeredictoDelLimite: Equatable {
    var clave: String
    var logrado: Bool
    var seg: Int
    var deMas: Int
    var nombre: String
    var hasta: Double
}

/// La pantalla del final: el resumen y si ya llegó al iPhone.
struct FinDelReloj: Equatable {
    var id: String
    var modo: String
    var titulo: String
    var nombre: String?
    var segundos: Double
    var hechas: Int?
    var deSeries: Int?
    var metros: Double?
    var pulsoMedio: Int?
    var quien: String
    var conMapa: Bool
    /// Nadar en alberca: los largos y de cuánto es cada uno.
    var largos: Int?
    var largo: Double?
}

/// El tramo que manda el iPhone en la pantalla interactiva (ver `PasoConGps.jsx`, `delTramo`).
struct TramoDelIphone: Decodable, Equatable {
    var n: Int
    var de: Int
    var metaM: Double
    var metaS: Double?
    var fase: String
    var desdeMs: Double?
    var pausado: Bool
    var segFijo: Double?
    var faltan: Double
    var parte: Double
    var tarde: Bool
}

/// Un paso de lo que sigue, como lo manda el iPhone (8 dic 2026, `colaDelReloj` en `lib/relojGuiado.js`). `auto`: al acabar su `seg` pasa solo al siguiente;
/// `local`: el reloj puede darle «Listo» y avanzar sin el iPhone.
struct PasoGuiado: Decodable, Equatable {
    var clave: String
    var tipo: String
    var titulo: String
    var detalle: String
    var seg: Double?
    var auto: Bool
    var local: Bool
}

final class ModeloDelEntreno: NSObject, ObservableObject, WCSessionDelegate {
    /// Una sola instancia para toda la app: la usan las pantallas y el delegado que recibe el arranque desde el iPhone.
    static let compartido = ModeloDelEntreno()

    /// La marca que lleva cada entreno que este reloj guarda en Salud (ver `MARCA_DEL_RELOJ` en `relojSinTelefono.js`): así el iPhone no lo vuelve a traer de Salud.
    static let marcaDeSalud = "TrainingLab"
    /// Si el iPhone deja de avisar tanto tiempo mientras guía (se cerró la app, se apagó), el reloj cierra solo ese entreno para no gastar batería midiendo para nadie.
    private static let sinNoticiasMax: TimeInterval = 45 * 60
    /// El último largo de alberca que se eligió.
    private static let llaveDelLargo = "nadar.largo"

    // MARK: El plan

    @Published private(set) var plan: PlanDelReloj?
    @Published private(set) var planLlegoEn: Date?
    @Published var pantalla: PantallaDelReloj = .inicio
    /// Las sesiones que se terminaron en este reloj (id → día): salen con ✓ aunque el iPhone todavía no lo sepa.
    @Published private(set) var hechasAqui: [String: String] = [:]

    // MARK: El entreno del reloj (sin el iPhone)

    @Published private(set) var entreno: EntrenoGuardado?
    /// 0 = los controles (se llega deslizando a la derecha desde la serie, como la app Entreno de Apple), 1 = la serie.
    @Published var pagina = 1
    @Published var ajuste: AjusteDelPaso?
    @Published var ajustando = false
    @Published var confirmando = false
    @Published var fin: FinDelReloj?
    @Published private(set) var entregados: Set<String> = []
    @Published private(set) var subidos: Set<String> = []
    @Published private(set) var telefonoCerca = false
    @Published private(set) var metros: Double?
    private var vibroLaMeta: String?
    /// Lo que se pregunta al acabar un Set con reloj, y lo que dice un límite.
    @Published var preguntaDelSet: PreguntaDelSet?
    @Published var veredicto: VeredictoDelLimite?
    /// El ritmo de ahora (segundos por km, de los últimos ~20 s del GPS) y cómo va contra la meta (ritmo o zona).
    @Published private(set) var ritmoAhora: Double?
    private var muestrasDelRitmo: [(t: Double, m: Double)] = []
    private var claveDelRitmo: String?
    private var estadoAvisado: [String: EstadoDeMeta] = [:]
    private var ultimoAvisoDeMeta: Double = 0
    /// Lo que ya vibró en el reloj de un Set (el tramo que se vio, el último minuto) y el último segundo del 3, 2, 1.
    private var tramoVisto: [String: Int] = [:]
    /// El «Por tiempo» que ya vibró por su meta (una vez por Set) y la última alerta del iPhone que vibró (11 dic 2026).
    private var metaVibro: String?
    private var alertaVista: String?
    private var ultimoMinutoVibro: String?
    private var tresDosUnoVisto: Int?
    private var porNadar: NadoPorEmpezar?
    /// El iPhone pidió «Seguirlo aquí»: al terminar, el resultado va a medias (`pasa`) y no se marca hecha aquí.
    private var pasaAlTelefono = false
    /// FIN DE CADA TRAMO EN EL RELOJ (4 dic 2026): si empieza aquí una sesión con tramos de 200 m o más, elige «Manual» o «Automático» (sin línea gris).
    /// En Automático el tramo se marca solo al llegar a la meta (lo mide el reloj); el «Listo» sigue en pantalla por si no avanza (caminadora, bici fija).
    private var porElegirFin: (sesion: SesionDelReloj, otraVez: Bool)?
    private var antesDeElegirFin: PantallaDelReloj = .inicio
    @Published private(set) var finAutomatico = UserDefaults.standard.bool(forKey: "finDeTramo.automatico")
    private var antesDeNadar: PantallaDelReloj = .inicio

    // MARK: Cuando el iPhone guía (como antes)

    @Published var activo = false
    @Published var titulo = "Training Lab"
    @Published var detalle = ""
    @Published var tipo = "trabajo"
    @Published var finMs: Double?
    @Published var inicioMs: Double?
    /// En pausa (3 dic 2026): los segundos que faltaban al pausar en el iPhone. Se ven fijos, sin correr.
    @Published var fijoS: Double?
    /// El texto del botón principal (3 dic 2026): el mismo que el iPhone, «Empezar» o «Llegué» en un tramo. `nil`: «Listo». Vacío: sin botón (fin automático).
    @Published var boton: String?
    /// El tramo de la pantalla interactiva del iPhone (4 dic 2026): «2/4», el tiempo contra la meta, la barra y lo que falta. `nil` fuera de un tramo.
    @Published var tramo: TramoDelIphone?
    @Published var pulso = 0
    /* EL RELOJ SIGUE AUNQUE EL IPHONE DUERMA (8 dic 2026, urgente). Con cada paso, el iPhone manda su clave y lo que sigue. Al acabar el tiempo de un descanso
       o de un paso que pasa solo, el reloj enseña el siguiente sin esperar al iPhone; en un paso simple, su «Listo» avanza aquí mismo y viaja con su clave y su
       hora (el iPhone lo guarda y, al despertar, la página queda en el mismo paso). Solo cuando el iPhone guía: el entreno propio del reloj no pasa por aquí. */
    private var claveGuiada: String?
    private var colaGuiada: [PasoGuiado] = []
    /// La hora de envío (`en`, del iPhone) del último estado guiado aplicado. Llega dos veces (contexto + mensaje) y el contexto puede llegar tarde:
    /// un estado con `en` menor o igual se ignora, así nunca se regresa a uno viejo (11 dic 2026, «el reloj se queda en Descanso»).
    private var ultimoEnGuiado: Double = 0
    private var sigueSolo = false
    private var listoLocal = false
    private var inicioEntrenoMs: Double?
    /* EL RELOJ SIGUE SIN EL IPHONE (11 dic 2026). El id de la sesión (`almacén|llave`, el de `plan.json`) que manda la página con cada estado, cuánto lleva sin
       el iPhone (15 s despierto: un tirón del Bluetooth no debe cambiar de modo), y las series que ya se le mandaron (cuando el reloj sigue solo, cada una viaja al iPhone en el acto). */
    private var idSesionGuiada: String?
    private var sinIphone = CuentaSinIphone()
    private var avanzoElIphoneEn: Date?
    private var marcasMandadas: Set<String> = []
    /// El iPhone terminó el entreno mientras el reloj seguía solo: el reloj cierra su medición, pero su resultado va como «acompaña» (sin la sesión), porque el iPhone
    /// ya la tiene completa (si no, volvería a aplicarse y saldría repetida).
    private var cierraComoAcompana = false
    /* EL RELOJ NUNCA DEPENDE DEL TELÉFONO (24 dic 2026). Un toque que decide el iPhone («Pausa», «Seguir», «Terminar», «Llegué»…) espera su respuesta 2.5 s. Si el
       iPhone no está al alcance, el mensaje falla o su página duerme, el reloj toma el entreno en el mismo punto (`seguirSinTelefono`) y hace lo que se tocó. */
    private struct ToqueEnEspera { var id: String; var accion: String; var boton: String?; var t: Double }
    private var enEspera: ToqueEnEspera?
    private static let esperaDelIphone: TimeInterval = 2.5
    /// La pausa y el tiempo del paso, como los mandó el iPhone: con esto el reloj sigue en el mismo punto.
    private var pausaGuiada: (enPausa: Bool, en: Double?, restan: Double?) = (false, nil, nil)
    private var corridoGuiado: (desde: Double?, lleva: Double?) = (nil, nil)
    /// El iPhone acaba de pasar a otro paso sin que se tocara aquí: el dedo que ya iba a la serie de antes no debe marcar la que sigue.
    private var cambioElIphoneEn: Date?
    private var ultimoToqueEn = Date.distantPast
    /// La sesión que mandó el iPhone porque no estaba en el plan del reloj, y cuándo se le pidió.
    private var sesionMandada: SesionDelReloj? = DiscoDelReloj.lee(SesionDelReloj.self, de: "sesion-guiada.json")
    private var pedidaEn = Date.distantPast
    /// La última vez que se le mandó algo al iPhone: sin nada en 5 s va un «aquí sigo», para que sepa que el reloj está encendido aunque no mida el pulso.
    private var ultimaSenalEn = Date.distantPast
    private var ultimaNoticia = Date()
    private var hapticoDe: Double?
    /// El 3, 2, 1 de un descanso o un paso por tiempo (1 dic 2026): el último segundo que ya vibró, para no repetirlo.
    private var cuentaVibrada: String?
    private var deporteGuiado = "otro"
    private var pulsoGuiado: [[Double]] = []
    private var ultimosMetros: Double = -1
    private var ultimosMetrosMandados = Date.distantPast

    let medidor = MedidorDelReloj()
    private var reloj: Timer?

    override init() {
        super.init()
        plan = DiscoDelReloj.lee(PlanDelReloj.self, de: "plan.json")
        if let ms = DiscoDelReloj.lee(Double.self, de: "plan-llego.json") { planLlegoEn = Date(timeIntervalSince1970: ms / 1000) }
        hechasAqui = DiscoDelReloj.lee([String: String].self, de: "hechas.json") ?? [:]
        // Volver al entreno: si había uno en curso (el reloj se apagó o se cerró la app), se retoma donde iba, con todo lo ya marcado.
        entreno = DiscoDelReloj.lee(EntrenoGuardado.self, de: "entreno.json")
        WKInterfaceDevice.current().isBatteryMonitoringEnabled = true
        medidor.alPulso = { [weak self] bpm, cuando in self?.llegaPulso(bpm, cuando) }
        medidor.alPunto = { [weak self] p in self?.llegaPunto(p) }
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
        reloj = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.cadaSegundo() }
        if let e = entreno, e.delGuiado == true { marcasMandadas = Set(e.hechos.keys).union(e.saltados.keys) } // las que ya tenía, el iPhone ya las recibió
        if entreno != nil { recuperaEntreno() }
    }

    // MARK: Lo que se ve en el inicio

    /// Las sesiones de hoy (las del plan que llegó, con ✓ las que se hicieron aquí o en el iPhone). `nil` si el plan de hoy no está en el reloj.
    var sesionesDeHoy: [SesionDelReloj]? {
        guard let plan = plan, let dia = plan.dia(claveDeHoy()) else { return nil }
        let hoy = claveDeHoy()
        return dia.sesiones.map { s in
            var x = s
            if hechasAqui[s.id] == hoy { x.hecha = true }
            return x
        }
    }
    var sinPlan: Bool { plan?.sinPlan == true }
    /// «Tus actividades» (las del iPhone); sin plan todavía, las de siempre.
    var actividades: [ActividadDelReloj] {
        let a = plan?.actividades ?? []
        return a.isEmpty ? ActividadDelReloj.basicas : a
    }
    var catalogo: [GrupoDelReloj] {
        let g = plan?.catalogo ?? []
        return g.isEmpty ? [GrupoDelReloj(grupo: "Actividades", actividades: ActividadDelReloj.basicas)] : g
    }
    func sesion(_ id: String) -> SesionDelReloj? { sesionesDeHoy?.first { $0.id == id } }

    // MARK: Empezar en el reloj

    private func bateria() -> Double? {
        let b = WKInterfaceDevice.current().batteryLevel
        return b >= 0 ? (Double(b) * 100).rounded() / 100 : nil
    }

    /// La ubicación que lleva el entreno: el GPS si tiene mapa; si no, la ubicación en silencio (solo con permiso del recorrido y con batería), o nada.
    private func ubicacionPara(gps: Bool) -> ModoDeUbicacion {
        if gps { return .gps }
        guard plan?.recorrido == true else { return .no }
        if ProcessInfo.processInfo.isLowPowerModeEnabled { return .no }
        if let b = bateria(), b < 0.3 { return .no }
        return .silencio
    }

    func empiezaSesion(_ s: SesionDelReloj, otraVez: Bool) {
        guard entreno == nil, !activo else { return }
        if s.deporte == "natacion" { preguntaDondeNada(.sesion(s, otraVez: otraVez)); return }
        if s.pasos.contains(where: { $0.porDistancia && ($0.m ?? 0) >= 200 }) {
            porElegirFin = (s, otraVez)
            antesDeElegirFin = pantalla
            pantalla = .finDeTramo
            return
        }
        arrancaSesion(s, otraVez: otraVez, nado: nil)
    }

    /// Eligió «Manual» o «Automático»: se recuerda y empieza la sesión.
    func eligeFinDeTramo(automatico: Bool) {
        guard let p = porElegirFin else { return }
        finAutomatico = automatico
        UserDefaults.standard.set(automatico, forKey: "finDeTramo.automatico")
        porElegirFin = nil
        pantalla = antesDeElegirFin
        arrancaSesion(p.sesion, otraVez: p.otraVez, nado: nil)
    }

    func noEligeFinDeTramo() {
        porElegirFin = nil
        pantalla = antesDeElegirFin
    }

    func empiezaLibre(_ a: ActividadDelReloj) {
        guard entreno == nil, !activo else { return }
        if a.preguntaDonde { preguntaDondeNada(.libre(a)); return }
        arrancaLibre(a, nado: nil)
    }

    private func arrancaSesion(_ s: SesionDelReloj, otraVez: Bool, nado: NadoDelReloj?) {
        let deporte = s.deporte ?? "fuerza"
        let gps = nado.map { !$0.esAlberca } ?? (["correr", "caminar", "bici", "senderismo"].contains(deporte) || s.pasos.contains { ($0.m ?? 0) >= 200 })
        let modo: ModoDeUbicacion = nado?.esAlberca == true ? .no : ubicacionPara(gps: gps)
        let e = EntrenoGuardado(id: UUID().uuidString, modo: "sesion", usuario: plan?.usuario, inicio: ahoraMs(), enLibras: plan?.enLibras ?? false, sesion: s,
                                otraVez: otraVez, actividad: nil, deporte: deporte, ubicacion: modo.rawValue, bateriaInicio: bateria(), natacion: nado)
        arranca(e, configuracion: configuracionDeApple(deporte: deporte, gps: gps, largoDeAlberca: nado?.largo), ubicacion: modo)
    }

    private func arrancaLibre(_ a: ActividadDelReloj, nado: NadoDelReloj?) {
        var actividad = a
        if let nado = nado { actividad.gps = !nado.esAlberca }
        let modo: ModoDeUbicacion = nado?.esAlberca == true ? .no : ubicacionPara(gps: actividad.gps)
        let e = EntrenoGuardado(id: UUID().uuidString, modo: "libre", usuario: plan?.usuario, inicio: ahoraMs(), enLibras: plan?.enLibras ?? false, sesion: nil,
                                otraVez: false, actividad: actividad, deporte: a.deporte, ubicacion: modo.rawValue, bateriaInicio: bateria(), natacion: nado)
        arranca(e, configuracion: configuracionDeApple(deporte: a.deporte, actividad: a.id, gps: actividad.gps, largoDeAlberca: nado?.largo), ubicacion: modo)
    }

    // MARK: Nadar: dónde

    private func preguntaDondeNada(_ que: NadoPorEmpezar) {
        porNadar = que
        antesDeNadar = pantalla
        pantalla = .nadar
    }

    /// El largo que sale elegido: el último que se usó; la primera vez, 25 m.
    var ultimoLargo: Double {
        let l = UserDefaults.standard.double(forKey: Self.llaveDelLargo)
        return l >= NadoDelReloj.largoMinimo && l <= NadoDelReloj.largoMaximo ? l : 25
    }

    func nadaEnAlberca(largo: Double) {
        let medido = min(NadoDelReloj.largoMaximo, max(NadoDelReloj.largoMinimo, largo.rounded()))
        UserDefaults.standard.set(medido, forKey: Self.llaveDelLargo)
        empiezaNado(.alberca(largo: medido))
    }

    func nadaEnAguasAbiertas() { empiezaNado(.aguasAbiertas) }

    func noNada() {
        porNadar = nil
        pantalla = antesDeNadar
    }

    private func empiezaNado(_ nado: NadoDelReloj) {
        guard let que = porNadar, entreno == nil, !activo else { return }
        porNadar = nil
        pantalla = antesDeNadar
        switch que {
        case .libre(let a): arrancaLibre(a, nado: nado)
        case .sesion(let s, let otraVez): arrancaSesion(s, otraVez: otraVez, nado: nado)
        }
    }

    private func arranca(_ e: EntrenoGuardado, configuracion: HKWorkoutConfiguration, ubicacion: ModoDeUbicacion) {
        entreno = e
        fin = nil
        ajuste = nil
        ajustando = false
        confirmando = false
        pagina = 1
        metros = nil
        guardaEntreno()
        publicaEstado()
        WKInterfaceDevice.current().play(.start)
        // Sin permiso de Salud el entreno sigue igual (las series se marcan y llegan al iPhone); solo no hay pulso.
        medidor.empieza(configuracion, ubicacion: ubicacion) { ok in if !ok { print("Reloj: el entreno sigue sin medir el pulso") } }
    }

    /// Volver al entreno después de que el reloj se apagó o la app se cerró: se engancha al entreno que Salud sigue midiendo (si sigue) y se queda donde iba.
    func recuperaEntreno() {
        guard let e = entreno else { return }
        medidor.recupera { [weak self] ok in
            guard ok else { return }
            self?.medidor.sigueUbicacion(ModoDeUbicacion(rawValue: e.ubicacion) ?? .no)
        }
    }

    // MARK: Lo que se toca durante el entreno

    private func cambia(_ hacer: (inout EntrenoGuardado) -> Void) {
        guard var e = entreno else { return }
        hacer(&e)
        entreno = e
        guardaEntreno()
        mandaMarcasNuevas()
    }

    /// Los metros del entreno: los que mide Salud; si Salud no mide distancia para esa actividad (patines, surf, kayak) y lleva mapa, los de la ruta.
    /// En alberca, los largos × su largo.
    private func metrosDe(_ e: EntrenoGuardado) -> Double? {
        if let n = e.natacion, n.esAlberca, let largo = n.largo {
            let largos = largosDeAlberca(eventos: medidor.eventosDeVuelta(), metros: medidor.metros(), largo: largo)
            return largos > 0 ? Double(largos) * largo : nil
        }
        if let m = medidor.metros() { return m }
        return e.ubicacion == ModoDeUbicacion.gps.rawValue && e.metrosDeLaRuta > 0 ? e.metrosDeLaRuta : nil
    }

    /// Los metros que lleva el paso que toca (un paso por distancia del plan, con el GPS del reloj).
    var metrosDelPaso: Double? {
        guard let e = entreno, let p = e.actual, p.porDistancia, e.clavePasoConMetros == p.c, let total = metros else { return nil }
        return max(0, total - (e.metrosAlEmpezarPaso ?? 0))
    }

    /// «Listo»: marca la serie (o el descanso) con lo que se cambió, y si era la última, termina.
    func listo() {
        guard !recienAvanzo, let e = entreno, let p = e.actual else { return }
        let ahora = ahoraMs()
        var reps: String?
        var kg: String?
        var seg: Int?
        if !p.esDescanso {
            if let a = ajuste, a.clave == p.c {
                if let r = a.reps, r != (p.rv ?? -1) { reps = textoDeNumero(r) }
                if let k = a.peso, k != (p.pv ?? -1) { kg = textoDeNumero(aKilos(k, enLibras: e.enLibras)) }
            }
            // Un paso por distancia: lo que midió el GPS y lo que tardó (como el paso con GPS del iPhone).
            if p.porDistancia, let medido = metrosDelPaso, medido >= 10 {
                reps = p.u == "km" ? textoDeNumero(medido / 1000) : p.u == "yd" ? textoDeNumero((medido / 0.9144).rounded()) : textoDeNumero(medido.rounded())
                seg = e.segundosDelTramo(ahora: ahora)
            }
            // Un límite: lo que tardó desde «Empezar» (el iPhone dice si lo logró con esto), y aquí mismo, el veredicto.
            if p.conLimite, let lim = p.lim, let c = e.corrido(de: p, ahora: ahora), c > 0 {
                let tardo = max(1, Int((c / 1000).rounded()))
                seg = tardo
                veredicto = VeredictoDelLimite(clave: p.c, logrado: tardo <= lim, seg: tardo, deMas: max(0, tardo - lim), nombre: p.n, hasta: ahora + 3000)
                WKInterfaceDevice.current().play(tardo <= lim ? .success : .retry)
            }
        }
        let conVeredicto = veredicto?.clave == p.c
        ajuste = nil
        cambia { $0.listo(reps: reps, kg: kg, seg: seg, en: ahora) }
        if !conVeredicto { WKInterfaceDevice.current().play(.click) }
        if entreno?.completo == true {
            // El último paso era un límite: primero se ve si lo logró, y luego termina.
            if conVeredicto {
                DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in if self?.entreno?.completo == true { self?.termina() } }
            } else {
                termina()
            }
        }
    }

    func saltaDescanso() {
        guard !recienAvanzo else { return }
        cambia { $0.listo(en: ahoraMs()) }
        if entreno?.completo == true { termina() }
    }
    func masQuince() {
        cambia { $0.masTiempo(15) }
        // Si seguía uno que empezó en el iPhone, allá el descanso también se alarga (24 dic 2026).
        if let e = entreno, e.delGuiado == true, let p = e.actual, p.esDescanso {
            let ahora = ahoraMs()
            mandaToque(["accion": "mas15", "clave": p.c, "t": ahora, "id": "\(e.id):mas15:\(Int64(ahora))"])
        }
    }

    /// «Empezar» un paso que cuenta un tiempo (regla 19): con 3, 2, 1, salvo lo que va por marca.
    func empieza() {
        tresDosUnoVisto = nil
        cambia { $0.empieza(en: ahoraMs()) }
        WKInterfaceDevice.current().play(.start)
    }

    /// «Terminé»: un paso por tiempo antes de que acabe (se marca ya), o un Set que cuenta hacia arriba («Por tiempo»).
    func termine() {
        guard let e = entreno, let p = e.actual else { return }
        if p.conRelojDeSet { acabaElSet(p, en: ahoraMs()); return }
        listo()
    }

    /// El reloj de un Set acabó (por tiempo, por su tope o con «Terminé»): lo que el reloj ya sabe se guarda solo; lo que no, se pregunta una vez.
    private func acabaElSet(_ p: PasoDelReloj, en hora: Double, porTiempo: Bool = false) {
        guard let e = entreno, let f = p.f, preguntaDelSet?.clave != p.c else { return }
        let c = e.corrido(de: p, ahora: hora) ?? 0
        let tramos = f.tramos
        let marcas = e.marcasDeSet?[p.c] ?? []
        let v = vistaDelSet(f, tramos, seg: c / 1000, marcas: marcas)
        // Un «Por tiempo» cuenta todo lo que duró (su meta no corta); lo demás, hasta su tope.
        let seg = f.id == "portiempo" ? (marcas.count >= tramos.count ? v.total : Int(max(0, c) / 1000)) : (f.tope.map { min($0, v.total) } ?? v.total)
        WKInterfaceDevice.current().play(.success)
        switch f.an {
        case "tiempo" where f.id == "portiempo":
            guardaSet(resultadoPorTiempo(f, tramos, marcas: marcas, seg: seg), clave: p.c, en: hora, porTiempo: porTiempo)
        case "tiempo":
            guardaSet(ResultadoDeSet(anota: "tiempo", valor: Double(seg), extra: nil, seg: seg), clave: p.c, en: hora, porTiempo: porTiempo)
        case "cumplido":
            let hechos = tramos.prefix(v.i).filter { !$0.descanso }.count
            guardaSet(ResultadoDeSet(anota: "cumplido", valor: Double(hechos), extra: nil, seg: seg, de: f.deTrabajo), clave: p.c, en: hora, porTiempo: porTiempo)
        case "rondas", "reps", "cal", "km", "m":
            preguntaDelSet = PreguntaDelSet(clave: p.c, anota: f.an, paso: 1, valor: 0, rondas: nil, seg: seg, hora: hora)
        default:
            guardaSet(nil, clave: p.c, en: hora, porTiempo: porTiempo)
        }
    }

    /// Lo que se guarda de un «Por tiempo» (11 dic 2026): el total, lo que tardó cada ejercicio, cada ronda, la meta y si la pasó.
    private func resultadoPorTiempo(_ f: FormatoDelReloj, _ tramos: [TramoDelSet], marcas: [Double], seg: Int) -> ResultadoDeSet {
        var durs: [Int] = []
        var antes = 0.0
        for m in marcas.prefix(tramos.count) {
            durs.append(max(0, Int(((m - antes) / 1000).rounded())))
            antes = m
        }
        let hechos = Array(tramos.prefix(durs.count))
        let lapsos = hechos.map { t -> LapsoDeSet in
            let nombre = t.ejercicio.flatMap { $0 < f.l.count ? f.l[$0] : nil } ?? (t.etiqueta ?? "")
            return LapsoDeSet(tipo: t.descanso ? "descanso" : "trabajo", vuelta: t.vuelta, ejercicio: t.ejercicio, etiqueta: String(nombre.prefix(60)))
        }
        var rondas: [Int] = []
        for (t, d) in zip(hechos, durs) where t.vuelta >= 1 {
            while rondas.count < t.vuelta { rondas.append(0) }
            rondas[t.vuelta - 1] += d
        }
        // Las rondas del plan y las completas: una ronda cuenta solo si se hizo su último tramo.
        let rondasDe = max(1, tramos.map { $0.vuelta }.max() ?? 1)
        let rondasHechas = (1...rondasDe).filter { v in
            guard let ultimo = tramos.lastIndex(where: { max(1, $0.vuelta) == v }) else { return false }
            return ultimo < durs.count
        }.count
        return ResultadoDeSet(anota: "tiempo", valor: Double(seg), extra: nil, seg: seg, de: nil, tramos: durs, lapsos: lapsos,
                              rondasSeg: rondas.isEmpty ? nil : rondas, rondasDe: rondasDe, rondasHechas: rondasHechas,
                              meta: f.tope, pasoMeta: f.tope.map { seg >= $0 })
    }

    /// «Listo» en un «Por tiempo» (11 dic 2026): termina el ejercicio que toca; con el último, se guarda el Set.
    func listoDelSet() {
        guard let e = entreno, let p = e.actual, p.conRelojDeSet, let f = p.f, f.id == "portiempo" else { return }
        let ahora = ahoraMs()
        guard let c = e.corrido(de: p, ahora: ahora), c >= 0 else { return }
        cambia { $0.marcaDelSet(c, clave: p.c) }
        WKInterfaceDevice.current().play(.click)
        if (entreno?.marcasDeSet?[p.c]?.count ?? 0) >= f.tramos.count { acabaElSet(p, en: ahora) }
    }

    private func guardaSet(_ r: ResultadoDeSet?, clave: String, en hora: Double, porTiempo: Bool) {
        preguntaDelSet = nil
        cambia { $0.guardaSet(r, clave: clave, en: hora, porTiempo: porTiempo) }
        if entreno?.completo == true { termina() }
    }

    /// «Siguiente» o «Guardar» en la pregunta del Set.
    func respondeSet(_ valor: Double) {
        guard var q = preguntaDelSet else { return }
        if q.otraMas {
            q.rondas = valor
            q.paso = 2
            q.valor = 0
            preguntaDelSet = q
            return
        }
        let r = q.anota == "rondas"
            ? ResultadoDeSet(anota: "rondas", valor: q.rondas ?? 0, extra: valor, seg: q.seg)
            : ResultadoDeSet(anota: q.anota, valor: valor, extra: nil, seg: q.seg)
        // Se marca al contestar, no al acabar: el descanso de después no debe correr mientras contesta (su duración ya va en `seg`).
        guardaSet(r, clave: q.clave, en: ahoraMs(), porTiempo: false)
    }
    func deshaz() {
        ajuste = nil
        preguntaDelSet = nil
        veredicto = nil
        tramoVisto = [:]
        ultimoMinutoVibro = nil
        estadoAvisado = [:]
        let ahora = ahoraMs()
        var deshecha: String?
        cambia { deshecha = $0.deshaz(); $0.deshechoEn = ahora }
        // Si seguía solo, el iPhone ya tiene esa serie: se deshace allá también (12 dic 2026). Si no, al volver a marcarla con otro peso se quedaba el primero.
        if let e = entreno, e.delGuiado == true, let clave = deshecha {
            mandaToque(["accion": "deshacer", "clave": clave, "t": ahora, "id": "\(e.id):\(clave):deshacer:\(Int64(ahora))"])
        }
        pagina = 1
    }
    func saltaEjercicio() {
        ajuste = nil
        preguntaDelSet = nil
        cambia { $0.saltaEjercicio(en: ahoraMs()) }
        pagina = 1
        if entreno?.completo == true { termina() }
    }
    func pausaOSigue() {
        guard let e = entreno else { return }
        let ahora = ahoraMs()
        muestrasDelRitmo = []
        let pausa = e.pausadoEn == nil
        if pausa {
            cambia { $0.pausa(en: ahora) }
            medidor.pausa()
        } else {
            cambia { $0.reanuda(en: ahora) }
            medidor.reanuda()
        }
        // Si seguía uno que empezó en el iPhone, allá también se pausa o se sigue (24 dic 2026).
        if e.delGuiado == true, let clave = e.actual?.c {
            let accion = pausa ? "pausa" : "seguir"
            mandaToque(["accion": accion, "clave": clave, "t": ahora, "id": "\(e.id):\(accion):\(Int64(ahora))"])
        }
        pagina = 1
    }

    /// «Terminar» de los controles: una sesión del plan pregunta antes; un entreno libre termina de una vez.
    func pideTerminar() {
        guard let e = entreno else { return }
        if e.conPasos { confirmando = true } else { termina() }
    }

    /// Termina el entreno del reloj: lo guarda en Salud (con la marca de Training Lab), arma el resultado y lo manda al iPhone. Sin nada que guardar (una sesión
    /// sin ninguna serie marcada, o un entreno libre de menos de 30 s), se descarta.
    func termina() {
        guard let e = entreno else { return }
        confirmando = false
        ajustando = false
        ajuste = nil
        preguntaDelSet = nil
        veredicto = nil
        let ahora = ahoraMs()
        let segundos = e.transcurrido(ahora: ahora) / 1000
        // El iPhone terminó mientras el reloj seguía solo: la medición se guarda siempre, y va como «acompaña» (la sesión la tiene completa el iPhone).
        let comoAcompana = cierraComoAcompana
        cierraComoAcompana = false
        let guardar = comoAcompana || (e.conPasos ? e.algoMarcado : segundos >= 30)
        // Lo que midió Salud, antes de cerrar la sesión.
        let fcMedia = medidor.pulsoMedio()
        let fcMax = medidor.pulsoMaximo()
        let kcal = medidor.calorias()
        let metrosTotales = metrosDe(e)
        entreno = nil
        DiscoDelReloj.borra("entreno.json")
        publicaEstado()
        pagina = 1
        guard guardar else {
            medidor.termina(guardar: false, metadatos: [:]) { _ in }
            pantalla = .inicio
            return
        }
        WKInterfaceDevice.current().play(.stop)
        let pasa = pasaAlTelefono
        pasaAlTelefono = false
        if let s = e.sesion, !pasa, !comoAcompana {
            // Solo cuenta lo de hoy (mañana manda el plan que llegue): lo de otros días se quita.
            let hoy = claveDeHoy()
            hechasAqui = hechasAqui.filter { $0.value == hoy }
            hechasAqui[s.id] = hoy
            DiscoDelReloj.guarda(hechasAqui, en: "hechas.json")
        }
        let conMapa = e.ubicacion == ModoDeUbicacion.gps.rawValue
        let todas = e.conPasos && e.hechas >= e.total
        let largoDeAlberca = e.natacion?.esAlberca == true ? e.natacion?.largo : nil
        // «Seguirlo aquí»: no hay pantalla del final; el iPhone toma el entreno y el reloj pasa a acompañarlo.
        if !pasa {
            fin = FinDelReloj(
                id: e.id, modo: e.modo,
                titulo: e.modo == "libre" ? "\(e.actividad?.nombre ?? "Entreno"): guardado" : (todas || !e.conPasos ? "¡Terminaste!" : "Guardado"),
                nombre: e.sesion?.nombre, segundos: segundos, hechas: e.conPasos ? e.hechas : nil, deSeries: e.conPasos ? e.total : nil,
                metros: conMapa ? metrosTotales : nil, pulsoMedio: fcMedia, quien: e.sesion?.quien ?? "tu coach", conMapa: conMapa,
                largos: largoDeAlberca.map { largosDeAlberca(eventos: 0, metros: metrosTotales, largo: $0) }, largo: largoDeAlberca
            )
        }
        var metadatos: [String: Any] = [Self.marcaDeSalud: comoAcompana ? "acompana" : "reloj", "TrainingLabId": e.id]
        if let n = e.natacion {
            let lugar: HKWorkoutSwimmingLocationType = n.esAlberca ? .pool : .openWater
            metadatos[HKMetadataKeySwimmingLocationType] = lugar.rawValue
            if let largo = n.largo { metadatos[HKMetadataKeyLapLength] = HKQuantity(unit: .meter(), doubleValue: largo) }
        }
        medidor.termina(guardar: true, metadatos: metadatos) { [weak self] w in
            guard let self = self else { return }
            let hk = w?.uuid.uuidString
            let id = hk ?? e.id
            let finMs = w.map { $0.endDate.timeIntervalSince1970 * 1000 } ?? ahora
            let nado = self.nadoAlTerminar(e, w, metrosAntes: metrosTotales)
            let distancia = nado == nil ? (conMapa ? metrosTotales : nil) : nado?.metros
            let r = ResultadoDelReloj(
                id: id, hk: hk, usuario: e.usuario ?? self.plan?.usuario, modo: comoAcompana ? "acompana" : e.modo, deporte: e.deporte,
                inicio: w.map { $0.startDate.timeIntervalSince1970 * 1000 } ?? e.inicio, fin: finMs, duracion: w?.duration ?? segundos,
                kcal: kcal, fcMedia: fcMedia, fcMax: fcMax, distancia: distancia,
                pulso: adelgaza(e.pulso, a: 720), ruta: e.ruta.count >= 2 ? rutaParaMandar(e.ruta) : nil,
                rutaSilenciosa: e.ubicacion == ModoDeUbicacion.silencio.rawValue ? true : nil,
                bateria: BateriaDelReloj(inicio: e.bateriaInicio, fin: self.bateria(), ubicacion: e.ubicacion),
                // De los pasos, solo los ejercicios: es lo que el iPhone necesita para anotar lo hecho como siempre (`exDataTrasListo`).
                sesion: comoAcompana ? nil : e.sesion.map { s in
                    SesionHecha(
                        almacen: s.almacen, llave: s.llave, nombre: s.nombre, de: s.de, otraVez: e.otraVez, entreno: e.avance(fin: finMs), pasos: s.pasos.filter { $0.t == "e" },
                        formatos: (e.formatos ?? [:]).isEmpty ? nil : e.formatos, delGuiado: e.delGuiado
                    )
                },
                actividad: e.actividad,
                natacion: nado?.lugar,
                pasa: pasa ? true : nil
            )
            if self.fin?.id == e.id {
                self.fin?.id = id
                if let nado = nado {
                    self.fin?.metros = conMapa ? nado.metros : nil
                    self.fin?.largos = nado.lugar.largos
                }
            }
            self.manda(r)
        }
    }

    /// Nadar, ya cerrado el entreno: dónde fue, con sus largos, y los metros. Salud procesa la natación por tandas: lo que quedó en el `HKWorkout` es lo más completo.
    /// En alberca, los metros son los largos × su largo. `nil` si no se estaba nadando con la pregunta (otro deporte, o un entreno de antes de actualizar).
    private func nadoAlTerminar(_ e: EntrenoGuardado, _ w: HKWorkout?, metrosAntes: Double?) -> (lugar: NadoDelReloj, metros: Double?)? {
        guard var n = e.natacion else { return nil }
        let deSalud = w?.statistics(for: HKQuantityType(.distanceSwimming))?.sumQuantity()?.doubleValue(for: .meter()) ?? 0
        let metros = deSalud > 0 ? deSalud : metrosAntes
        guard n.esAlberca, let largo = n.largo else { return (n, metros) }
        let eventos = w?.workoutEvents?.filter { $0.type == .lap }.count ?? 0
        let largos = largosDeAlberca(eventos: eventos, metros: metros, largo: largo)
        n.largos = largos
        return (n, largos > 0 ? Double(largos) * largo : nil)
    }

    /// «Listo» en la pantalla del final: de vuelta al inicio (la sesión ya sale con ✓).
    func cierraFin() {
        fin = nil
        pantalla = .inicio
    }

    // MARK: Lo que pasa cada segundo

    /// Un toque cuando faltan 3, 2 y 1 segundos para `fin` (una vez por segundo). El cero lo vibra quien termina el descanso o el paso.
    private func tresDosUno(fin: Double, ahora: Double) {
        let falta = Int(((fin - ahora) / 1000).rounded(.up))
        guard (1...3).contains(falta) else { return }
        // `Int64`, no `Int` (10 dic 2026): `fin` son milisegundos (13 dígitos) y en los relojes de 32 bits (Series 4-8, SE, Ultra 1) `Int` llega a ~2,100 millones:
        // `Int(fin)` cerraba la app 3 s antes de acabar cada descanso. Int64 cabe en todos.
        let llave = "\(Int64(fin)).\(falta)"
        guard cuentaVibrada != llave else { return }
        cuentaVibrada = llave
        WKInterfaceDevice.current().play(.click)
    }

    private func cadaSegundo() {
        // Cuando el iPhone guía: sin noticias tanto tiempo, se cierra; y una vibración cuando se acaba el descanso o el tiempo del paso.
        if activo, Date().timeIntervalSince(ultimaNoticia) > Self.sinNoticiasMax { terminaGuiado(); return }
        if activo, let fin = finMs, Date().timeIntervalSince1970 * 1000 >= fin, hapticoDe != fin {
            hapticoDe = fin
            WKInterfaceDevice.current().play(.notification)
        }
        avanzaLoQueVencio()
        siguesSoloSiSeFueElTelefono()
        // Se acabó el tiempo, ya no hay más pasos en la fila (el iPhone manda 12) y su página duerme: el reloj sigue solo en vez de quedarse en cero.
        if activo, entreno == nil, colaGuiada.isEmpty, tipo == "descanso" || sigueSolo, let fin = finMs, ahoraMs() - fin > 4000 { seguirSinTelefono() }
        avisaQueSigueAqui()
        if activo, entreno == nil { pideLaSesionSiFalta() }
        // La cuenta regresiva en la muñeca (1 dic 2026, «pitidos al final del descanso»): un toque en 3, 2 y 1; el fuerte del cero es el de arriba.
        if activo, let fin = finMs { tresDosUno(fin: fin, ahora: Date().timeIntervalSince1970 * 1000) }
        // LA DISTANCIA EN VIVO AL IPHONE (4 dic 2026, pantalla del tramo): cada 2 s, los metros que lleva el entreno (los de Salud: GPS del reloj o
        // del iPhone cerca, o la cadencia en caminadora). El iPhone mide cada tramo restando; si el reloj no avanza, mide el teléfono.
        if activo || entreno?.delGuiado == true, Date().timeIntervalSince(ultimosMetrosMandados) >= 2, let m = medidor.metros(), m != ultimosMetros,
           WCSession.default.activationState == .activated, WCSession.default.isReachable {
            ultimosMetros = m
            ultimosMetrosMandados = Date()
            ultimaSenalEn = Date()
            WCSession.default.sendMessage(["metros": m], replyHandler: nil, errorHandler: nil)
        }
        guard let e = entreno else { return }
        let m = metrosDe(e)
        if m != metros { metros = m }
        let ahora = ahoraMs()
        // Un descanso que llega a cero termina solo, a su hora, y vibra.
        if e.pausadoEn == nil, let d = e.descanso(ahora: ahora), let fin = d.fin, ahora < fin { tresDosUno(fin: fin, ahora: ahora) }
        if e.pausadoEn == nil, let d = e.descanso(ahora: ahora), let fin = d.fin, ahora >= fin {
            cambia { $0.terminaDescanso(en: fin) }
            WKInterfaceDevice.current().play(.notification)
            if entreno?.completo == true { termina() }
            return
        }
        if veredicto.map({ ahora >= $0.hasta }) == true { veredicto = nil }
        // Lo que cuenta un tiempo (regla 19): el 3, 2, 1 vibra; un paso por tiempo acaba solo, a su hora; el reloj de un Set vibra en cada tramo.
        if e.pausadoEn == nil, let p = e.actual, p.conCuenta, let c = e.corrido(de: p, ahora: ahora) {
            if c < 0 {
                let falta = Int((-c / 1000).rounded(.up))
                if tresDosUnoVisto != falta { tresDosUnoVisto = falta; WKInterfaceDevice.current().play(.click) }
            } else if p.porTiempo, let seg = p.seg, c < Double(seg) * 1000 {
                tresDosUno(fin: ahora - c + Double(seg) * 1000, ahora: ahora)
            }
            if c >= 0, p.porTiempo, let seg = p.seg, c >= Double(seg) * 1000 {
                let hora = ahora - (c - Double(seg) * 1000)
                cambia { $0.terminaPorTiempo(en: hora) }
                WKInterfaceDevice.current().play(.notification)
                if entreno?.completo == true { termina() }
                return
            } else if c >= 0, p.conRelojDeSet, let f = p.f {
                let v = vistaDelSet(f, f.tramos, seg: c / 1000, marcas: e.marcasDeSet?[p.c] ?? [])
                // LLEGASTE A LA META (11 dic 2026): en un «Por tiempo» vibra fuerte una vez y el reloj sigue (la meta no corta).
                if f.id == "portiempo", let meta = f.tope, v.total >= meta, metaVibro != p.c {
                    metaVibro = p.c
                    WKInterfaceDevice.current().play(.notification)
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { WKInterfaceDevice.current().play(.notification) }
                }
                if v.terminado {
                    acabaElSet(p, en: ahora - max(0, c - Double(v.total) * 1000), porTiempo: true)
                    return
                }
                if let visto = tramoVisto[p.c], visto != v.i { WKInterfaceDevice.current().play(.notification) }
                tramoVisto[p.c] = v.i
                if f.id == "amrap", let r = v.restan, r <= 60, r > 55, ultimoMinutoVibro != p.c {
                    ultimoMinutoVibro = p.c
                    WKInterfaceDevice.current().play(.directionUp)
                }
            }
        }
        // El ritmo y la zona: si se sale de lo que pidió el coach, vibra 2 veces (no más de una vez cada 20 s); mientras va bien, nada.
        if e.pausadoEn == nil, let p = e.actual, !p.esDescanso {
            var estado: EstadoDeMeta?
            if p.rit != nil, p.porDistancia {
                if claveDelRitmo != p.c { claveDelRitmo = p.c; muestrasDelRitmo = []; ritmoAhora = nil }
                muestrasDelRitmo.append((t: ahora, m: metros ?? 0))
                muestrasDelRitmo.removeAll { ahora - $0.t > 20000 }
                if let a = muestrasDelRitmo.first, let b = muestrasDelRitmo.last, b.t - a.t >= 8000 {
                    // Parado (menos de 15 m en la ventana): no hay ritmo que enseñar, ni que juzgar.
                    ritmoAhora = b.m - a.m >= 15 ? (b.t - a.t) / 1000 / ((b.m - a.m) / 1000) : nil
                }
                estado = estadoDelRitmo(ritmoAhora, meta: p.rit)
            } else if p.zn != nil {
                estado = estadoDelPulso(pulso, rango: plan?.rangoDeZona(p.zn))
            }
            // Lo que cuenta un tiempo y no ha empezado (o va en el 3, 2, 1) no avisa. El pulso tarda en subir: la zona no avisa en el primer minuto.
            let corrido: Double? = p.conCuenta ? e.corrido(de: p, ahora: ahora) : ahora - e.desdeDelActual
            let sinEmpezar = (corrido ?? -1) < 0
            let pronto = p.zn != nil && p.rit == nil && (corrido ?? 0) < 60000
            if let nuevo = estado, !sinEmpezar, !pronto {
                let antes = estadoAvisado[p.c]
                if nuevo == .bien { estadoAvisado[p.c] = nuevo }
                if nuevo != .bien, antes != nuevo, ahora - ultimoAvisoDeMeta > 20000 {
                    estadoAvisado[p.c] = nuevo
                    ultimoAvisoDeMeta = ahora
                    let tipo: WKHapticType = nuevo == .subir ? .directionUp : .directionDown
                    WKInterfaceDevice.current().play(tipo)
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { WKInterfaceDevice.current().play(tipo) }
                }
            }
        }
        // Un paso por distancia mide desde que empezó; al llegar a la meta, vibra (el «Listo» lo da la persona).
        if let p = e.actual, p.porDistancia {
            if e.clavePasoConMetros != p.c {
                let ahoraMetros = metros ?? 0
                cambia { $0.clavePasoConMetros = p.c; $0.metrosAlEmpezarPaso = ahoraMetros; $0.pausasAlEmpezarPaso = $0.pausas }
            } else if let hechos = metrosDelPaso, let meta = p.m, hechos >= meta, vibroLaMeta != p.c {
                vibroLaMeta = p.c
                WKInterfaceDevice.current().play(.notification)
                // Automático: llegó a la meta, se marca solo.
                if finAutomatico { listo() }
            }
        }
    }

    private func llegaPulso(_ bpm: Int, _ cuando: Date) {
        pulso = bpm
        if activo {
            if let ini = medidor.inicio {
                let t = cuando.timeIntervalSince(ini)
                if t >= 0, (pulsoGuiado.last.map { t - $0[0] >= 4 } ?? true) { pulsoGuiado.append([t.rounded(), Double(bpm)]) }
            }
            mandaElPulso(bpm)
            return
        }
        guard let e = entreno else { return }
        // Sigue uno que empezó en el iPhone: allá se sigue viendo el pulso.
        if e.delGuiado == true { mandaElPulso(bpm) }
        // En memoria con cada latido; en disco con cada serie (y cada 12 latidos), para no escribir el disco cada 5 segundos.
        entreno?.agregaPulso(bpm, en: cuando)
        if (entreno?.pulso.count ?? 0) % 12 == 0 { guardaEntreno() }
    }

    private func mandaElPulso(_ bpm: Int) {
        guard WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        ultimaSenalEn = Date()
        WCSession.default.sendMessage(["pulso": bpm], replyHandler: nil, errorHandler: nil)
    }

    /// «Aquí sigo» (24 dic 2026): sin permiso del pulso y sin metros, el iPhone creía que el reloj se había apagado.
    private func avisaQueSigueAqui() {
        guard activo || entreno?.delGuiado == true, Date().timeIntervalSince(ultimaSenalEn) >= 5,
              WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        ultimaSenalEn = Date()
        WCSession.default.sendMessage(["senal": true], replyHandler: nil, errorHandler: nil)
    }

    private func llegaPunto(_ p: CLLocation) {
        guard entreno != nil else { return }
        entreno?.agregaPunto(lat: p.coordinate.latitude, lon: p.coordinate.longitude, alt: p.verticalAccuracy >= 0 ? p.altitude : nil, precision: p.horizontalAccuracy, en: p.timestamp)
        if (entreno?.ruta.count ?? 0) % 30 == 0 { guardaEntreno() }
    }

    private func guardaEntreno() {
        if let e = entreno { DiscoDelReloj.guarda(e, en: "entreno.json") }
    }

    // MARK: Lo que manda el iPhone

    private func llegaContexto(_ contexto: [String: Any]) {
        if let texto = contexto["plan"] as? String, let datos = texto.data(using: .utf8), let nuevo = try? JSONDecoder().decode(PlanDelReloj.self, from: datos) {
            DispatchQueue.main.async { self.ponPlan(nuevo) }
        }
        // Lo que toca en un entreno que guía el iPhone, si es de hace poco (un contexto viejo no vuelve a arrancar nada).
        if let guiado = contexto["guiado"] as? [String: Any], let en = guiado["en"] as? Double {
            DispatchQueue.main.async {
                let hace = ahoraMs() - en
                // Volvieron a estar cerca después de un rato (24 dic 2026): lo último que dijo el iPhone de ESTE entreno sí cuenta, aunque tenga más de 2 minutos. Antes, si
                // allá ya se había terminado, el reloj no se enteraba y seguía corriendo.
                let deEste = self.entreno.map { $0.delGuiado == true && en > $0.inicio && hace < 8 * 3600 * 1000 } ?? false
                if hace < 2 * 60 * 1000 || deEste { self.recibeGuiado(guiado) }
            }
        }
    }

    private func ponPlan(_ nuevo: PlanDelReloj) {
        if plan?.enviadoEn != nuevo.enviadoEn || planLlegoEn == nil {
            planLlegoEn = Date()
            DiscoDelReloj.guarda(ahoraMs(), en: "plan-llego.json")
        }
        plan = nuevo
        DiscoDelReloj.guarda(nuevo, en: "plan.json")
    }

    private func recibeGuiado(_ datos: [String: Any]) {
        DispatchQueue.main.async {
            // Cada estado se aplica una vez y en orden (llega por contexto y por mensaje). Sin `en` (un iPhone con la app vieja), como antes.
            if let en = datos["en"] as? Double {
                if en <= self.ultimoEnGuiado { return }
                self.ultimoEnGuiado = en
            }
            // «Seguirlo aquí»: la sesión que entrena solo se cierra y va a medias al iPhone.
            if (datos["orden"] as? String) == "pasa" {
                if self.entreno?.modo == "sesion" { self.pasaAlTelefono = true; self.termina() }
                return
            }
            /* Se salió de la guía en el iPhone sin terminar: el entreno sigue en el reloj (24 dic 2026). Va como un «fin» con `sigue`: un reloj con la app de antes lo cierra,
               como siempre; este lo toma en el mismo punto. Si su sesión no está aquí, también se cierra. */
            if (datos["orden"] as? String) == "fin", datos["sigue"] as? Bool == true {
                if self.entreno == nil, self.activo, !self.seguirSinTelefono() { self.terminaGuiado() }
                return
            }
            // El reloj siguió solo cuando el iPhone se fue y el iPhone terminó el entreno: el reloj cierra su medición, sin mandar la sesión otra vez.
            if let e = self.entreno, e.delGuiado == true, (datos["orden"] as? String) == "fin" {
                // El fin de OTRA sesión no cierra esta.
                if let id = datos["sesion"] as? String, !id.isEmpty, id != e.sesion?.id { return }
                self.cierraComoAcompana = true
                self.termina()
                return
            }
            // La guía del iPhone está cerrada y ahí se pausó o se siguió desde la cápsula: solo le importa a un reloj que lleva ese entreno.
            if (datos["orden"] as? String) == "acompana", self.entreno?.delGuiado != true { return }
            if self.entreno?.delGuiado == true { self.alcanzaAlIphone(datos); return }
            // Hay un entreno del reloj en curso: el reloj sigue mandando (el iPhone ya lo sabe y no deja empezar otro).
            if self.entreno != nil { return }
            self.ultimaNoticia = Date()
            let orden = datos["orden"] as? String ?? "estado"
            if orden == "fin" { self.terminaGuiado(); return }
            if let espera = self.enEspera, (datos["en"] as? Double ?? 0) > espera.t { self.enEspera = nil } // el iPhone está despierto y ya contestó
            let claveNueva = datos["clave"] as? String
            if let antes = self.claveGuiada, let nueva = claveNueva, antes != nueva, Date().timeIntervalSince(self.ultimoToqueEn) > 3 { self.cambioElIphoneEn = Date() }
            self.titulo = datos["titulo"] as? String ?? self.titulo
            self.detalle = datos["detalle"] as? String ?? ""
            self.tipo = datos["tipo"] as? String ?? "trabajo"
            self.finMs = datos["finMs"] as? Double
            self.inicioMs = datos["inicioMs"] as? Double
            self.fijoS = datos["fijoS"] as? Double
            self.boton = datos["boton"] as? String
            // Una alerta del iPhone (11 dic 2026: «Llegaste a la meta» de un «Por tiempo»): vibra fuerte una vez por paso.
            if let alerta = datos["alerta"] as? String {
                let llave = "\(datos["clave"] as? String ?? ""):\(alerta)"
                if self.alertaVista != llave {
                    self.alertaVista = llave
                    WKInterfaceDevice.current().play(.notification)
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { WKInterfaceDevice.current().play(.notification) }
                }
            }
            self.tramo = (datos["tramo"] as? String).flatMap { $0.data(using: .utf8) }.flatMap { try? JSONDecoder().decode(TramoDelIphone.self, from: $0) }
            self.claveGuiada = claveNueva
            if let id = datos["sesion"] as? String, !id.isEmpty { self.idSesionGuiada = id }
            self.pausaGuiada = (datos["enPausa"] as? Bool ?? (self.tipo == "pausa"), datos["pausaMs"] as? Double, datos["restaS"] as? Double)
            self.corridoGuiado = (datos["pasoDesdeMs"] as? Double, datos["pasoLlevaMs"] as? Double)
            self.pideLaSesionSiFalta()
            self.colaGuiada = (datos["cola"] as? String).flatMap { $0.data(using: .utf8) }.flatMap { try? JSONDecoder().decode([PasoGuiado].self, from: $0) } ?? []
            self.sigueSolo = datos["sigueSolo"] as? Bool ?? false
            self.listoLocal = datos["local"] as? Bool ?? false
            if let inicio = datos["inicioEntrenoMs"] as? Double { self.inicioEntrenoMs = inicio }
            if !self.activo {
                self.empiezaGuiado(configuracionDeApple(deporte: datos["deporte"] as? String ?? "otro", gps: ["correr", "caminar", "bici"].contains(datos["deporte"] as? String ?? "")),
                                   deporte: datos["deporte"] as? String ?? "otro")
            }
            // Un descanso (o un paso que pasa solo) que ya venció: el siguiente en el acto, a la hora en que venció.
            self.avanzaLoQueVencio()
        }
    }

    /// El iPhone abrió la app del reloj para empezar un entreno (`HKHealthStore.startWatchApp`): se arranca con la configuración que mandó.
    func arrancaDesdeElTelefono(_ config: HKWorkoutConfiguration) {
        DispatchQueue.main.async {
            guard self.entreno == nil else { return }
            self.ultimaNoticia = Date()
            self.empiezaGuiado(config, deporte: self.deporteDe(config.activityType))
        }
    }

    private func deporteDe(_ tipo: HKWorkoutActivityType) -> String {
        switch tipo {
        case .running: return "correr"
        case .walking: return "caminar"
        case .cycling: return "bici"
        case .swimming: return "natacion"
        case .rowing: return "remo"
        case .traditionalStrengthTraining: return "fuerza"
        case .highIntensityIntervalTraining: return "hiit"
        case .yoga: return "yoga"
        case .functionalStrengthTraining: return "funcional"
        default: return "otro"
        }
    }

    private func empiezaGuiado(_ config: HKWorkoutConfiguration, deporte: String) {
        activo = true
        deporteGuiado = deporte
        pulsoGuiado = []
        if !medidor.midiendo { medidor.empieza(config, ubicacion: .no) { _ in } }
    }

    /// El iPhone terminó (o dejó de avisar): el reloj deja de medir, guarda el entreno en Salud y le manda su pulso al iPhone (le llega a su entreno).
    private func terminaGuiado() {
        let fcMedia = medidor.pulsoMedio()
        let fcMax = medidor.pulsoMaximo()
        let kcal = medidor.calorias()
        let metrosTotales = medidor.metros()
        let pulsoDelEntreno = pulsoGuiado
        let deporte = deporteGuiado
        soltarElGuiado()
        pulso = 0
        guard medidor.midiendo else { return }
        medidor.termina(guardar: true, metadatos: [Self.marcaDeSalud: "acompana"]) { [weak self] w in
            guard let self = self, let w = w else { return }
            let r = ResultadoDelReloj(
                id: w.uuid.uuidString, hk: w.uuid.uuidString, usuario: self.plan?.usuario, modo: "acompana", deporte: deporte,
                inicio: w.startDate.timeIntervalSince1970 * 1000, fin: w.endDate.timeIntervalSince1970 * 1000, duracion: w.duration,
                kcal: kcal, fcMedia: fcMedia, fcMax: fcMax, distancia: metrosTotales, pulso: adelgaza(pulsoDelEntreno, a: 720), ruta: nil,
                rutaSilenciosa: nil, bateria: nil, sesion: nil, actividad: nil
            )
            self.manda(r)
        }
    }

    /// Le avisa al iPhone qué se tocó en el reloj («listo», «siguiente») cuando el iPhone guía.
    /// En un paso simple (8 dic 2026) el toque lleva su clave y su hora, y el reloj avanza aquí mismo: así no depende de que la página del iPhone esté despierta.
    /// Si el iPhone no está al alcance, va por `transferUserInfo` (WatchConnectivity lo entrega después) en vez de perderse.
    /// Lo que decide el iPhone (24 dic 2026: «Pausa», «Seguir», «Terminar» y los pasos que no son simples) va como toque «vivo»: si no contesta en 2.5 s, lo hace el reloj.
    func enviaAccion(_ accion: String) {
        let ahora = ahoraMs()
        let deMarcar = accion == "listo" || accion == "siguiente"
        if deMarcar, cambioElIphoneEn.map({ Date().timeIntervalSince($0) < 1 }) ?? false { return }
        if enEspera != nil { return } // ya se tocó: se espera al iPhone, o lo hace el reloj
        ultimoToqueEn = Date()
        WKInterfaceDevice.current().play(.click)
        let boton = self.boton
        let id = UUID().uuidString
        if deMarcar, listoLocal, let clave = claveGuiada {
            mandaToque(["accion": accion, "clave": clave, "t": ahora, "id": id])
            if !colaGuiada.isEmpty { pasaAlSiguiente(desde: ahora); return }
            // Era el último que mandó el iPhone: él dice qué sigue. Si no contesta, sigue el reloj.
            espera(ToqueEnEspera(id: id, accion: accion, boton: boton, t: ahora))
            return
        }
        let toque = ToqueEnEspera(id: id, accion: accion, boton: boton, t: ahora)
        guard WCSession.default.activationState == .activated, WCSession.default.isReachable else { loHaceElReloj(toque); return }
        espera(toque)
        var mensaje: [String: Any] = ["accion": accion, "vivo": true, "id": id, "t": ahora]
        if let clave = claveGuiada { mensaje["clave"] = clave }
        if let sesion = idSesionGuiada { mensaje["sesion"] = sesion }
        WCSession.default.sendMessage(mensaje, replyHandler: nil, errorHandler: { [weak self] _ in
            DispatchQueue.main.async { if self?.enEspera?.id == id { self?.loHaceElReloj(toque) } }
        })
    }

    private func espera(_ toque: ToqueEnEspera) {
        enEspera = toque
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.esperaDelIphone) { [weak self] in
            if self?.enEspera?.id == toque.id { self?.loHaceElReloj(toque) }
        }
    }

    /// El iPhone no contestó: el reloj toma el entreno en el mismo punto y hace lo que se tocó. Los toques salen con su clave y su hora: si el iPhone también lo hizo, allá
    /// cuenta una vez.
    private func loHaceElReloj(_ toque: ToqueEnEspera) {
        enEspera = nil
        guard entreno == nil else { return }
        let clave = claveGuiada
        guard seguirSinTelefono(vibra: false) else {
            // La sesión no está en el reloj: el toque queda en la fila para el iPhone y aquí se pasa a lo que sigue, si se sabe.
            if toque.accion == "terminar" { terminaGuiado(); return }
            if let clave = clave, toque.accion == "pausa" || toque.accion == "seguir" { pausaSinSesion(toque, clave); return }
            guard let clave = clave, toque.accion == "listo" || toque.accion == "siguiente", toque.boton != "Pausa", toque.boton != "Seguir", toque.boton != "Empezar" else { return }
            if !listoLocal { mandaToque(["accion": toque.accion, "clave": clave, "t": toque.t, "id": toque.id]) }
            if !colaGuiada.isEmpty { pasaAlSiguiente(desde: toque.t) }
            return
        }
        guard let e = entreno else { return }
        switch loQueHace(toque.accion, boton: toque.boton, en: e, ahora: ahoraMs()) {
        case .nada: break
        case .marca: if e.actual?.conRelojDeSet == true { termine() } else { listo() }
        case .empieza: empieza()
        case .salta:
            cambia { $0.saltaElPaso(en: ahoraMs()) }
            if entreno?.completo == true { termina() }
        case .pausa, .sigue: pausaOSigue()
        case .termina: termina() // ya lo confirmó en su pantalla
        }
    }

    /// «Pausa» y «Seguir» sin el iPhone y sin la sesión en el reloj: al menos el tiempo se detiene y sigue aquí, y el toque le llega después al iPhone.
    private func pausaSinSesion(_ toque: ToqueEnEspera, _ clave: String) {
        if toque.accion == "pausa" {
            guard !pausaGuiada.enPausa else { return }
            let restan = finMs.map { max(0, ($0 - toque.t) / 1000) }
            fijoS = restan ?? inicioMs.map { max(0, (toque.t - $0) / 1000) } ?? 0
            pausaGuiada = (true, toque.t, restan)
            tipo = "pausa"
        } else {
            guard pausaGuiada.enPausa else { return }
            sigueLoGuiado(clave, en: toque.t)
        }
        mandaToque(["accion": toque.accion, "clave": clave, "t": toque.t, "id": toque.id])
    }

    /// Lo que se veía en pausa vuelve a correr desde `t`: un descanso o un paso por tiempo, con lo que le faltaba; lo demás, con el tiempo del entreno.
    private func sigueLoGuiado(_ clave: String, en t: Double) {
        if let desde = pausaGuiada.en, let inicio = inicioEntrenoMs { inicioEntrenoMs = inicio + max(0, t - desde) }
        let esDescanso = clave.hasPrefix("d.")
        if let r = pausaGuiada.restan { finMs = t + r * 1000 } else { inicioMs = inicioEntrenoMs }
        tipo = esDescanso ? "descanso" : "trabajo"
        if esDescanso { titulo = "Descanso" }
        if detalle.hasPrefix("En pausa · ") { detalle = String(detalle.dropFirst("En pausa · ".count)) } else if detalle == "En pausa" { detalle = "" }
        fijoS = nil
        pausaGuiada = (false, t, nil)
    }

    /// Un toque al iPhone (`accionGuiada`): por mensaje si está al alcance; si no, o si el mensaje falla, por la fila de WatchConnectivity (llega después, no se pierde).
    private func mandaToque(_ sinSesion: [String: Any]) {
        var toque = sinSesion
        if let id = entreno?.sesion?.id ?? idSesionGuiada { toque["sesion"] = id }
        let s = WCSession.default
        guard s.activationState == .activated else { return }
        if s.isReachable {
            s.sendMessage(toque, replyHandler: nil, errorHandler: { _ in _ = s.transferUserInfo(["accionGuiada": toque]) })
        } else {
            _ = s.transferUserInfo(["accionGuiada": toque])
        }
    }

    /// El estado de «el iPhone guía» en blanco (sin tocar la medición de Salud).
    private func soltarElGuiado() {
        activo = false
        finMs = nil
        inicioMs = nil
        fijoS = nil
        boton = nil
        tramo = nil
        claveGuiada = nil
        colaGuiada = []
        sigueSolo = false
        listoLocal = false
        inicioEntrenoMs = nil
        idSesionGuiada = nil
        enEspera = nil
        cambioElIphoneEn = nil
        pausaGuiada = (false, nil, nil)
        corridoGuiado = (nil, nil)
        sinIphone.olvida()
        titulo = "Training Lab"
        detalle = ""
        pulsoGuiado = []
    }

    // MARK: El iPhone se va: el reloj sigue solo (11 dic 2026)

    /* Si el iPhone se apaga o se aleja con el reloj acompañando, el entreno sigue en el reloj, en la misma sesión y en el mismo paso, sin botón y sin preguntar.
       Lo hecho se queda hecho: la medición de Salud es la MISMA (el pulso y el tiempo no se reinician). Cada serie que se marca aquí viaja al iPhone en el acto;
       al volver, se pone al día sin repetir nada. Si la sesión no está en el reloj, se le pide al iPhone al empezar (`pideLaSesionSiFalta`). Desde el 24 dic 2026 también
       en PAUSA: el reloj sigue en pausa, con lo que faltaba, y su «Seguir» funciona. */
    private func siguesSoloSiSeFueElTelefono() {
        if sinIphone.revisa(sinIphone: activo && entreno == nil && !telefonoCerca, ahora: Date()) { seguirSinTelefono() }
    }

    /// La sesión que guía el iPhone, si está en el reloj y trae el paso que toca: la que mandó él, la de hoy o la de otro día del plan.
    private func sesionGuiada(_ id: String, con clave: String) -> SesionDelReloj? {
        let candidatas = [sesionMandada, sesion(id)].compactMap { $0 } + (plan?.dias ?? []).flatMap { $0.sesiones }
        return candidatas.first { $0.id == id && $0.pasos.contains { $0.c == clave } }
    }

    /// El entreno que empezó en el iPhone no está en el reloj (se cambió de día, no cupo, el plan no ha llegado): se le pide, como mucho cada 15 s.
    private func pideLaSesionSiFalta() {
        guard let id = idSesionGuiada, let clave = claveGuiada, sesionGuiada(id, con: clave) == nil, Date().timeIntervalSince(pedidaEn) > 15,
              WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        pedidaEn = Date()
        WCSession.default.sendMessage(["faltaSesion": id], replyHandler: nil, errorHandler: nil)
    }

    private func llegaSesion(_ texto: String) {
        guard let datos = texto.data(using: .utf8), let s = try? JSONDecoder().decode(SesionDelReloj.self, from: datos) else { return }
        DispatchQueue.main.async {
            self.sesionMandada = s
            DiscoDelReloj.guarda(s, en: "sesion-guiada.json")
        }
    }

    /// Lo que se sabe del paso que toca, para seguirlo en el mismo punto.
    private func loDelIphone(_ clave: String, ahora: Double) -> LoDelIphone {
        let pausado: Double? = pausaGuiada.enPausa ? (pausaGuiada.en ?? ahora) : nil
        let corte = pausado ?? ahora
        var corrido: Double? = corridoGuiado.lleva ?? corridoGuiado.desde.map { max(0, corte - $0) }
        if corrido == nil, let t = tramo, t.fase == "corriendo" { corrido = t.segFijo.map { $0 * 1000 } ?? t.desdeMs.map { max(0, corte - $0) } }
        return LoDelIphone(clave: clave, finMs: finMs, pausadoMs: pausado, restanS: pausaGuiada.restan, corridoMs: corrido)
    }

    @discardableResult
    private func seguirSinTelefono(vibra: Bool = true) -> Bool {
        guard activo, entreno == nil, let idSesion = idSesionGuiada, let clave = claveGuiada, let s = sesionGuiada(idSesion, con: clave) else { return false }
        let ahora = ahoraMs()
        let inicioDeSalud = medidor.inicio.map { $0.timeIntervalSince1970 * 1000 }
        let inicio = inicioEntrenoMs ?? inicioDeSalud ?? ahora
        let deporte = s.deporte ?? deporteGuiado
        let gps = ["correr", "caminar", "bici", "senderismo"].contains(deporte) || s.pasos.contains { ($0.m ?? 0) >= 200 }
        let modo = ubicacionPara(gps: gps)
        let base = EntrenoGuardado(id: UUID().uuidString, modo: "sesion", usuario: plan?.usuario, inicio: inicio, enLibras: plan?.enLibras ?? false, sesion: s,
                                   otraVez: false, actividad: nil, deporte: deporte, ubicacion: modo.rawValue, bateriaInicio: bateria(), natacion: nil, delGuiado: true)
        // En el mismo paso y en el mismo punto: su descanso, su tiempo y su pausa (`entrenoDelIphone`, con pruebas).
        guard var e = entrenoDelIphone(base, loDelIphone(clave, ahora: ahora), ahora: ahora) else { return false }
        // Un tramo a medias: los metros que ya llevaba cuentan.
        let medidos = medidor.metros() ?? 0
        if let t = tramo, t.fase == "corriendo", e.actual?.porDistancia == true {
            e.clavePasoConMetros = clave
            e.metrosAlEmpezarPaso = medidos - max(0, t.metaM - t.faltan)
            e.pausasAlEmpezarPaso = 0
        }
        // El pulso que ya se midió (segundos desde que empezó Salud) pasa a contar desde el inicio del entreno.
        if let ini = inicioDeSalud {
            let delta = (ini - inicio) / 1000
            e.pulso = pulsoGuiado.compactMap { (m: [Double]) -> [Double]? in
                guard m.count == 2, m[0] + delta >= 0 else { return nil }
                return [m[0] + delta, m[1]]
            }
        }
        soltarElGuiado()
        entreno = e
        fin = nil
        ajuste = nil
        ajustando = false
        confirmando = false
        pagina = 1
        metros = medidos > 0 ? medidos : nil
        marcasMandadas = []
        // La medición de Salud sigue siendo la misma: solo se le suma la ubicación si la sesión la necesita.
        medidor.sigueUbicacion(modo)
        if e.pausadoEn != nil { medidor.pausa() }
        guardaEntreno()
        publicaEstado()
        // Lo que venció mientras se esperaba al iPhone, cada cosa a su hora.
        cambia { $0.pasaLoQueVencio(ahora: ahora) }
        if vibra { WKInterfaceDevice.current().play(.click) }
        return true
    }

    /// El iPhone volvió y ahí se marcó una serie: el reloj avanza con ella, a la hora en que se marcó allá, y vibra una vez. Si avanza, a qué paso y desde qué hora lo
    /// decide `avanceConElIphone`; lo demás que diga el iPhone no mueve al reloj.
    /// Desde el 24 dic 2026 también la pausa («Pausa» y «Seguir» en cualquiera de los dos) y lo que se le suma al descanso.
    private func alcanzaAlIphone(_ datos: [String: Any]) {
        let ahora = ahoraMs()
        guard let e = entreno, let id = datos["sesion"] as? String, id == e.sesion?.id else { return }
        let enPausa = datos["enPausa"] as? Bool
        let pausaMs = datos["pausaMs"] as? Double
        // «Seguir» va antes de avanzar y «Pausa» después: así el paso nuevo queda con el tiempo que le toca.
        if enPausa == false { igualaLaPausa(false, pausaMs, ahora) }
        avanzaConElIphone(datos, ahora)
        guard entreno != nil else { return }
        if enPausa == true { igualaLaPausa(true, pausaMs, ahora) }
        cambia { $0.alargaConElIphone(clave: datos["clave"] as? String, fin: datos["finMs"] as? Double, ahora: ahora) }
    }

    /// «✓», «+15», «›» o, en pausa, «▶» en la pantalla bloqueada del iPhone (24 dic 2026): su página duerme y no le avisa al reloj; lo manda la parte nativa con la clave y la hora.
    private func tocaronEnLaPantallaBloqueada(_ datos: [String: Any]) {
        guard let accion = datos["accion"] as? String, let clave = datos["clave"] as? String, let t = datos["t"] as? Double else { return }
        let ahora = ahoraMs()
        // Al marcar una serie allá, una sola vibración aquí: la misma que al marcarla en el reloj (25 dic 2026).
        let marco = accion == "serieHecha"
        if let e = entreno {
            guard e.delGuiado == true else { return }
            if accion == "seguir" {
                igualaLaPausa(false, t, ahora)
            } else if accion == "mas15" {
                if e.actual?.c == clave, e.actual?.esDescanso == true { cambia { $0.masTiempo(15) } }
            } else {
                avanzaConElIphone(["sesion": e.sesion?.id ?? "", "marcada": clave, "marcadaMs": t], ahora, vibra: marco ? .click : .notification)
            }
            return
        }
        guard activo, claveGuiada == clave else { return }
        ultimaNoticia = Date()
        if accion == "seguir" {
            if pausaGuiada.enPausa { sigueLoGuiado(clave, en: min(t, ahora)); WKInterfaceDevice.current().play(.click) }
            return
        }
        if accion == "mas15" { if let fin = finMs { finMs = max(fin, t) + 15000 }; return }
        if marco { WKInterfaceDevice.current().play(.click) }
        if !colaGuiada.isEmpty {
            pasaAlSiguiente(desde: min(t, ahora))
            avanzaLoQueVencio()
        } else if seguirSinTelefono(vibra: false), let e = entreno {
            avanzaConElIphone(["sesion": e.sesion?.id ?? "", "marcada": clave, "marcadaMs": max(t, e.desdeDelActual)], ahora, vibra: marco ? nil : .notification)
        }
    }

    private func igualaLaPausa(_ enPausa: Bool, _ hora: Double?, _ ahora: Double) {
        var cambio = false
        cambia { cambio = $0.pausaConElIphone(enPausa: enPausa, en: hora, ahora: ahora) }
        guard cambio else { return }
        muestrasDelRitmo = []
        if enPausa { medidor.pausa() } else { medidor.reanuda() }
        WKInterfaceDevice.current().play(.click)
    }

    private func avanzaConElIphone(_ datos: [String: Any], _ ahora: Double, vibra: WKHapticType? = .notification) {
        guard let e = entreno,
              let a = avanceConElIphone(e, sesion: datos["sesion"] as? String, marcada: datos["marcada"] as? String, marcadaMs: datos["marcadaMs"] as? Double, ahora: ahora) else { return }
        // Lo que estuviera a medias en la pantalla era del paso que ya se hizo.
        ajuste = nil
        ajustando = false
        preguntaDelSet = nil
        veredicto = nil
        avanzoElIphoneEn = Date()
        cambia { $0.avanza(con: a, ahora: ahora) }
        if let vibra = vibra { WKInterfaceDevice.current().play(vibra) }
        // Era la última: el iPhone ya la tiene completa. El reloj cierra su medición sin mandar la sesión otra vez.
        if entreno?.completo == true { cierraComoAcompana = true; termina() }
    }

    /// ¿Acaba de avanzar con el iPhone? Si la persona marca la misma serie en los dos casi a la vez, su «Listo» del reloj caería en el paso que sigue (cortaría el descanso).
    private var recienAvanzo: Bool { avanzoElIphoneEn.map { Date().timeIntervalSince($0) < 1.5 } ?? false }

    /// Cada serie (o descanso) que se marca en el reloj mientras sigue solo viaja al iPhone con su id, su clave, su hora y lo que se cambió en ella: reps, kilos o segundos
    /// (`aplicaLoDelReloj` la aplica una vez, a su hora). Así no se pierde nada aunque la sesión se termine en el iPhone.
    /// Lo que ya se mandó no se repite. Al terminar, el resultado completo manda: si hay diferencia con estas marcas sueltas, gana el resultado.
    private func mandaMarcasNuevas() {
        guard let e = entreno, e.delGuiado == true else { return }
        marcasMandadas = marcasMandadas.filter { e.hechos[$0] != nil || e.saltados[$0] != nil } // un «Deshacer» deja volver a mandar
        for p in e.pasos where !marcasMandadas.contains(p.c) {
            let marca: MarcaDelReloj
            let accion: String
            if let m = e.hechos[p.c] { marca = m; accion = "listo" } else if let m = e.saltados[p.c] { marca = m; accion = "siguiente" } else { continue }
            if marca.iphone == true { continue }
            marcasMandadas.insert(p.c)
            var toque = toqueDeLaMarca(marca, accion: accion, clave: p.c, id: "\(e.id):\(p.c):\(Int64(marca.t))")
            // Un Set con reloj lleva su resultado (24 dic 2026): si la sesión se termina en el iPhone, no se pierde.
            if p.conRelojDeSet, accion == "listo", let r = e.formatos?[p.claveFormato], let datos = try? JSONEncoder().encode(r), let texto = String(data: datos, encoding: .utf8) {
                toque["formato"] = p.claveFormato
                toque["resultado"] = texto
            }
            mandaToque(toque)
        }
    }

    /// Se acabó el tiempo de un descanso o de un paso que pasa solo: el siguiente, sin esperar al iPhone (y los que también vencieron, cada uno a su hora).
    /// Corre cada segundo y también en cuanto llega un estado del iPhone (uno que ya venció no espera al siguiente segundo).
    private func avanzaLoQueVencio() {
        var vueltas = 0
        while activo, vueltas < 20, let fin = finMs, Date().timeIntervalSince1970 * 1000 >= fin, tipo == "descanso" || sigueSolo, !colaGuiada.isEmpty {
            pasaAlSiguiente(desde: fin)
            vueltas += 1
        }
    }

    /// Enseña el siguiente paso de la cola, empezando a la hora `hora` (ms): un descanso o un paso que pasa solo cuenta su tiempo desde ahí.
    private func pasaAlSiguiente(desde hora: Double) {
        guard !colaGuiada.isEmpty else { return }
        let p = colaGuiada.removeFirst()
        ultimaNoticia = Date() // el entreno sigue vivo aunque el iPhone duerma
        claveGuiada = p.clave
        pausaGuiada = (false, nil, nil)
        corridoGuiado = (nil, nil)
        titulo = p.titulo
        detalle = p.detalle
        tipo = p.tipo == "descanso" ? "descanso" : "trabajo"
        boton = nil
        tramo = nil
        fijoS = nil
        listoLocal = p.local
        sigueSolo = p.tipo != "descanso" && p.auto
        if p.auto, let seg = p.seg {
            finMs = hora + seg * 1000
            inicioMs = nil
        } else {
            finMs = nil
            inicioMs = inicioEntrenoMs ?? inicioMs
        }
    }

    // MARK: Al iPhone

    /// Manda un entreno terminado. Primero al disco (si la app se cierra, se manda al abrirla); luego con `transferUserInfo`.
    private func manda(_ r: ResultadoDelReloj) {
        guard let datos = try? JSONEncoder().encode(r), let texto = String(data: datos, encoding: .utf8) else { return }
        DiscoDelReloj.guardaPorMandar(texto, id: r.id)
        transfiere(id: r.id, texto: texto)
    }

    private func transfiere(id: String, texto: String) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
        WCSession.default.transferUserInfo(["id": id, "resultado": texto])
    }

    /// Lo que quedó en el disco sin llegar (la app se cerró, o falló): se manda otra vez, salvo lo que WatchConnectivity ya lleva en camino.
    private func reenviaLoPendiente() {
        let enCamino = Set(WCSession.default.outstandingUserInfoTransfers.compactMap { $0.userInfo["id"] as? String })
        for (id, texto) in DiscoDelReloj.todosPorMandar() where !enCamino.contains(id) {
            transfiere(id: id, texto: texto)
        }
    }

    /// «Tengo un entreno en curso» (o ya no): el iPhone lo dice y no deja empezar otro. Va en el contexto del reloj (lo último que se sabe).
    private func publicaEstado() {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
        var estado: [String: Any] = ["en": ahoraMs()]
        if let e = entreno {
            estado["enCurso"] = ["id": e.id, "titulo": e.sesion?.nombre ?? e.actividad?.nombre ?? "Entreno", "modo": e.modo, "sesion": e.sesion?.id ?? "", "desde": e.inicio,
                                 // Sigue uno que empezó en el iPhone (24 dic 2026): el iPhone no lo bloquea, los dos van coordinados.
                                 "acompana": e.delGuiado == true]
        }
        guard let datos = try? JSONSerialization.data(withJSONObject: estado), let texto = String(data: datos, encoding: .utf8) else { return }
        try? WCSession.default.updateApplicationContext(["estado": texto])
    }

    // MARK: WCSessionDelegate

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        llegaContexto(session.receivedApplicationContext)
        DispatchQueue.main.async {
            self.telefonoCerca = session.isReachable
            self.reenviaLoPendiente()
            self.publicaEstado()
        }
    }

    func sessionReachabilityDidChange(_ session: WCSession) {
        DispatchQueue.main.async { self.telefonoCerca = session.isReachable }
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        llegaContexto(applicationContext)
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        if let id = message["subido"] as? String {
            DispatchQueue.main.async { self.subidos.insert(id) }
            return
        }
        // «Lo recibí»: el iPhone hizo lo que se tocó aquí.
        if let id = message["recibida"] as? String {
            DispatchQueue.main.async { if self.enEspera?.id == id { self.enEspera = nil } }
            return
        }
        if let texto = message["sesionGuiada"] as? String { llegaSesion(texto); return }
        // Un toque en la pantalla bloqueada del iPhone, con su página dormida.
        if let toque = message["toque"] as? [String: Any] {
            DispatchQueue.main.async { self.tocaronEnLaPantallaBloqueada(toque) }
            return
        }
        if message["orden"] != nil || message["titulo"] != nil { recibeGuiado(message) }
    }

    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any]) {
        if let texto = userInfo["sesionGuiada"] as? String { llegaSesion(texto) }
    }

    func session(_ session: WCSession, didFinish userInfoTransfer: WCSessionUserInfoTransfer, error: Error?) {
        guard let id = userInfoTransfer.userInfo["id"] as? String else { return }
        if let error = error {
            print("Reloj: no llegó al iPhone (se intenta al volver a abrir): \(error.localizedDescription)")
            return
        }
        DiscoDelReloj.borraPorMandar(id)
        DispatchQueue.main.async { self.entregados.insert(id) }
    }
}
