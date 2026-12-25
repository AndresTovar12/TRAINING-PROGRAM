import Foundation
import ActivityKit
import AppIntents
import UIKit
import UserNotifications

/// Lo que se ve en la pantalla bloqueada y en la isla dinámica mientras se entrena (Live Activity).
/// Este archivo lo comparten la app y la extensión de pantalla bloqueada (`EntrenoWidget`): si cambia, cambia para las dos.
@available(iOS 16.2, *)
public struct EntrenoAtributos: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// Qué se está haciendo: «Sentadilla», «Descanso», «Correr».
        public var titulo: String
        /// La línea de abajo: «Serie 2 de 4 · 80 kg», «Sigue: Peso muerto».
        public var detalle: String
        /// "trabajo" | "descanso" | "cardio" | "pausa": define el color y el ícono.
        public var tipo: String
        /// Cuenta regresiva: la hora (milisegundos desde 1970) en que termina el descanso o el tiempo del paso. Nil si no hay.
        public var finMs: Double?
        /// Cronómetro que sube: la hora en que empezó (se pone el reloj corriendo). Nil si no hay.
        public var inicioMs: Double?
        /// Cardio (la tarjeta de la carrera): «5.32» y «5:41», con sus etiquetas aparte; pulso en latidos por minuto.
        public var distancia: String?
        public var ritmo: String?
        public var pulso: Int?
        /// La carrera (pantalla de carrera, 2 nov 2026): el ícono de la actividad (un símbolo de SF Symbols, «figure.run»), la etiqueta del ritmo
        /// («Ritmo (/km)», en pausa «Ritmo promedio (/km)») y, en pausa, el tiempo que lleva (fijo: el reloj no corre).
        public var simbolo: String?
        public var etiquetaRitmo: String?
        public var transcurridoS: Double?

        /* LA TARJETA DE ENTRENO (1 dic 2026, «TARJETA EN VIVO»): con `estado`, la pantalla bloqueada dibuja la tarjeta nueva de los entrenos del plan
           (azul serie, verde descanso, naranja vencido, gris terminado). Sin `estado`, todo sigue como antes (la carrera y el cronómetro no cambian).
           Los arma la página (`src/lib/tarjetaEnVivo.js`); los nombres son los mismos de allá. */
        /// "serie" | "descanso" | "terminado" | "pausa".
        public var estado: String? = nil
        /// El paso (su clave en el plan): con ella los botones saben a qué paso se tocó.
        public var clave: String? = nil
        /// Lo más grande: «Sentadilla» (en un descanso, «Descanso»; terminado, el nombre del entreno).
        public var ejercicio: String? = nil
        /// Qué hacer en piezas: «8» grande y «reps» chico.
        public var queHacer: [Pieza]? = nil
        public var chips: [String]? = nil
        public var nota: String? = nil
        /// «Sigue: Sentadilla · 8 × 80 kg», «Luego: Dominadas · 8 reps», «Toca para ver tu resumen».
        public var siguiente: String? = nil
        /// Abajo: «Serie 2 de 4».
        public var pie: String? = nil
        public var barritas: Barritas? = nil
        /// Arriba, chiquita y en mayúsculas: «Descanso», «Última serie del entreno».
        public var etiqueta: String? = nil
        public var porTiempo: Bool? = nil
        public var superserie: Bool? = nil
        /// Lo que dice el naranja cuando se acaba el tiempo: «Sentadilla · serie 3 de 4 · 8 × 80 kg».
        public var vencido: String? = nil
        /// Desde cuándo corre la cuenta (para llenar la rayita con el tiempo).
        public var desdeMs: Double? = nil
        /// Un Set con reloj: no se lleva desde aquí; el botón abre la app.
        public var abrir: Bool? = nil
        /// Solo en la cola: los segundos del descanso (la hora de fin se pone al tocar «✓»), el aviso de 3 segundos y las series del final.
        public var seg: Double? = nil
        public var aviso: Aviso? = nil
        public var series: Int? = nil

        /* EL REDISEÑO DE LA TARJETA (25 dic 2026). Campos aparte: los de arriba los siguen usando la isla y el reloj, y no cambian. */
        /// Series, vueltas o tramos del ejercicio (nunca los ejercicios del día).
        public var circulos: Circulos? = nil
        /// En un descanso: el nombre del ejercicio que sigue, solo.
        public var sigue: String? = nil
        /// Lo que se enseña al vencer el tiempo (el naranja lo pinta el iPhone con la app dormida).
        public var alVencer: AlVencer? = nil
        /// Qué viene al marcar esta serie: "descanso" | "serie" | "final". Decide el movimiento.
        public var despues: String? = nil
        /// El final: los ejercicios que hizo, y lo que dice («9 ejercicios · 52 min»).
        public var ejercicios: Int? = nil
        public var resumen: String? = nil
        /// En pausa: qué era ("serie" | "descanso") y el tiempo detenido donde se quedó, en segundos (`quietoDeS`: de cuántos).
        public var queEra: String? = nil
        public var quietoS: Double? = nil
        public var quietoDeS: Double? = nil
        /// Sube cuando hay que volver a mandar la misma tarjeta (para apagar un botón que se tocó de más). No se dibuja.
        public var vez: Int? = nil

        public struct Circulos: Codable, Hashable {
            public var total: Int
            /// La que toca, desde 1.
            public var ahora: Int
            /// Se llena con el tiempo.
            public var llena: Bool
            /// «Vuelta», «Tramo», «Sprint»; sin esto, «Serie».
            public var que: String?
        }
        public struct AlVencer: Codable, Hashable {
            public var nombre: String
            public var queHacer: [Pieza]
            public var circulos: Circulos?
        }

        public struct Pieza: Codable, Hashable {
            public var t: String
            /// Es unidad («reps», «kg»): va chica.
            public var u: Bool?
        }
        public struct Barritas: Codable, Hashable {
            public var total: Int
            /// Cuántas van en blanco.
            public var hechas: Int
            /// La rayita que sigue (`hechas`) se llena con el tiempo.
            public var llena: Bool
        }
        public struct Aviso: Codable, Hashable {
            public var titulo: String
            public var cuerpo: String
        }

        public init(titulo: String, detalle: String, tipo: String, finMs: Double? = nil, inicioMs: Double? = nil, distancia: String? = nil, ritmo: String? = nil, pulso: Int? = nil,
                    simbolo: String? = nil, etiquetaRitmo: String? = nil, transcurridoS: Double? = nil) {
            self.titulo = titulo
            self.detalle = detalle
            self.tipo = tipo
            self.finMs = finMs
            self.inicioMs = inicioMs
            self.distancia = distancia
            self.ritmo = ritmo
            self.pulso = pulso
            self.simbolo = simbolo
            self.etiquetaRitmo = etiquetaRitmo
            self.transcurridoS = transcurridoS
        }
    }

    /// El nombre del entreno: «Fuerza · tren inferior».
    public var nombre: String

    public init(nombre: String) {
        self.nombre = nombre
    }
}

