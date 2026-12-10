import Foundation

/* EL CRONÓMETRO Y LA PAUSA AUTOMÁTICA: copia de `src/lib/entrenoLibre.js` (`pausa`, `reanuda`, `segundosDe`, `decideMarcha`, `decidePausaAutomatica`).
   Las reglas y sus porqués están allá. Horas: el cronómetro en ms; las lecturas y `decideMarcha` en segundos (como en JS). */

/// Dónde estaba al pausar sola (`lugarDePausa`).
public struct Lugar: Equatable, Codable {
    public var lat: Double
    public var lon: Double
    public var t: Double?
}

/// El cronómetro de la carrera: `{ deporte, inicio, pausadoEn, pausas, automatica?, lugarDePausa?, gps?, desplazamiento?, actividad? }`.
public struct Cronometro: Equatable, Codable {
    public var deporte: String
    public var inicio: Double
    public var pausadoEn: Double?
    public var pausas: Double
    public var automatica = false
    public var lugarDePausa: Lugar?
    public var gps = false
    public var desplazamiento: String?
    /// El id de la actividad que eligió (bici y patines pausan con la velocidad del iPhone).
    public var actividadId: String?

    /// `cronometroNuevo(deporte, ahora)`.
    public init(deporte: String, inicio: Double) { self.deporte = deporte; self.inicio = inicio; self.pausas = 0 }

    public var estaPausado: Bool { pausadoEn != nil }

    /// `pausa(c, ahora, { automatica, lugar })`.
    public func pausa(_ ahora: Double, automatica: Bool = false, lugar: Lugar? = nil) -> Cronometro {
        if estaPausado { return self }
        var c = self
        c.pausadoEn = ahora
        if automatica { c.automatica = true }
        if automatica, let l = lugar { c.lugarDePausa = l }
        return c
    }

    /// `reanuda(c, ahora)`.
    public func reanuda(_ ahora: Double) -> Cronometro {
        guard let p = pausadoEn else { return self }
        var c = self
        c.automatica = false
        c.lugarDePausa = nil
        c.pausadoEn = nil
        c.pausas = pausas + max(0, ahora - p)
        return c
    }

    /// `segundosDe(c, ahora)`.
    public func segundos(_ ahora: Double) -> Double {
        let hasta = pausadoEn ?? ahora
        return max(0, ((hasta - inicio - pausas) / 1000).rounded(.down))
    }

    /// `familiaDe` de `pasoDeCarrera.js`: la de su actividad o, sin ella, la del deporte (`familiaDelDeporte`).
    public var familia: String? { desplazamiento ?? familiaDelDeporte(deporte) }
    /// `pausaConVelocidad(c)`.
    public var pausaConVelocidad: Bool { ["bici", "patines"].contains(actividadId ?? (deporte == "bici" ? "bici" : "")) }
    /// `sinPausaAutomatica(c)`: nadar solo se pausa a mano.
    public var sinPausaAutomatica: Bool { deporte == "natacion" }
}

/// `familiaDelDeporte(deporte)`.
public func familiaDelDeporte(_ deporte: String) -> String? {
    ["correr", "caminar", "senderismo"].contains(deporte) ? "pie" : deporte == "bici" ? "ruedas" : nil
}

/// Una lectura del GPS para la pausa automática: `{ t (s), vel?, pre?, lat, lon }`.
public struct Lectura: Equatable, Codable {
    public var t: Double
    public var vel: Double?
    public var pre: Double?
    public var lat: Double
    public var lon: Double
}

public enum ReglasDePausa {
    public static let umbrales: [String: (pausa: Double, reanuda: Double)] = ["pie": (0.6, 1.0), "ruedas": (1.0, 2.0)]
    public static let velocidadParaPausarSobreRuedas = 1.5
    static let sinReboteParaPausarS = 1.5
    static let reboteParaReanudarS = 1.0
    static let reboteSinGpsS = 3.0
    static let lentoParaPausarS = 3.0
    static let lentoConVelocidadS = 2.0
    static let rapidoParaReanudarS = 2.0
    static let sinPausarDespuesDeReanudarS = 8.0
    static let sinReanudarDespuesDePausarS = 3.0
    static let sinSenalS = 5.0
    static let gpsBuenoS = 10.0
    static let huecoMaximoS = 2.0
    static let ventanaS = 5.0
    static let avanceAPie = 0.6
    public static let avanceClaro = 1.5
    static let avanceClaroParaSeguirS = 3.0
    public static let avanceClaroRecto = 0.8
    public static let pasosParejos = 2.0
    public static let lejosDeLaPausaM = 10.0
    public static let avanceClaroParaReanudarS = 3.0
    static let sinReboteParaParadoS = 3.0
    static let errorBueno = 20.0
    static let errorQueSirve = 30.0
}

