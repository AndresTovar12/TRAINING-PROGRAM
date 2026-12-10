import Foundation

/* UN PUNTO DEL GPS EN LA CARRERA: copia de `src/lib/pasoDeCarrera.js` (`carreraNueva`, `pasoDeCarrera`). Lo que hace la carrera con cada punto (o con cada
   aviso de rebote, sin punto): primero la pausa automática y, si no está en pausa, el punto a la ruta. Horas en ms. */

/// Un cambio de marcha (para la traza): `{ a: 'quieto' | 'en-marcha', motivo }`.
public struct Marcha: Equatable, Codable {
    public var a: String
    public var motivo: String
}

/// El estado de la carrera entre punto y punto (`carreraNueva` + lo que devuelve `pasoDeCarrera`).
public struct EstadoDeCarrera: Equatable, Codable {
    public var cronometro: Cronometro
    public var muestras: [Muestra]
    public var lecturas: [Lectura] = []
    public var metros = 0.0
    public var arranque: Double
    public var reanudadoEn: Double?
    public var pausadoEn: Double?
    public var pausasAlUltimo: Double?
    /// Lo del último paso (no se guarda: es de ese momento).
    public var accion: String?
    public var marcha: Marcha?
    public var v: String?
    public var parado = false

    enum CodingKeys: String, CodingKey { case cronometro, muestras, lecturas, metros, arranque, reanudadoEn, pausadoEn, pausasAlUltimo, parado }

    /// `carreraNueva(cronometro, muestras)`.
    public init(cronometro: Cronometro, muestras: [Muestra] = []) {
        self.cronometro = cronometro
        self.muestras = muestras
        self.arranque = cronometro.inicio
        self.pausasAlUltimo = cronometro.pausas
    }
}

private let recuerdaS = 15.0

/// `pasoDeCarrera(e, punto, ahoraMs, { sensor, pausaAutomatica })`.
public func pasoDeCarrera(_ e: EstadoDeCarrera, _ punto: Punto?, _ ahoraMs: Double, sensor: Sensor? = nil, pausaAutomatica: Bool = true) -> EstadoDeCarrera {
    var n = e
    n.accion = nil; n.marcha = nil; n.v = nil; n.parado = false
    var c = e.cronometro
    let ahoraS = ahoraMs / 1000
    if let p = punto {
        n.lecturas = e.lecturas.filter { ahoraS - $0.t <= recuerdaS } + [Lectura(t: ahoraS, vel: p.vel, pre: p.precision, lat: p.lat, lon: p.lon)]
    }
    let lee: LecturaDeMarcha? = c.familia != nil && !c.sinPausaAutomatica
        ? decideMarcha(c.familia!, sensor?.senales(ahoraMs), n.lecturas, ahoraS, conVelocidad: c.pausaConVelocidad, lugarDePausa: c.lugarDePausa)
        : nil
    n.parado = lee?.parado ?? false
    let m = pausaAutomatica ? lee : nil
    n.v = m?.metros
    if let m = m {
        let estado: String? = c.pausadoEn == nil ? "corriendo" : (c.automatica ? "pausa" : nil)
        let d = estado != nil
            ? decidePausaAutomatica(estado, m, ahoraS, reanudadoEnS: e.reanudadoEn.map { $0 / 1000 }, pausadoEnS: e.pausadoEn.map { $0 / 1000 })
            : nil
        if let d = d, d.accion == "pausa" {
            var desde = min(ahoraMs, max(redondeaJS(d.desde * 1000), e.arranque, c.inicio))
            let tope = c.pausa(desde).segundos(ahoraMs)
            var corta = e.muestras.count
            while corta > 0 && e.muestras[corta - 1].t > tope && e.muestras[corta - 1].q { corta -= 1 }
            if corta > 0, e.muestras[corta - 1].t > tope {
                desde = min(ahoraMs, c.inicio + c.pausas + e.muestras[corta - 1].t * 1000)
            }
            let ultimaBuena = n.lecturas.last { $0.pre.map { $0 <= 20 } ?? false }
            c = c.pausa(desde, automatica: true, lugar: ultimaBuena.map { Lugar(lat: $0.lat, lon: $0.lon, t: $0.t) })
            n.cronometro = c
            if corta != e.muestras.count { n.muestras = Array(e.muestras[0..<corta]) }
            n.pausadoEn = ahoraMs
            n.accion = "pausa"
            n.marcha = Marcha(a: "quieto", motivo: d.motivo)
            return n
        }
        if let d = d, d.accion == "reanuda" {
            c = c.reanuda(min(ahoraMs, max(redondeaJS(d.desde * 1000), c.pausadoEn!)))
            n.arranque = ahoraMs
            n.reanudadoEn = ahoraMs
            n.accion = "reanuda"
            n.marcha = Marcha(a: "en-marcha", motivo: d.motivo)
        }
    }
    n.cronometro = c
    guard c.pausadoEn == nil, let p = punto else { return n }
    let trasPausa = e.pausasAlUltimo != nil && c.pausas != e.pausasAlUltimo
    if let nuevas = agregaPunto(e.muestras, p, c.segundos(ahoraMs), sensor: n.v, trasPausa: trasPausa) {
        if let a = e.muestras.last, let b = nuevas.last { n.metros += metrosEntre(a.lat, a.lon, b.lat, b.lon) }
        n.muestras = nuevas
        n.pausasAlUltimo = c.pausas
    }
    return n
}

public extension EstadoDeCarrera {
    /// `enVivo` con lo de ahora: la distancia, el ritmo de ahora (o nada) y los segundos sin pausas.
    func enVivoAhora(_ ahoraMs: Double) -> EnVivo {
        enVivo(muestras, ahora: cronometro.segundos(ahoraMs), parado: parado)
    }
}