/// El aviso que manda el botón redondo de la tarjeta de la carrera a la app (`EntrenoLivePlugin` lo pasa a la página como «accion»).
public let avisoDeLaTarjeta = Notification.Name("tl.entreno.tarjeta")

/// Lo que se tocó en la tarjeta de entreno (`accion`, `clave`, `t`), para el reloj (24 dic 2026): lo escucha `ReceptorDelReloj`, que solo existe en la app.
public let toqueDeLaTarjeta = Notification.Name("tl.entreno.tarjeta.toque")

/// El botón redondo de pausa (o de seguir) de la tarjeta de la carrera en la pantalla bloqueada. iOS corre esta acción dentro de la app (no en la extensión),
/// así que solo avisa; la página pausa o reanuda y la tarjeta se actualiza sola con lo nuevo.
@available(iOS 17.0, *)
public struct AccionDeLaTarjeta: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Pausar o seguir"
    public static var isDiscoverable: Bool = false

    /// "pausa" | "reanuda"
    @Parameter(title: "Acción")
    public var accion: String

    public init() { accion = "pausa" }
    public init(accion: String) { self.accion = accion }

    public func perform() async throws -> some IntentResult {
        let que = accion
        await MainActor.run { NotificationCenter.default.post(name: avisoDeLaTarjeta, object: nil, userInfo: ["accion": que]) }
        return .result()
    }
}

