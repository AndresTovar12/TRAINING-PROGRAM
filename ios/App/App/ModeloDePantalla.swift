import Foundation
import Combine
import CoreGraphics

/* LO QUE LA PANTALLA DE CARRERA NATIVA LEE (Entrega 2, 10 dic 2026). Solo datos y lo que se puede tocar: nada de GPS, del disco ni de UIKit. Lo llena
   `CarreraEnVivo` y lo dibujan las vistas de `VistasDeCarrera.swift`. Al ir aparte, las mismas vistas se dibujan en la Mac (las capturas de revisión) con un
   modelo de mentira. */

/// En qué va la carrera: cerrada, «antes de salir» o en curso.
enum FaseDeCarrera: String, Codable { case cerrada, antes, enCurso }

/// La actividad que eligió (la de `lib/actividades.js`, con lo que la carrera necesita).
struct ActividadDeCarrera: Codable, Equatable {
    var id: String
    var nombre: String
    var icono: String?
    var color: String?
    var gps: Bool
    var deporte: String
    var desplazamiento: String?

    /// El ícono de SF Symbols (la pantalla bloqueada y la pantalla nativa). Los de la página son dibujos propios; aquí, el más parecido de Apple.
    var simbolo: String {
        ["correr": "figure.run", "caminar": "figure.walk", "senderismo": "figure.hiking", "bici": "figure.outdoor.cycle", "natacion": "figure.pool.swim"][deporte] ?? "figure.run"
    }

    /// Como la guarda la página dentro del cronómetro (`actividad: { id, nombre, icono, color, gps }`).
    var paraLaPagina: [String: Any] {
        ["id": id, "nombre": nombre, "icono": icono ?? NSNull(), "color": color ?? NSNull(), "gps": gps]
    }
}

/// Lo que hace cada botón (lo pone `CarreraEnVivo`; en la Mac, nada).
struct AccionesDeCarrera {
    var iniciar: () -> Void = {}
    var cambiarActividad: () -> Void = {}
    var minimizar: () -> Void = {}
    var pausar: () -> Void = {}
    var reanudar: () -> Void = {}
    var finalizar: () -> Void = {}
    var descartar: () -> Void = {}
    var seguir: () -> Void = {}
    var cambiarVista: (String) -> Void = { _ in }
    var cambiarPausaAutomatica: (Bool) -> Void = { _ in }
    var cambiarTipoDeMapa: (String) -> Void = { _ in }
    var empezarSinGps: () -> Void = {}
    var alterna3D: () -> Void = {}
    var alternaNorte: () -> Void = {}
    var recentra: () -> Void = {}
}

final class ModeloDePantalla: ObservableObject {
    @Published var fase: FaseDeCarrera = .cerrada
    @Published var actividad: ActividadDeCarrera?
    /// La vista nativa está en pantalla.
    @Published var visible = false
    /// «numeros» o «mapa» (se recuerda durante la carrera).
    @Published var vista = "numeros"
    @Published var pausado = false
    @Published var automatica = false
    @Published var segundos: Double = 0
    @Published var distanciaM: Double = 0
    @Published var ritmoSKm: Double?
    @Published var ruta: [Muestra] = []
    /// Dónde está (el punto azul): antes de salir, el último punto del GPS; corriendo, la última muestra.
    @Published var aqui: Punto?
    /// «negado» | «sin_senal» | nil: solo se avisa un problema de verdad (sin «Buscando GPS»).
    @Published var problema: String?
    @Published var pulso: Int?
    @Published var pausaAutomatica = true
    /// 'Normal' | 'Satellite' | 'Hybrid' (los de `TIPOS_DE_MAPA`).
    @Published var tipoDeMapa = "Normal"
    @Published var ajustesAbiertos = false
    @Published var capasAbiertas = false
    @Published var corta = false
    @Published var guardando = false
    @Published var error: String?
    /// Un aviso pasajero («Tienes un entreno en curso en tu reloj…»).
    @Published var aviso: String?
    /// Antes de salir: el alto de la barra de la app (queda debajo de la vista nativa, a la vista).
    @Published var altoBarra: CGFloat = 0
    /// Los botones del mapa.
    @Published var en3d = false
    @Published var norteArriba = false
    @Published var siguiendo = true
    /// Hacia dónde mira el mapa (grados): la aguja de la brújula.
    @Published var rumboDelMapa: Double = 0
    /// Lo que mide el panel de abajo (la fila de «INICIAR», la tarjeta y la hoja): el mapa deja ese espacio y sus botones van 12 px arriba.
    @Published var altoDelPanel: CGFloat = 0

