import Foundation

/* LA TRAZA DEL GPS (`traza-gps/3`): copia del formato y de `reproduceTraza` de `src/lib/trazaGps.js`. La carrera nativa la graba con el mismo formato (así
   sube igual al bucket `trazas` y `scripts/prueba-ruta.mjs` la lee igual), y `compara-motor` la reproduce para comparar este motor con el de JS. */

public let formatoDeTraza = "traza-gps/3"
private let formatosQueSeLeen = ["traza-gps/2", formatoDeTraza]
public let maximoDeFilas = 3 * 3600
public let maximoDeEventos = 6 * 3600

/// Un valor de JSON tal cual (los avisos del sensor traen de todo).
public enum ValorJSON: Codable, Equatable {
    case nulo
    case logico(Bool)
    case numero(Double)
    case texto(String)
    case lista([ValorJSON])
    case objeto([String: ValorJSON])

    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .nulo }
        else if let b = try? c.decode(Bool.self) { self = .logico(b) }
        else if let d = try? c.decode(Double.self) { self = .numero(d) }
        else if let s = try? c.decode(String.self) { self = .texto(s) }
        else if let l = try? c.decode([ValorJSON].self) { self = .lista(l) }
        else { self = .objeto(try c.decode([String: ValorJSON].self)) }
    }
    public func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .nulo: try c.encodeNil()
        case .logico(let b): try c.encode(b)
        case .numero(let d): try c.encode(d)
        case .texto(let s): try c.encode(s)
        case .lista(let l): try c.encode(l)
        case .objeto(let o): try c.encode(o)
        }
    }
    /// `typeof x === 'number'`.
    public var numero: Double? { if case .numero(let d) = self { return d }; return nil }
    public var texto: String? { if case .texto(let s) = self { return s }; return nil }
    /// Lo que JS tomaría por verdadero (`!!x`).
    public var verdad: Bool {
        switch self {
        case .nulo: return false
        case .logico(let b): return b
        case .numero(let d): return d != 0 && !d.isNaN
        case .texto(let s): return !s.isEmpty
        case .lista, .objeto: return true
        }
    }
    /// Desde lo que manda un plugin (`[String: Any]`).
    public init(_ x: Any?) {
        switch x {
        case nil: self = .nulo
        case let b as Bool: self = .logico(b)
        case let i as Int: self = .numero(Double(i))
        case let d as Double: self = .numero(d)
        case let s as String: self = .texto(s)
        case let n as NSNumber: self = .numero(n.doubleValue)
        default: self = .nulo
        }
    }
}

/// Una fila de la traza: un punto del GPS (`filaDeTraza`).
public struct FilaDeTraza: Codable, Equatable {
    public var t: Double
    public var lat: Double
    public var lon: Double
    public var pre: Double?
    public var vel: Double?
    public var rumbo: Double?
    public var v: String?

    enum CodingKeys: String, CodingKey { case t, lat, lon, pre, vel, rumbo, v }
    public init(t: Double, lat: Double, lon: Double, pre: Double?, vel: Double?, rumbo: Double?, v: String?) {
        self.t = t; self.lat = lat; self.lon = lon; self.pre = pre; self.vel = vel; self.rumbo = rumbo; self.v = v
    }
    public init(from decoder: Decoder) throws {
        let d = try decoder.container(keyedBy: CodingKeys.self)
        t = try d.decode(Double.self, forKey: .t)
        lat = try d.decode(Double.self, forKey: .lat)
        lon = try d.decode(Double.self, forKey: .lon)
        pre = try? d.decodeIfPresent(Double.self, forKey: .pre)
        vel = try? d.decodeIfPresent(Double.self, forKey: .vel)
        rumbo = try? d.decodeIfPresent(Double.self, forKey: .rumbo)
        v = try? d.decodeIfPresent(String.self, forKey: .v)
    }
    public func encode(to encoder: Encoder) throws {
        var e = encoder.container(keyedBy: CodingKeys.self)
        try e.encode(t, forKey: .t)
        try e.encode(lat, forKey: .lat)
        try e.encode(lon, forKey: .lon)
        if let pre = pre { try e.encode(pre, forKey: .pre) } else { try e.encodeNil(forKey: .pre) }
        try e.encodeIfPresent(vel, forKey: .vel)
        try e.encodeIfPresent(rumbo, forKey: .rumbo)
        if let v = v { try e.encode(v, forKey: .v) } else { try e.encodeNil(forKey: .v) }
    }
}