@inline(__always) private func metros(_ a: Lectura, _ b: Lectura) -> Double { metrosEntre(a.lat, a.lon, b.lat, b.lon) }
@inline(__always) private func conLugar(_ x: Lectura) -> Bool { x.pre != nil }
@inline(__always) private func buena(_ x: Lectura) -> Bool { x.pre.map { $0 <= ReglasDePausa.errorBueno } ?? false }

private func velocidadDe5s(_ lista: [Lectura], _ i: Int) -> Double? {
    let x = lista[i]
    var k = i - 1
    while k >= 0 {
        let dt = x.t - lista[k].t
        if dt >= ReglasDePausa.ventanaS { return dt <= ReglasDePausa.ventanaS + 3 ? metros(lista[k], x) / dt : nil }
        k -= 1
    }
    return nil
}

private func racha(_ lista: [Lectura], _ cumple: (Int) -> Bool) -> Double? {
    var desde: Double?
    var i = lista.count - 1
    while i >= 0 {
        if !cumple(i) { break }
        if let d = desde, d - lista[i].t > ReglasDePausa.huecoMaximoS { break }
        desde = lista[i].t
        i -= 1
    }
    return desde
}

private func avanzaAPie(_ lecturas: [Lectura], _ ahoraS: Double) -> Bool {
    let buenas = lecturas.filter(buena)
    guard let ultima = buenas.last, ahoraS - ultima.t <= ReglasDePausa.huecoMaximoS else { return false }
    let ventana = buenas.filter { ultima.t - $0.t < ReglasDePausa.ventanaS }
    guard ventana.count > 1 else { return false }
    var pasos: [Double] = []
    for i in 1..<ventana.count { pasos.append(metros(ventana[i - 1], ventana[i]) / max(1, ventana[i].t - ventana[i - 1].t)) }
    pasos.sort()
    return Double(pasos.count) >= ReglasDePausa.ventanaS - 1 && pasos[pasos.count / 2] >= ReglasDePausa.avanceAPie
}

private func avanceClaroDesde(_ lecturas: [Lectura], _ ahoraS: Double) -> Double? {
    let buenas = lecturas.filter(buena)
    guard let ultima = buenas.last, ahoraS - ultima.t <= ReglasDePausa.huecoMaximoS else { return nil }
    var desde: Double?
    var i = buenas.count - 1
    while i > 0 {
        let dt = buenas[i].t - buenas[i - 1].t
        if dt <= 0 || dt > ReglasDePausa.huecoMaximoS || metros(buenas[i - 1], buenas[i]) / dt < ReglasDePausa.avanceClaro { break }
        desde = buenas[i - 1].t
        i -= 1
    }
    guard let d = desde else { return nil }
    let i0 = buenas.firstIndex { $0.t >= d && ultima.t - $0.t <= ReglasDePausa.avanceClaroParaReanudarS + 0.01 }
    let ventana = i0.map { Array(buenas[$0...]) } ?? Array(buenas.suffix(2))
    let dt = ultima.t - ventana[0].t
    let neto = metros(ventana[0], ultima)
    var camino = 0.0
    for k in 1..<max(1, ventana.count) { camino += metros(ventana[k - 1], ventana[k]) }
    let (px0, py0) = plano(ventana[0].lat, ventana[0].lon, ultima.lat, ultima.lon)
    let divisor = neto != 0 ? neto : 1
    let ex = px0 / divisor
    let ey = py0 / divisor
    var avances: [Double] = []
    for k in 1..<max(1, ventana.count) {
        let (px, py) = plano(ventana[k - 1].lat, ventana[k - 1].lon, ventana[k].lat, ventana[k].lon)
        avances.append((px * ex + py * ey) / max(1e-6, ventana[k].t - ventana[k - 1].t))
    }
    let adelante = avances.allSatisfy { $0 >= ReglasDePausa.avanceClaro }
    // `Math.max()` de nada es −∞ y `Math.min()` es +∞: sin pasos, «parejos» es verdad.
    let parejos = (avances.max() ?? -.infinity) <= ReglasDePausa.pasosParejos * (avances.min() ?? .infinity)
    return dt > 0 && neto / dt >= ReglasDePausa.avanceClaro && neto >= ReglasDePausa.avanceClaroRecto * camino && adelante && parejos ? d : nil
}