    /// La precarga del mapa al abrir la app (sin que se vea): solo el mapa, nada encima.
    @Published var precargando = false

    var acciones = AccionesDeCarrera()

    /// antes | numeros | mapa | pausa.
    var pantalla: String {
        if fase == .antes { return "antes" }
        if pausado { return "pausa" }
        return vista == "mapa" ? "mapa" : "numeros"
    }
    var deporte: String { actividad?.deporte ?? "correr" }
    var enBici: Bool { deporte == "bici" }
    var enAgua: Bool { deporte == "natacion" }
    var nombre: String { actividad?.nombre ?? "Correr" }
    var km: Double { distanciaM / 1000 }
    var promedio: Double? { km > 0.05 ? segundos / km : nil }

    var tiempo: String { Formato.reloj(segundos) }
    var ritmo: String { Formato.ritmo(pausado ? promedio : ritmoSKm, enBici: enBici, enAgua: enAgua) }
    var etiquetaRitmo: String { Formato.etiquetaDelRitmo(enBici: enBici, pausado: pausado, enAgua: enAgua) }
    var distancia: String { enAgua ? Formato.miles(distanciaM) : Formato.fijo(km, 2) }
    var etiquetaDistancia: String { enAgua ? "Distancia (m)" : "Distancia (km)" }
    var textoProblema: String? { ["negado": "Sin permiso de ubicación", "sin_senal": "Sin señal de GPS", "no_hay": "Sin GPS"][problema ?? ""] }

    /// «Carrera demasiado corta», «Caminata…», «Rodada…» (`nombreDeLaCorta`).
    var nombreDeLaCorta: String {
        let propia = actividad.map { $0.id != deporte } ?? false
        if !propia, let n = ["correr": "Carrera", "caminar": "Caminata", "bici": "Rodada", "senderismo": "Caminata"][deporte] { return n }
        return "Actividad"
    }
    /// «Corre» / «corriendo» (`VERBOS` de `PiezasDeCarrera.jsx`).
    var verbos: (String, String) {
        ["correr": ("Corre", "corriendo"), "caminar": ("Camina", "caminando"), "senderismo": ("Camina", "caminando"), "bici": ("Pedalea", "pedaleando")][deporte]
            ?? ("Entrena", "entrenando")
    }

    func muestraAviso(_ texto: String) {
        aviso = texto
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.2) { [weak self] in if self?.aviso == texto { self?.aviso = nil } }
    }
}

/// Los textos de la pantalla (los mismos de `PantallaDeCarrera.jsx` y `lib/entrenoLibre.js`).
enum Formato {
    /// `n.toFixed(d)` de JS (los empates hacia arriba).
    static func fijo(_ n: Double, _ d: Int) -> String {
        let f = pow(10, Double(d))
        return String(format: "%.\(d)f", redondeaJS(n * f) / f)
    }
    /// `Math.round(n).toLocaleString('en-US')`: «1,234».
    static func miles(_ n: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "en_US")
        f.maximumFractionDigits = 0
        return f.string(from: NSNumber(value: redondeaJS(n))) ?? "\(Int(redondeaJS(n)))"
    }
    /// `textoDelRitmo`: «5:19» (sin dato, «–:––»); en bici la velocidad «28.4»; nadando, por 100 m.
    static func ritmo(_ sKm: Double?, enBici: Bool, enAgua: Bool = false) -> String {
        if enBici { if let s = sKm, s > 0 { return fijo(3600 / s, 1) }; return "–.–" }
        if enAgua { if let s = sKm, s > 0, s < 12000 { return textoDeRitmo(s / 10) }; return "–:––" }
        if let s = sKm, s > 0, s < 3600 { return textoDeRitmo(s) }
        return "–:––"
    }
    static func etiquetaDelRitmo(enBici: Bool, pausado: Bool, enAgua: Bool = false) -> String {
        if enBici { return pausado ? "Velocidad promedio (km/h)" : "Velocidad (km/h)" }
        if enAgua { return pausado ? "Ritmo promedio (/100 m)" : "Ritmo (/100 m)" }
        return pausado ? "Ritmo promedio (/km)" : "Ritmo (/km)"
    }
    /// `relojDeCronometro`: «12:05», «1:02:09».
    static func reloj(_ segundos: Double) -> String {
        let s = max(0, Int(segundos.rounded(.down)))
        let h = s / 3600, m = (s % 3600) / 60, r = s % 60
        let dos = { (n: Int) in n < 10 ? "0\(n)" : "\(n)" }
        return h > 0 ? "\(h):\(dos(m)):\(dos(r))" : "\(dos(m)):\(dos(r))"
    }
}
