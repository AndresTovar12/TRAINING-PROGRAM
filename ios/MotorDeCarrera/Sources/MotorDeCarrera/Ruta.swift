import Foundation

/* LA RUTA: `agregaPunto`, `enVivo` y lo que usan de `metricas/calculos.js` (`completaMuestras`, `vueltasPorKm`), copiados de `src/lib/ubicacion.js`.
   Las reglas y sus porqués están allá (cada comentario largo vive en un solo lugar); aquí va el mismo código, paso por paso y en el mismo orden. */

public enum ReglasDeRuta {
    public static let precisionMaxima = 30.0
    public static let precisionConSenal = 20.0
    public static let velocidadParado = 0.5
    public static let velocidadEnMarcha = 1.0
    public static let puntosParaMoverse = 3
    public static let precisionParaVelocidad = 12.0
    static let margenSinVelocidad = 5.0
    static let ventanaSinVelocidad = 5.0
    static let cada = 1.0
    public static let ventanaRitmoS = 20.0
    public static let minimoRitmoM = 15.0
    static let maximoVentanaRitmoS = 30.0
    static let sinPuntosRitmoS = 10.0
    static let calculosParaSuavizar = 3
    public static let ritmoTrasCorteS = 3.0
    public static let ritmoTrasCorteM = 5.0
    public static let ritmoAlArrancarS = 3.0
    public static let ritmoAlArrancarM = 5.0
    static let huecoRitmoS = 5.0
}

/// Un punto del GPS: `{ lat, lon, precision, alt?, vel?, rumbo?, fc? }` (lo que entrega la fuente).
public struct Punto: Equatable {
    public var lat: Double
    public var lon: Double
    public var precision: Double?
    public var alt: Double?
    public var vel: Double?
    public var rumbo: Double?
    public var fc: Double?
    public init(lat: Double, lon: Double, precision: Double?, alt: Double? = nil, vel: Double? = nil, rumbo: Double? = nil, fc: Double? = nil) {
        self.lat = lat; self.lon = lon; self.precision = precision; self.alt = alt; self.vel = vel; self.rumbo = rumbo; self.fc = fc
    }
}

/// Una muestra de la ruta, con las mismas letras que en JS (así la página la guarda tal cual): `q` parado, `c` candidato, `r` lugar real, `vq` velocidad
/// guardada de un punto parado, `sp` primer punto tras una pausa, `pre` error del GPS.
public struct Muestra: Equatable, Codable {
    public var t: Double
    public var lat: Double
    public var lon: Double
    public var alt: Double?
    public var q = false
    public var c = false
    public var r: [Double]?
    public var vel: Double?
    public var vq: Double?
    public var rumbo: Double?
    public var pre: Double?
    public var fc: Double?
    public var sp = false

    public init(t: Double, lat: Double, lon: Double) { self.t = t; self.lat = lat; self.lon = lon }

    enum Llave: String, CodingKey { case t, lat, lon, alt, q, c, r, vel, vq, rumbo, pre, fc, sp }
    public init(from decoder: Decoder) throws {
        let d = try decoder.container(keyedBy: Llave.self)
        t = try d.decode(Double.self, forKey: .t)
        lat = try d.decode(Double.self, forKey: .lat)
        lon = try d.decode(Double.self, forKey: .lon)
        alt = try d.decodeIfPresent(Double.self, forKey: .alt)
        q = (try d.decodeIfPresent(Int.self, forKey: .q) ?? 0) != 0
        c = (try d.decodeIfPresent(Int.self, forKey: .c) ?? 0) != 0
        r = try d.decodeIfPresent([Double].self, forKey: .r)
        vel = try d.decodeIfPresent(Double.self, forKey: .vel)
        vq = try d.decodeIfPresent(Double.self, forKey: .vq)
        rumbo = try d.decodeIfPresent(Double.self, forKey: .rumbo)
        pre = try d.decodeIfPresent(Double.self, forKey: .pre)
        fc = try d.decodeIfPresent(Double.self, forKey: .fc)
        sp = (try d.decodeIfPresent(Int.self, forKey: .sp) ?? 0) != 0
    }
    public func encode(to encoder: Encoder) throws {
        var e = encoder.container(keyedBy: Llave.self)
        try e.encode(t, forKey: .t)
        try e.encode(lat, forKey: .lat)
        try e.encode(lon, forKey: .lon)
        try e.encodeIfPresent(alt, forKey: .alt)
        if q { try e.encode(1, forKey: .q) }
        if c { try e.encode(1, forKey: .c) }
        try e.encodeIfPresent(r, forKey: .r)
        try e.encodeIfPresent(vel, forKey: .vel)
        try e.encodeIfPresent(vq, forKey: .vq)
        try e.encodeIfPresent(rumbo, forKey: .rumbo)
        try e.encodeIfPresent(pre, forKey: .pre)
        try e.encodeIfPresent(fc, forKey: .fc)
        if sp { try e.encode(1, forKey: .sp) }
    }
}