private func lejosDe(_ lugar: Lugar?, _ lecturas: [Lectura]) -> Bool {
    let buenas = lecturas.filter(buena)
    guard let lugar = lugar, let ultima = buenas.last else { return false }
    let l = Lectura(t: lugar.t ?? 0, vel: nil, pre: 0, lat: lugar.lat, lon: lugar.lon)
    if metros(l, ultima) < ReglasDePausa.lejosDeLaPausaM { return false }
    let ventana = buenas.filter { ultima.t - $0.t <= ReglasDePausa.avanceClaroParaReanudarS + 0.01 }
    for k in 1..<max(1, ventana.count) where !(metros(l, ventana[k]) > metros(l, ventana[k - 1])) { return false }
    let antes = buenas.filter { ultima.t - $0.t > ReglasDePausa.avanceClaroParaReanudarS + 0.01 }
    let enPausa = antes.filter { lugar.t == nil || $0.t >= lugar.t! }
    let nube = enPausa.count >= 3 ? enPausa : antes
    if nube.count < 3 { return false }
    var sLat = 0.0
    var sLon = 0.0
    for x in nube { sLat += x.lat }
    for x in nube { sLon += x.lon }
    let centro = Lectura(t: 0, vel: nil, pre: 0, lat: sLat / Double(nube.count), lon: sLon / Double(nube.count))
    let radio = nube.map { metros(centro, $0) }.max() ?? 0
    return metros(centro, ultima) >= radio + ReglasDePausa.lejosDeLaPausaM
}

/// `{ desde (s), motivo }`.
public struct Cambio: Equatable, Codable {
    public var desde: Double
    public var motivo: String
}

/// Lo que devuelve `decideMarcha`: `{ quieto, mueve, parado, metros }`.
public struct LecturaDeMarcha: Equatable {
    public var quieto: Cambio?
    public var mueve: Cambio?
    public var parado: Bool
    public var metros: String?
}