/* ------------------------------------------------------------------------------------------------------------------------------
   LOS BOTONES DE LA TARJETA DE ENTRENO CON EL TELÉFONO BLOQUEADO (1 dic 2026).

   En fuerza la app está dormida (el botón de pausa de la carrera funciona porque el GPS la tiene despierta). Así que lo que se toca
   en la tarjeta lo atiende esta parte, sin la página:
     1. La página deja de antemano la COLA de los próximos pasos ya armados (`guardaCola`, desde `EntrenoLivePlugin`).
     2. «✓» (serieHecha), «+15» (mas15) y «›» (empezarYa) cambian la tarjeta aquí mismo y reprograman el aviso de 3 segundos.
     3. Cada toque se ANOTA (con su hora) en `UserDefaults`. La página los lee al volver (`pendientes`) y marca las series con su hora.
   Que nunca se pierda una serie marcada desde la pantalla bloqueada: se anota ANTES de cambiar la tarjeta.

   Este archivo lo compila también la extensión, pero iOS corre un `LiveActivityIntent` dentro de la app; por eso basta `UserDefaults.standard`.
   ------------------------------------------------------------------------------------------------------------------------------ */

@available(iOS 16.2, *)
public enum TarjetaNativa {
    static let llaveCola = "tl.tarjeta.cola"
    static let llaveAcciones = "tl.tarjeta.acciones"
    static let llaveInicio = "tl.tarjeta.inicio"
    static let llaveSesion = "tl.tarjeta.sesion"
    /// En pausa (24 dic 2026): la tarjeta que sigue al tocar ▶, con las horas de cuando se pausó, y a qué hora se pausó.
    static let llaveAlSeguir = "tl.tarjeta.alSeguir"
    static let llavePausadaEn = "tl.tarjeta.pausadaEn"
    /// Entrena con «Teléfono y reloj»: solo entonces se le avisa al reloj lo que se toca aquí.
    static let llaveConReloj = "tl.tarjeta.conReloj"
    /// Los avisos de 3 segundos (los mismos números que `src/lib/avisosNativos.js`: así uno reemplaza al otro).
    public static let avisoDeDescanso = "41001"
    public static let avisoDeCronometro = "41002"
    public static let sonido = "cuenta-regresiva.caf"
    /// El aviso sale 3 s antes del fin: sus 3 pitidos son el 3, 2, 1 y el largo cae en el cero.
    static let adelanto: Double = 3000

    /// La cola de la página (una lista de tarjetas ya armadas, en JSON) y la hora en que empezó el entreno (para los minutos del final).
    /// `sesion`: de qué sesión son los pasos (cada toque se anota con ella: la página solo aplica los de SU sesión).
    /// `alSeguir` y `pausadaEn`: solo en pausa (ver `sigue`); sin ellas, se borra lo de una pausa anterior.
    public static func guardaCola(_ datos: Data?, inicioMs: Double?, sesion: String? = nil, alSeguir: Data? = nil, pausadaEn: Double? = nil, conReloj: Bool? = nil) {
        let d = UserDefaults.standard
        if let c = conReloj { d.set(c, forKey: llaveConReloj) }
        if let a = alSeguir, let p = pausadaEn { d.set(a, forKey: llaveAlSeguir); d.set(p, forKey: llavePausadaEn) } else { d.removeObject(forKey: llaveAlSeguir) }
        if let datos = datos { d.set(datos, forKey: llaveCola) } else { d.removeObject(forKey: llaveCola) }
        if let i = inicioMs { d.set(i, forKey: llaveInicio) }
        if let s = sesion { d.set(s, forKey: llaveSesion) }
    }