/// `anclaDe`: la última muestra que NO es `q` (o la primera).
func anclaDe(_ muestras: [Muestra]) -> Muestra {
    for m in muestras.reversed() where !m.q { return m }
    return muestras[0]
}

/// `realDe`: dónde estaba de verdad (las `q` llevan su lugar en `r`).
@inline(__always) func realDe(_ x: Muestra) -> (Double, Double) {
    if let r = x.r, r.count == 2 { return (r[0], r[1]) }
    return (x.lat, x.lon)
}

/// `firme`: el punto como muestra en su lugar real.
func firme(_ p: Punto, _ segundo: Double) -> Muestra {
    var m = Muestra(t: segundo, lat: seis(p.lat), lon: seis(p.lon))
    if let alt = p.alt { m.alt = redondeaJS(alt * 10) / 10 }
    return m
}

/**
 `agregaPunto` de `ubicacion.js`. Devuelve `nil` si el punto no sirve (en JS: las MISMAS muestras) y las nuevas si sí. `sensor`: "quieto" | "mueve" | nil.
 */
public func agregaPunto(_ muestras: [Muestra], _ punto: Punto, _ t: Double, sensor: String? = nil, trasPausa: Bool = false) -> [Muestra]? {
    let ultima = muestras.last
    guard let precision = punto.precision, precision <= (ultima != nil ? ReglasDeRuta.precisionConSenal : ReglasDeRuta.precisionMaxima) else { return nil }
    let segundo = t.rounded(.down)
    if let u = ultima, segundo - u.t < ReglasDeRuta.cada { return nil }
    let velGps: Double? = (punto.vel.map { $0 >= 0 } ?? false) ? punto.vel : nil
    let velUtil: Double? = velGps != nil && precision <= ReglasDeRuta.precisionParaVelocidad ? velGps : nil

    var previas = muestras
    var m: Muestra
    if let ultima = ultima {
        let anterior = realDe(ultima)
        let paso = metrosEntre(anterior.0, anterior.1, punto.lat, punto.lon) / max(1, segundo - ultima.t)
        let enMarcha: Bool
        if let v = velUtil {
            enMarcha = v >= ReglasDeRuta.velocidadParado && paso >= ReglasDeRuta.velocidadParado
        } else {
            let desde = muestras.first(where: { segundo - $0.t <= ReglasDeRuta.ventanaSinVelocidad }) ?? ultima
            let real = realDe(desde)
            enMarcha = paso >= ReglasDeRuta.velocidadParado
                && metrosEntre(real.0, real.1, punto.lat, punto.lon) / max(1, segundo - desde.t) >= ReglasDeRuta.velocidadEnMarcha
        }
        var mueve: Bool
        var candidato = false
        if sensor == "quieto" {
            mueve = false
        } else if !ultima.q {
            mueve = enMarcha
        } else {
            let ancla = anclaDe(muestras)
            let radio = max(precision, ancla.pre ?? precision)
            let lejos = metrosEntre(ancla.lat, ancla.lon, punto.lat, punto.lon)
            let fuera = lejos > radio
            var esperando = 0
            var k = muestras.count - 1
            while k >= 0 && muestras[k].c { esperando += 1; k -= 1 }
            if sensor == "mueve" {
                candidato = enMarcha || fuera
                mueve = candidato
            } else {
                let rapido = velUtil.map { $0 > ReglasDeRuta.velocidadEnMarcha } ?? false
                candidato = enMarcha && (precision > ReglasDeRuta.precisionParaVelocidad ? lejos > radio + ReglasDeRuta.margenSinVelocidad : (fuera || rapido))
                mueve = candidato && (esperando + 1 >= ReglasDeRuta.puntosParaMoverse || (fuera && rapido && esperando >= 1))
            }
            if mueve && esperando > 0 {
                // Los que esperaban vuelven a su lugar real (y a su velocidad): no se pierde el arranque.
                for i in (muestras.count - esperando)..<muestras.count {
                    var x = previas[i]
                    let r = x.r ?? [x.lat, x.lon]
                    x.lat = r[0]; x.lon = r[1]
                    x.q = false; x.c = false; x.r = nil
                    if let vq = x.vq { x.vel = vq }
                    x.vq = nil
                    previas[i] = x
                }
            }
        }
        if mueve {
            m = firme(punto, segundo)
        } else {
            let ancla = ultima.q ? anclaDe(muestras) : ultima
            m = Muestra(t: segundo, lat: ancla.lat, lon: ancla.lon)
            m.alt = ancla.alt
            m.q = true
            m.r = [seis(punto.lat), seis(punto.lon)]
            if candidato { m.c = true }
        }
    } else {
        m = firme(punto, segundo)
    }
    if let fc = punto.fc { m.fc = redondeaJS(fc) }
    if trasPausa && ultima != nil { m.sp = true }
    if let v = velGps {
        let vel = dos(v)
        if m.q { m.vel = 0; m.vq = vel } else { m.vel = vel }
    }
    if !m.q, let rumbo = punto.rumbo, rumbo >= 0 { m.rumbo = redondeaJS(rumbo) }
    if precision >= 0 { m.pre = redondeaJS(precision) }
    previas.append(m)
    return previas
}

