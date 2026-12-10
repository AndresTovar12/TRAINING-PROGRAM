import Foundation

/* LOS NÚMEROS, IGUAL QUE EN JS. El motor de Swift tiene que dar EXACTAMENTE lo mismo que el de la página (`scripts/prueba-motor-swift.mjs` lo revisa con las
   trazas). Dos cosas cambian entre los dos lenguajes y aquí se igualan:
   · Redondear: `Math.round` de JS manda los empates (x.5) hacia arriba, también en negativos (−2.5 → −2). El `rounded()` de Swift los aleja del cero (−2.5 → −3).
   · El orden de las operaciones: cada fórmula se escribe en el mismo orden que en JS (con decimales, a + b + c no siempre es a + (b + c)). */

/// `Math.round` de JS: el entero más cercano; los empates, hacia +∞.
@inline(__always) public func redondeaJS(_ x: Double) -> Double {
    guard x.isFinite else { return x }
    let piso = x.rounded(.down)
    return x - piso >= 0.5 ? piso + 1 : piso
}

/// `Math.round(v * 1e6) / 1e6`: seis decimales (las coordenadas que se guardan).
@inline(__always) func seis(_ v: Double) -> Double { redondeaJS(v * 1e6) / 1e6 }

/// `Math.round(v * 10) / 10`.
@inline(__always) func uno(_ v: Double) -> Double { redondeaJS(v * 10) / 10 }

/// `Math.round(v * 100) / 100`.
@inline(__always) func dos(_ v: Double) -> Double { redondeaJS(v * 100) / 100 }

private let rad = Double.pi / 180

/// Metros entre dos puntos en línea recta (`metrosEntrePuntos` de `ubicacion.js`, también `metros` de `entrenoLibre.js`: son la misma fórmula).
@inline(__always) public func metrosEntre(_ aLat: Double, _ aLon: Double, _ bLat: Double, _ bLon: Double) -> Double {
    let x = (bLon - aLon) * rad * cos(((aLat + bLat) / 2) * rad)
    let y = (bLat - aLat) * rad
    return (x * x + y * y).squareRoot() * 6371000
}

/// De `a` a `b` en metros, hacia el este y hacia el norte (`plano` de `entrenoLibre.js`).
@inline(__always) func plano(_ aLat: Double, _ aLon: Double, _ bLat: Double, _ bLon: Double) -> (Double, Double) {
    ((bLon - aLon) * rad * cos(((aLat + bLat) / 2) * rad) * 6371000, (bLat - aLat) * rad * 6371000)
}

private let radioTierra = 6371008.8

/// Metros entre dos puntos de la Tierra con haversine (`distanciaEntre` de `metricas/calculos.js`).
@inline(__always) func distanciaEntre(_ lat1: Double, _ lon1: Double, _ lat2: Double, _ lon2: Double) -> Double {
    let dLat = (lat2 - lat1) * rad
    let dLon = (lon2 - lon1) * rad
    let s1 = sin(dLat / 2)
    let s2 = sin(dLon / 2)
    let a = s1 * s1 + cos(lat1 * rad) * cos(lat2 * rad) * (s2 * s2)
    return 2 * radioTierra * asin(min(1, a.squareRoot()))
}

/// `esCoordenada` de `metricas/calculos.js`.
@inline(__always) func esCoordenada(_ lat: Double, _ lon: Double) -> Bool {
    abs(lat) <= 90 && abs(lon) <= 180 && !(lat == 0 && lon == 0)
}