/// `decideMarcha(familia, senal, lecturas, ahoraS, { conVelocidad, lugarDePausa })`. `nil` = la familia no tiene reglas (en JS, todo `null`).
public func decideMarcha(_ familia: String, _ senal: Senales?, _ lecturas: [Lectura], _ ahoraS: Double, conVelocidad: Bool = false, lugarDePausa: Lugar? = nil) -> LecturaDeMarcha {
    guard let u = ReglasDePausa.umbrales[familia] else { return LecturaDeMarcha(quieto: nil, mueve: nil, parado: false, metros: nil) }
    let s = { (ms: Double) in ms / 1000 }
    if familia == "pie", let senal = senal, senal.reboteVivo {
        let sin = senal.sinReboteDesde.map { ahoraS - s($0) } ?? 0
        let con = senal.reboteDesde.map { ahoraS - s($0) } ?? 0
        let claroDesde = avanceClaroDesde(lecturas, ahoraS)
        let claro = claroDesde.map { ahoraS - $0 >= ReglasDePausa.avanceClaroParaSeguirS } ?? false
        let primera = lecturas.first(where: buena)
        let arrancando = claroDesde != nil && claroDesde == primera?.t
        let quieto: Cambio? = sin >= ReglasDePausa.sinReboteParaPausarS && !claro && !arrancando ? Cambio(desde: s(senal.sinReboteDesde!), motivo: "sin-rebote") : nil
        let gpsBueno = lecturas.contains { buena($0) && ahoraS - $0.t <= ReglasDePausa.gpsBuenoS }
        var mueve: Cambio?
        if senal.rebota && gpsBueno && con >= ReglasDePausa.reboteParaReanudarS && avanzaAPie(lecturas, ahoraS) { mueve = Cambio(desde: s(senal.reboteDesde!), motivo: "rebote+avance") }
        if senal.rebota && !gpsBueno && con >= ReglasDePausa.reboteSinGpsS { mueve = Cambio(desde: s(senal.reboteDesde!), motivo: "sin-gps") }
        if mueve == nil, let cd = claroDesde, ahoraS - cd >= ReglasDePausa.avanceClaroParaReanudarS, lejosDe(lugarDePausa, lecturas) {
            mueve = Cambio(desde: ahoraS, motivo: "avance-gps")
        }
        let parado = sin >= ReglasDePausa.sinReboteParaParadoS && !claro
        return LecturaDeMarcha(quieto: quieto, mueve: mueve, parado: parado, metros: claro ? "mueve" : !senal.rebota ? "quieto" : (mueve != nil ? "mueve" : nil))
    }
    let lista = lecturas.filter { $0.pre.map { $0 <= ReglasDePausa.errorQueSirve } ?? false }
    guard let ultima = lista.last, ahoraS - ultima.t <= ReglasDePausa.sinSenalS else { return LecturaDeMarcha(quieto: nil, mueve: nil, parado: false, metros: nil) }
    let v5 = lista.indices.map { velocidadDe5s(lista, $0) }
    let conVel = { (i: Int) -> Bool in
        conVelocidad && familia == "ruedas" && lista[i].pre! <= ReglasDePausa.errorBueno && (lista[i].vel.map { $0 >= 0 } ?? false)
    }
    let lento = racha(lista) { i in conVel(i) ? lista[i].vel! < ReglasDePausa.velocidadParaPausarSobreRuedas : (v5[i].map { $0 < u.pausa } ?? false) }
    let rapido = racha(lista) { i in (conVel(i) && lista[i].vel! > u.reanuda) || (v5[i].map { $0 > u.reanuda } ?? false) }
    let soloVel = lento != nil && lista.indices.allSatisfy { lista[$0].t < lento! || conVel($0) }
    let necesita = soloVel ? ReglasDePausa.lentoConVelocidadS : ReglasDePausa.lentoParaPausarS
    let quieto: Cambio? = lento.map { ultima.t - $0 >= necesita } ?? false && !(senal?.enBici ?? false) ? Cambio(desde: lento!, motivo: "gps-lento") : nil
    let mueve: Cambio? = rapido.map { ultima.t - $0 >= ReglasDePausa.rapidoParaReanudarS } ?? false ? Cambio(desde: rapido!, motivo: "gps-rapido") : nil
    return LecturaDeMarcha(quieto: quieto, mueve: mueve, parado: false, metros: nil)
}

/// `{ accion: 'pausa' | 'reanuda', desde, motivo }`.
public struct DecisionDePausa: Equatable {
    public var accion: String
    public var desde: Double
    public var motivo: String
}

/// `decidePausaAutomatica(estado, marcha, ahoraS, { reanudadoEnS, pausadoEnS })`.
public func decidePausaAutomatica(_ estado: String?, _ marcha: LecturaDeMarcha?, _ ahoraS: Double, reanudadoEnS: Double? = nil, pausadoEnS: Double? = nil) -> DecisionDePausa? {
    guard let m = marcha else { return nil }
    if estado == "corriendo" {
        guard let q = m.quieto else { return nil }
        if let r = reanudadoEnS, ahoraS - r < ReglasDePausa.sinPausarDespuesDeReanudarS { return nil }
        return DecisionDePausa(accion: "pausa", desde: q.desde, motivo: q.motivo)
    }
    if estado == "pausa" {
        guard let mv = m.mueve else { return nil }
        if let p = pausadoEnS, ahoraS - p < ReglasDePausa.sinReanudarDespuesDePausarS { return nil }
        return DecisionDePausa(accion: "reanuda", desde: mv.desde, motivo: mv.motivo)
    }
    return nil
}