/// La distancia acumulada de cada muestra (`completaMuestras` sin `dist` del reloj): `nil` en las que no son un punto de la ruta.
public func distanciasDe(_ muestras: [Muestra]) -> [Double?] {
    var salida = [Double?](repeating: nil, count: muestras.count)
    var acumulada = 0.0
    var previo: Muestra?
    for (i, x) in muestras.enumerated() where esCoordenada(x.lat, x.lon) {
        if let p = previo {
            let d = distanciaEntre(p.lat, p.lon, x.lat, x.lon)
            let dt = max(x.t - p.t, 0.001)
            if d / dt < 100 { acumulada += d }
        }
        previo = x
        salida[i] = acumulada
    }
    return salida
}

/// Un kilómetro completo o el trozo final: `{ n, t0, dur, dist, ritmo }` (lo de `vueltasPorKm` que usa la carrera; el pulso y el desnivel, no).
public struct Vuelta: Equatable {
    public let n: Int
    public let t0: Double
    public let dur: Double
    public let dist: Double
    public let ritmo: Double?
}

/// `vueltasPorKm` de `metricas/calculos.js` (sin pulso ni desnivel).
public func vueltasPorKm(_ muestras: [Muestra], largo: Double = 1000) -> [Vuelta] {
    let ds = distanciasDe(muestras)
    var ts: [Double] = []
    var dd: [Double] = []
    for (i, d) in ds.enumerated() { if let d = d { ts.append(muestras[i].t); dd.append(d) } }
    guard ts.count >= 2 else { return [] }
    func tiempoEn(_ d: Double) -> Double {
        for i in 1..<dd.count where dd[i] >= d {
            return dd[i] == dd[i - 1] ? ts[i] : ts[i - 1] + ((d - dd[i - 1]) / (dd[i] - dd[i - 1])) * (ts[i] - ts[i - 1])
        }
        return ts[ts.count - 1]
    }
    let total = dd[dd.count - 1]
    var vueltas: [Vuelta] = []
    var n = 0
    while Double(n) * largo < total {
        let d0 = Double(n) * largo
        let d1 = min(Double(n + 1) * largo, total)
        if d1 - d0 < 200 { break }
        let t0 = tiempoEn(d0)
        let t1 = tiempoEn(d1)
        let dur = t1 - t0
        vueltas.append(Vuelta(n: n + 1, t0: redondeaJS(t0), dur: redondeaJS(dur), dist: redondeaJS(d1 - d0),
                              ritmo: dur > 0 && d1 - d0 > 0 ? redondeaJS((dur / (d1 - d0)) * 1000) : nil))
        n += 1
    }
    return vueltas
}