/// La traza completa. `actividad`: el id de la actividad (o nada).
public struct Traza: Codable, Equatable {
    public var formato: String
    public var deporte: String?
    public var desplazamiento: String?
    public var actividad: String?
    public var inicio: String?
    public var inicioMs: Double?
    public var app: String?
    public var filas: [FilaDeTraza]
    public var eventos: [[String: ValorJSON]]?

    enum CodingKeys: String, CodingKey { case formato, deporte, desplazamiento, actividad, inicio, inicioMs, app, filas, eventos }
    public init(formato: String = formatoDeTraza, deporte: String, desplazamiento: String?, actividad: String?, inicioMs: Double, app: String) {
        self.formato = formato; self.deporte = deporte; self.desplazamiento = desplazamiento; self.actividad = actividad
        self.inicio = isoDe(inicioMs); self.inicioMs = inicioMs; self.app = app; self.filas = []; self.eventos = []
    }
    public init(from decoder: Decoder) throws {
        let d = try decoder.container(keyedBy: CodingKeys.self)
        formato = try d.decode(String.self, forKey: .formato)
        deporte = try? d.decodeIfPresent(String.self, forKey: .deporte)
        desplazamiento = try? d.decodeIfPresent(String.self, forKey: .desplazamiento)
        actividad = try? d.decodeIfPresent(String.self, forKey: .actividad)
        inicio = try? d.decodeIfPresent(String.self, forKey: .inicio)
        inicioMs = try? d.decodeIfPresent(Double.self, forKey: .inicioMs)
        app = try? d.decodeIfPresent(String.self, forKey: .app)
        filas = try d.decodeIfPresent([FilaDeTraza].self, forKey: .filas) ?? []
        eventos = try d.decodeIfPresent([[String: ValorJSON]].self, forKey: .eventos)
    }
    public func encode(to encoder: Encoder) throws {
        var e = encoder.container(keyedBy: CodingKeys.self)
        try e.encode(formato, forKey: .formato)
        try e.encodeIfPresent(deporte, forKey: .deporte)
        if let x = desplazamiento { try e.encode(x, forKey: .desplazamiento) } else { try e.encodeNil(forKey: .desplazamiento) }
        if let x = actividad { try e.encode(x, forKey: .actividad) } else { try e.encodeNil(forKey: .actividad) }
        try e.encodeIfPresent(inicio, forKey: .inicio)
        try e.encodeIfPresent(inicioMs, forKey: .inicioMs)
        try e.encodeIfPresent(app, forKey: .app)
        try e.encode(filas, forKey: .filas)
        try e.encode(eventos ?? [], forKey: .eventos)
    }
}

/// `new Date(ms).toISOString()`.
public func isoDe(_ ms: Double) -> String {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    f.timeZone = TimeZone(identifier: "UTC")
    return f.string(from: Date(timeIntervalSince1970: ms / 1000))
}

/// `relativo(ms, inicioMs)`: segundos desde el inicio, con milésimas.
@inline(__always) public func relativo(_ ms: Double, _ inicioMs: Double) -> Double { redondeaJS(ms - inicioMs) / 1000 }

/// `filaDeTraza(punto, v, ahoraMs, inicioMs)`.
public func filaDeTraza(_ p: Punto, _ v: String?, _ ahoraMs: Double, _ inicioMs: Double) -> FilaDeTraza {
    FilaDeTraza(t: relativo(ahoraMs, inicioMs), lat: seis(p.lat), lon: seis(p.lon), pre: p.precision.map(uno),
                vel: p.vel.map(dos), rumbo: p.rumbo.map(redondeaJS), v: v)
}

/// `eventoDeTraza({ tipo, datos }, ahoraMs, inicioMs)`: `en` (ms) pasa a segundos desde el inicio.
public func eventoDeTraza(_ tipo: String, _ datos: [String: ValorJSON], _ ahoraMs: Double, _ inicioMs: Double) -> [String: ValorJSON] {
    var e: [String: ValorJSON] = ["t": .numero(relativo(ahoraMs, inicioMs)), "tipo": .texto(tipo)]
    for (k, x) in datos {
        if k == "en" { e[k] = x.numero.map { .numero(relativo($0, inicioMs)) } ?? .nulo } else { e[k] = x }
    }
    return e
}