    static func cola() -> [EntrenoAtributos.ContentState] {
        guard let datos = UserDefaults.standard.data(forKey: llaveCola) else { return [] }
        return (try? JSONDecoder().decode([EntrenoAtributos.ContentState].self, from: datos)) ?? []
    }

    static func anota(_ accion: String, clave: String, t: Double) {
        let d = UserDefaults.standard
        var lista = (d.array(forKey: llaveAcciones) as? [[String: Any]]) ?? []
        lista.append(["accion": accion, "clave": clave, "t": t, "sesion": d.string(forKey: llaveSesion) ?? ""])
        d.set(lista, forKey: llaveAcciones)
    }

    /// Lo que se tocó y la página aún no aplica. Se borra al leerlo (la página lo aplica de una vez; aplicarlo dos veces no daña).
    public static func pendientes() -> [[String: Any]] {
        let d = UserDefaults.standard
        let lista = (d.array(forKey: llaveAcciones) as? [[String: Any]]) ?? []
        d.removeObject(forKey: llaveAcciones)
        return lista
    }

    /// Hasta cuándo vale la tarjeta: al pasar esa hora el iPhone la marca vieja (`isStale`) y la pinta naranja, sin despertar la app.
    public static func vence(_ e: EntrenoAtributos.ContentState) -> Date? {
        guard e.estado != nil, let fin = e.finMs else { return nil }
        return Date(timeIntervalSince1970: fin / 1000)
    }