/// Lo que se ve mientras corre (`enVivo` de `ubicacion.js`).
public struct EnVivo: Equatable {
    public let distanciaM: Double
    public let ritmoSKm: Double?
    public let kms: [(n: Int, dur: Double)]
    public static func == (a: EnVivo, b: EnVivo) -> Bool {
        a.distanciaM == b.distanciaM && a.ritmoSKm == b.ritmoSKm && a.kms.map(\.n) == b.kms.map(\.n) && a.kms.map(\.dur) == b.kms.map(\.dur)
    }
}

private func mediana(_ xs: [Double]) -> Double {
    let o = xs.sorted()
    let k = o.count / 2
    return o.count % 2 == 1 ? o[k] : (o[k - 1] + o[k]) / 2
}

/// `ritmoHasta` de `ubicacion.js`, sobre los tiempos `t` y distancias `d` de las muestras con distancia.
private func ritmoHasta(_ t: [Double], _ d: [Double], _ j: Int, _ corte: Int, _ alArrancar: Bool) -> Double? {
    var i = j - 1
    while i >= corte {
        let dt = t[j] - t[i]
        if dt < ReglasDeRuta.ventanaRitmoS { i -= 1; continue }
        if dt > ReglasDeRuta.maximoVentanaRitmoS { return nil }
        let dd = d[j] - d[i]
        return dd >= ReglasDeRuta.minimoRitmoM ? (dt / dd) * 1000 : nil
    }
    if j <= corte { return nil }
    let dt = t[j] - t[corte]
    let dd = d[j] - d[corte]
    let minS = alArrancar ? ReglasDeRuta.ritmoAlArrancarS : ReglasDeRuta.ritmoTrasCorteS
    let minM = alArrancar ? ReglasDeRuta.ritmoAlArrancarM : ReglasDeRuta.ritmoTrasCorteM
    return dt >= minS && dd >= minM ? (dt / dd) * 1000 : nil
}

/// `enVivo(muestras, ahora, { parado })` de `ubicacion.js`. `conKms`: también los kilómetros completos (cuestan otra pasada; la pantalla no los usa).
public func enVivo(_ muestras: [Muestra], ahora: Double? = nil, parado: Bool = false, conKms: Bool = false) -> EnVivo {
    let ds = distanciasDe(muestras)
    var t: [Double] = []
    var d: [Double] = []
    var sp: [Bool] = []
    for (i, x) in ds.enumerated() { if let x = x { t.append(muestras[i].t); d.append(x); sp.append(muestras[i].sp) } }
    guard t.count >= 2 else { return EnVivo(distanciaM: 0, ritmoSKm: nil, kms: []) }
    var corte = 0
    var i = t.count - 1
    while i > 0 {
        if sp[i] || t[i] - t[i - 1] > ReglasDeRuta.huecoRitmoS { corte = i; break }
        i -= 1
    }
    var calculos: [Double?] = []
    var j = max(corte, t.count - ReglasDeRuta.calculosParaSuavizar)
    while j < t.count { calculos.append(ritmoHasta(t, d, j, corte, corte == 0)); j += 1 }
    let validos = calculos.compactMap { $0 }
    let sinPuntos = ahora.map { $0 - t[t.count - 1] > ReglasDeRuta.sinPuntosRitmoS } ?? false
    let ritmo: Double? = !parado && !sinPuntos && validos.count * 2 > calculos.count ? redondeaJS(mediana(validos)) : nil
    let kms = conKms ? vueltasPorKm(muestras).filter { $0.dist >= 990 }.map { (n: $0.n, dur: $0.dur) } : []
    return EnVivo(distanciaM: redondeaJS(d[d.count - 1]), ritmoSKm: ritmo, kms: kms)
}

/// `textoDeRitmo` de `ubicacion.js`: «5:32» de segundos por km.
public func textoDeRitmo(_ sKm: Double?) -> String {
    guard let s = sKm, s > 0, s < 3600 else { return "—" }
    let seg = Int(redondeaJS(s.truncatingRemainder(dividingBy: 60)))
    return "\(Int((s / 60).rounded(.down))):\(seg < 10 ? "0" : "")\(seg)"
}