/// `aplica(s, e, inicioMs)`: un evento de la traza al sensor (lo mismo que hace la app con cada aviso).
public func aplicaAviso(_ s: Sensor?, _ e: [String: ValorJSON], _ inicioMs: Double) -> Sensor? {
    let ahora = inicioMs + (e["t"]?.numero ?? 0) * 1000
    let en: Double? = e["en"]?.numero.map { inicioMs + $0 * 1000 }
    switch e["tipo"]?.texto {
    case "enciende": return Sensor(desde: ahora)
    case "apaga": return nil
    case "inicio": return s?.conInicio(actividad: e["actividad"]?.verdad ?? false, pasos: e["pasos"]?.verdad ?? false, hayRebote: e["hayRebote"]?.verdad ?? false, permiso: e["permiso"]?.texto)
    case "movimiento": return s?.conActividad(estado: e["estado"]?.texto, confianza: e["confianza"]?.numero, en: en, ahoraMs: ahora)
    case "pasos": return s?.conPasos(e["pasos"]?.numero)
    case "rebote": return s?.conRebote(en: en, valor: e["valor"]?.numero, ahoraMs: ahora)
    case "permiso": return s?.conPermiso(e["permiso"]?.texto)
    case "falla": return e["cual"]?.texto == "pasos" ? s?.sinPasos() : s
    default: return s
    }
}

/// Lo que da reproducir una traza (`reproduceTraza`).
public struct Reproduccion {
    public var distanciaM: Double
    public var pausas: [Double]
    public var reanudas: [Double]
    public var marchas: [(t: Double, a: String, motivo: String)]
    public var metros: [Double]
    public var distancias: [Double]
    public var segundos: Double
    public var totalS: Double
    public var muestras: [Muestra]
    public var ritmos: [Double?]?
}

public enum ErrorDeTraza: Error { case formato(String) }

/// `reproduceTraza(traza, { sinSensor, pausaAutomatica, conRitmo, pausaForzadaEn })`.
public func reproduceTraza(_ traza: Traza, sinSensor: Bool = false, pausaAutomatica: Bool = true, conRitmo: Bool = false, pausaForzadaEn: Double? = nil) throws -> Reproduccion {
    guard formatosQueSeLeen.contains(traza.formato) else { throw ErrorDeTraza.formato(traza.formato) }
    let inicioMs = traza.inicioMs ?? 0
    let deporte = traza.deporte ?? "correr"
    let eventos = sinSensor ? [] : (traza.eventos ?? [])
    var c = Cronometro(deporte: deporte, inicio: inicioMs)
    c.gps = true
    c.desplazamiento = traza.desplazamiento ?? familiaDelDeporte(deporte)
    c.actividadId = traza.actividad
    var e = EstadoDeCarrera(cronometro: c)
    var sensor: Sensor?
    var k = 0
    var r = Reproduccion(distanciaM: 0, pausas: [], reanudas: [], marchas: [], metros: [], distancias: [], segundos: 0, totalS: 0, muestras: [], ritmos: conRitmo ? [] : nil)
    func anota(_ t: Double) {
        if e.accion == "pausa" { r.pausas.append(t) }
        if e.accion == "reanuda" { r.reanudas.append(t) }
        if let m = e.marcha { r.marchas.append((t, m.a, m.motivo)) }
    }
    for f in traza.filas {
        while k < eventos.count, let t = eventos[k]["t"]?.numero, t <= f.t {
            let ev = eventos[k]
            sensor = aplicaAviso(sensor, ev, inicioMs)
            k += 1
            if ev["tipo"]?.texto == "rebote" { e = pasoDeCarrera(e, nil, inicioMs + t * 1000, sensor: sensor, pausaAutomatica: pausaAutomatica); anota(t) }
        }
        if let pf = pausaForzadaEn, f.t >= pf, e.cronometro.pausadoEn == nil, r.pausas.isEmpty {
            let ms = inicioMs + pf * 1000
            let l = e.lecturas.last.map { Lugar(lat: $0.lat, lon: $0.lon, t: $0.t) }
            e.cronometro = e.cronometro.pausa(ms, automatica: true, lugar: l)
            e.pausadoEn = ms
            r.pausas.append(pf)
        }
        let punto = Punto(lat: f.lat, lon: f.lon, precision: f.pre, vel: f.vel, rumbo: f.rumbo)
        e = pasoDeCarrera(e, punto, inicioMs + f.t * 1000, sensor: sensor, pausaAutomatica: pausaAutomatica)
        anota(f.t)
        r.metros.append(e.metros)
        if conRitmo { r.ritmos?.append(enVivo(e.muestras, ahora: e.cronometro.segundos(inicioMs + f.t * 1000), parado: e.parado).ritmoSKm) }
        r.distancias.append(enVivo(e.muestras).distanciaM)
    }
    if let u = traza.filas.last {
        r.segundos = e.cronometro.segundos(inicioMs + u.t * 1000)
        r.totalS = redondeaJS(u.t - traza.filas[0].t)
    }
    r.distanciaM = enVivo(e.muestras).distanciaM
    r.muestras = e.muestras
    return r
}