    public static func quitaAvisos() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [avisoDeDescanso, avisoDeCronometro])
    }

    /// El aviso de 3 segundos de un descanso: 3 pitidos cortos y uno largo, justo al acabar. SOLO SUENA (2 dic 2026): sin título ni texto no sale globo;
    /// lo que pasa ya se ve en la tarjeta.
    static func programaAviso(_ e: EntrenoAtributos.ContentState) {
        let centro = UNUserNotificationCenter.current()
        let id = e.estado == "descanso" ? avisoDeDescanso : avisoDeCronometro // un paso por tiempo que sigue de una pausa (24 dic 2026)
        centro.removePendingNotificationRequests(withIdentifiers: [id])
        guard let fin = e.finMs, e.estado == "descanso" || e.porTiempo == true else { return }
        let falta = (fin - adelanto) / 1000 - Date().timeIntervalSince1970
        guard falta > 1 else { return }
        let contenido = UNMutableNotificationContent()
        contenido.sound = UNNotificationSound(named: UNNotificationSoundName(sonido))
        let pedido = UNNotificationRequest(identifier: id, content: contenido, trigger: UNTimeIntervalNotificationTrigger(timeInterval: falta, repeats: false))
        centro.add(pedido)
    }

    /* DOS TOQUES SEGUIDOS (25 dic 2026). El botón nuevo sale en el mismo lugar que el anterior: un doble toque marcaba también lo que seguía. Un toque cuenta solo si el
       anterior ya acabó y la tarjeta lleva al menos `respiro` a la vista. */
    static let respiro: Double = 700
    static var cambioEn: Double = 0
    private static var enCamino = false
    private static let candado = NSLock()
    private static func tomaElTurno() -> Bool {
        candado.lock(); defer { candado.unlock() }
        if enCamino { return false }
        enCamino = true
        return true
    }
    private static func sueltaElTurno() { candado.lock(); enCamino = false; candado.unlock() }

    /// Lo que espera la tarjeta nueva desde el toque cuando viene un descanso o el final: el botón verde y el destello se ven antes de que cambie de color.
    static let pausaDelDestello: Double = 300
    /// Cuánto pasó entre el toque y la tarjeta nueva (ms), sin contar esa espera. Para medirlo.
    public private(set) static var tardo: Double = 0

    /// El toquecito corto y seco. No es seguro que iPhone lo permita con la app dormida; si no, se queda sin vibración (nada de avisos ni sonidos en su lugar).
    private static func vibra() { Task { @MainActor in UIImpactFeedbackGenerator(style: .rigid).impactOccurred() } }

    /// Un botón de la tarjeta. `clave`: el paso que se veía al tocar (si la tarjeta ya cambió, el toque no vale: era de una tarjeta vieja).
    /// El orden importa: primero se anota, luego cambia la tarjeta y al final se mueven los avisos.
    public static func atiende(_ accion: String, clave: String) async {
        let ahora = Date().timeIntervalSince1970 * 1000
        guard let viva = Activity<EntrenoAtributos>.activities.first(where: { $0.activityState == .active }) else { return }
        var e = viva.content.state
        guard e.clave == clave else { return }
        if accion != "mas15" {
            guard tomaElTurno() else { return } // el toque de antes ya viene cambiando la tarjeta
        }
        defer { if accion != "mas15" { sueltaElTurno() } }
        if accion != "mas15", ahora - cambioEn < respiro {
            // De más: no cuenta. La misma tarjeta otra vez, para que el botón se apague.
            e.vez = (e.vez ?? 0) + 1
            await viva.update(ActivityContent(state: e, staleDate: vence(e)))
            return
        }
        anota(accion, clave: clave, t: ahora)
        if accion == "serieHecha" { vibra() }
        // Al reloj, sin esperar a que se mande.
        if UserDefaults.standard.bool(forKey: llaveConReloj) {
            DispatchQueue.main.async { NotificationCenter.default.post(name: toqueDeLaTarjeta, object: nil, userInfo: ["accion": accion, "clave": clave, "t": ahora]) }
        }

        if accion == "mas15" {
            guard e.estado == "descanso", let fin = e.finMs else { return }
            e.finMs = max(fin, ahora) + 15000
            await viva.update(ActivityContent(state: e, staleDate: vence(e)))
            programaAviso(e)
            return
        }
        if accion == "seguir" { if await !sigue(viva, ahora: ahora) { e.vez = (e.vez ?? 0) + 1; await viva.update(ActivityContent(state: e, staleDate: nil)) }; return }
        guard accion == "serieHecha" || accion == "empezarYa" else { return }
        await pasa(de: clave, viva: viva, ahora: ahora, conDestello: accion == "serieHecha")
    }

    /* ▶ EN PAUSA (24 dic 2026). La página duerme, así que la tarjeta que sigue ya está guardada tal como iba al pausar. Seguir es correr todas sus horas (y las de la cola, y el
       inicio del entreno) lo que duró la pausa: el descanso sigue con lo que le faltaba y el tiempo del entreno no cuenta la pausa. */
    @discardableResult
    private static func sigue(_ viva: Activity<EntrenoAtributos>, ahora: Double) async -> Bool {
        let d = UserDefaults.standard
        guard viva.content.state.tipo == "pausa", let datos = d.data(forKey: llaveAlSeguir),
              let guardada = try? JSONDecoder().decode(EntrenoAtributos.ContentState.self, from: datos), guardada.clave == viva.content.state.clave else { return false }
        let duro = max(0, ahora - d.double(forKey: llavePausadaEn))
        let nueva = corrida(guardada, duro)
        let inicio = d.double(forKey: llaveInicio)
        guardaCola(try? JSONEncoder().encode(cola().map { corrida($0, duro) }), inicioMs: inicio > 0 ? inicio + duro : nil)
        await cambiaLaTarjeta(viva, nueva)
        programaAviso(nueva)
        return true
    }

    private static func corrida(_ e: EntrenoAtributos.ContentState, _ ms: Double) -> EntrenoAtributos.ContentState {
        var n = e
        n.finMs = e.finMs.map { $0 + ms }
        n.inicioMs = e.inicioMs.map { $0 + ms }
        n.desdeMs = e.desdeMs.map { $0 + ms }
        return n
    }

    /// «Pausa» o «Seguir» en el reloj con la app fuera de la vista (24 dic 2026): la tarjeta queda igual que él. No se anota: ese toque ya está guardado aparte.
    public static func pausaConElReloj(_ pausa: Bool, clave: String, t: Double) async {
        guard let viva = Activity<EntrenoAtributos>.activities.first(where: { $0.activityState == .active }), viva.content.state.clave == clave else { return }
        let e = viva.content.state
        let hora = min(t, Date().timeIntervalSince1970 * 1000)
        if !pausa { await sigue(viva, ahora: hora); return }
        guard e.estado == "serie" || e.estado == "descanso", e.abrir != true, let datos = try? JSONEncoder().encode(e) else { return }
        let d = UserDefaults.standard
        d.set(datos, forKey: llaveAlSeguir)
        d.set(hora, forKey: llavePausadaEn)
        await cambiaLaTarjeta(viva, quieta(e, en: hora))
        quitaAvisos()
    }

    /// La misma tarjeta, en pausa: lo mismo que `tarjetaEnPausa` de la página.
    static func quieta(_ e: EntrenoAtributos.ContentState, en hora: Double) -> EntrenoAtributos.ContentState {
        var q = e
        q.estado = "pausa"
        q.queEra = e.estado
        q.tipo = "pausa"
        q.detalle = e.detalle.isEmpty ? "En pausa" : "En pausa · \(e.detalle)"
        let desde = e.desdeMs ?? (e.estado == "descanso" ? e.inicioMs : nil)
        let seg = { (ms: Double) -> Double in max(0, (ms / 1000).rounded()) }
        if let fin = e.finMs { q.quietoS = seg(fin - hora); q.quietoDeS = desde.map { seg(fin - $0) } } else if let d = desde { q.quietoS = seg(hora - d) }
        q.finMs = nil
        q.inicioMs = nil
        q.desdeMs = nil
        q.alVencer = nil
        return q
    }

    private static func cambiaLaTarjeta(_ viva: Activity<EntrenoAtributos>, _ e: EntrenoAtributos.ContentState) async {
        await viva.update(ActivityContent(state: e, staleDate: vence(e)))
        cambioEn = Date().timeIntervalSince1970 * 1000
    }

    /// ¿Las dos tarjetas dicen lo mismo? (25 dic 2026) El botón ya la cambió y la página manda la suya encima: si es igual, no se vuelve a actualizar. Menos de 1 segundo de
    /// diferencia en las horas es lo mismo; lo que solo usa la cola no cuenta.
    public static func dicenLoMismo(_ a: EntrenoAtributos.ContentState, _ b: EntrenoAtributos.ContentState) -> Bool {
        func cerca(_ x: Double?, _ y: Double?) -> Bool {
            guard let x = x, let y = y else { return x == nil && y == nil }
            return abs(x - y) < 1000
        }
        guard cerca(a.finMs, b.finMs), cerca(a.inicioMs, b.inicioMs), cerca(a.desdeMs, b.desdeMs) else { return false }
        func sinLoSuyo(_ e: EntrenoAtributos.ContentState) -> EntrenoAtributos.ContentState {
            var n = e
            n.finMs = nil; n.inicioMs = nil; n.desdeMs = nil; n.seg = nil; n.aviso = nil; n.series = nil; n.vez = nil
            return n
        }
        return sinLoSuyo(a) == sinLoSuyo(b)
    }

    /// Se marcó un paso en el reloj con la app fuera de la vista (24 dic 2026): la tarjeta avanza igual que con su propio botón, a la hora en que se tocó allá. No se
    /// anota nada: el toque del reloj ya está guardado aparte. Si la tarjeta iba más adelante, no regresa.
    public static func avanzaConElReloj(clave: String, t: Double) async {
        guard let viva = Activity<EntrenoAtributos>.activities.first(where: { $0.activityState == .active }) else { return }
        // Estaba en pausa y marcó en el reloj: ya está entrenando, así que primero sigue.
        if viva.content.state.estado == nil || viva.content.state.estado == "pausa" {
            guard viva.content.state.clave == clave, await sigue(viva, ahora: min(t, Date().timeIntervalSince1970 * 1000)) else { return }
        }
        if viva.content.state.clave != clave {
            let lista = cola()
            guard let suya = lista.firstIndex(where: { $0.clave == clave }) else { return }
            if let esta = lista.firstIndex(where: { $0.clave == viva.content.state.clave }), esta >= suya { return }
        }
        await pasa(de: clave, viva: viva, ahora: min(t, Date().timeIntervalSince1970 * 1000))
    }

    /// Pone en la tarjeta lo que sigue del paso `clave`. `conDestello`: se tocó «✓» aquí; antes de un descanso o del final se espera a que se vea el botón verde (0.3 s desde el
    /// toque; si ya pasaron, nada). Una serie que sigue sin descanso entra de inmediato.
    private static func pasa(de clave: String, viva: Activity<EntrenoAtributos>, ahora: Double, conDestello: Bool = false) async {
        let lista = cola()
        let i = lista.firstIndex(where: { $0.clave == clave })
        let k = i.map { $0 + 1 } ?? 0
        guard k < lista.count else { quitaAvisos(); return } // sin cola: la página lo pone al abrir
        var nuevo = lista[k]
        if nuevo.estado == "descanso" {
            if let seg = nuevo.seg, seg > 0 {
                nuevo.finMs = ahora + seg * 1000
                nuevo.desdeMs = ahora
            } else {
                nuevo.inicioMs = ahora
            }
        }
        if nuevo.estado == "terminado" {
            let inicio = UserDefaults.standard.double(forKey: llaveInicio)
            let minutos = inicio > 0 ? Int(((ahora - inicio) / 60000).rounded()) : 0
            var piezas: [EntrenoAtributos.ContentState.Pieza] = []
            if minutos > 0 { piezas += [.init(t: "\(minutos)", u: nil), .init(t: " min", u: true)] }
            if let s = nuevo.series, s > 0 {
                if !piezas.isEmpty { piezas.append(.init(t: " · ", u: nil)) }
                piezas += [.init(t: "\(s)", u: nil), .init(t: s == 1 ? " serie" : " series", u: true)]
            }
            nuevo.queHacer = piezas // la isla
            let n = nuevo.ejercicios ?? 0
            nuevo.resumen = [n > 0 ? "\(n) \(n == 1 ? "ejercicio" : "ejercicios")" : nil, minutos > 0 ? "\(minutos) min" : nil].compactMap { $0 }.joined(separator: " · ")
        }
        tardo = Date().timeIntervalSince1970 * 1000 - ahora
        if conDestello, nuevo.estado != "serie" {
            let falta = pausaDelDestello - tardo
            if falta > 0 { try? await Task.sleep(nanoseconds: UInt64(falta * 1_000_000)) }
            // Mientras se esperaba, la página (o el reloj) ya puso otra.
            guard viva.content.state.clave == clave else { return }
        }
        let antes = Date().timeIntervalSince1970 * 1000
        if nuevo.estado == "terminado" {
            await viva.end(ActivityContent(state: nuevo, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(4 * 60)))
        } else {
            await cambiaLaTarjeta(viva, nuevo)
        }
        tardo += Date().timeIntervalSince1970 * 1000 - antes
        quitaAvisos()
        if nuevo.estado == "descanso" { programaAviso(nuevo) }
    }
}

/// Los botones de la tarjeta de entreno: «✓» (serieHecha), «+15» (mas15), «›» (empezarYa) y, en pausa, «▶» (seguir). Ver `TarjetaNativa`.
@available(iOS 17.0, *)
public struct BotonDelEntreno: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Botón del entreno"
    public static var isDiscoverable: Bool = false

    @Parameter(title: "Acción")
    public var accion: String
    @Parameter(title: "Paso")
    public var clave: String

    public init() { accion = "serieHecha"; clave = "" }
    public init(accion: String, clave: String) { self.accion = accion; self.clave = clave }

    public func perform() async throws -> some IntentResult {
        await TarjetaNativa.atiende(accion, clave: clave)
        // Si la página está despierta, que lo aplique ya (si no, lo aplica al volver).
        await MainActor.run { NotificationCenter.default.post(name: avisoDeLaTarjeta, object: nil, userInfo: ["accion": "cola"]) }
        return .result()
    }
}
