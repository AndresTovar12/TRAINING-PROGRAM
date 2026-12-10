import Foundation

/* EL SENSOR DE MOVIMIENTO, LO PURO: copia de `src/lib/sensorDeMovimiento.js` (las reglas del rebote y sus porqués están allá). Horas en milisegundos. */

public enum ReglasDelSensor {
    public static let reboteMinimo = 0.12
    static let reboteVigenteMs = 2000.0
    static let reboteVivoMs = 2500.0
    static let recuerdaMs = 15000.0
}

public struct Rebote: Equatable, Codable {
    public var en: Double
    public var valor: Double
}

public struct ActividadDelSensor: Equatable, Codable {
    public var estado: String
    public var confianza: Double
    public var en: Double
}

public struct Sensor: Equatable, Codable {
    public var desde: Double
    public var hayActividad = false
    public var hayPasos = false
    public var hayRebote = false
    public var permiso: String?
    public var vivo = false
    public var actividad: ActividadDelSensor?
    public var pasos = 0.0
    public var rebotes: [Rebote] = []

    /// `sensorNuevo(ahoraMs)`.
    public init(desde: Double) { self.desde = desde }

    /// `conInicio(s, r)`: `r.permiso ?? s.permiso`.
    public func conInicio(actividad: Bool, pasos: Bool, hayRebote: Bool, permiso: String?) -> Sensor {
        var s = self
        s.hayActividad = actividad; s.hayPasos = pasos; s.hayRebote = hayRebote
        s.permiso = permiso ?? self.permiso
        s.vivo = self.vivo || permiso == "si"
        return s
    }

    /// `conPermiso(s, { permiso })`.
    public func conPermiso(_ permiso: String?) -> Sensor {
        var s = self
        s.permiso = permiso
        if permiso == "si" { s.vivo = true } else if permiso == "negado" || permiso == "restringido" { s.vivo = false }
        return s
    }

    /// `sinPasos(s)`.
    public func sinPasos() -> Sensor { var s = self; s.hayPasos = false; return s }

    /// `conActividad(s, { estado, confianza, en }, ahoraMs)`. `en`: nil si no vino un número (en JS, `Number(en)` no finito o 0).
    public func conActividad(estado: String?, confianza: Double?, en: Double?, ahoraMs: Double) -> Sensor {
        var s = self
        let igual = self.actividad != nil && self.actividad?.estado == estado
        let desde = (en.map { $0.isFinite && $0 > 0 } ?? false) ? min(en!, ahoraMs) : ahoraMs
        s.vivo = !(permiso == "negado" || permiso == "restringido")
        let c = confianza.flatMap { $0.isFinite ? $0 : nil } ?? 0
        s.actividad = ActividadDelSensor(estado: estado ?? "", confianza: c, en: igual ? self.actividad!.en : desde)
        return s
    }

    /// `conPasos(s, { pasos })`.
    public func conPasos(_ pasos: Double?) -> Sensor {
        var s = self
        let p = pasos.flatMap { $0.isFinite ? $0 : nil } ?? 0
        s.pasos = max(p, self.pasos)
        return s
    }

    /// `conRebote(s, { en, valor }, ahoraMs)`. `valor` nil (no es número) no cambia nada.
    public func conRebote(en: Double?, valor: Double?, ahoraMs: Double) -> Sensor {
        let hora = (en.map { $0.isFinite && $0 > 0 } ?? false) ? min(en!, ahoraMs) : ahoraMs
        guard let v = valor, v.isFinite, v >= 0 else { return self }
        var s = self
        s.hayRebote = true
        s.rebotes = self.rebotes.filter { hora - $0.en <= ReglasDelSensor.recuerdaMs } + [Rebote(en: hora, valor: v)]
        return s
    }

    private func rachaDeRebote(_ ahoraMs: Double) -> (arriba: Bool, desde: Double, fresco: Bool)? {
        guard let ultimo = rebotes.last, ahoraMs - ultimo.en <= ReglasDelSensor.reboteVivoMs else { return nil }
        let arriba = ultimo.valor >= ReglasDelSensor.reboteMinimo
        var desde = ultimo.en
        for x in rebotes.reversed() {
            if (x.valor >= ReglasDelSensor.reboteMinimo) != arriba || desde - x.en > ReglasDelSensor.reboteVivoMs { break }
            desde = x.en
        }
        return (arriba, desde - 1000, ahoraMs - ultimo.en < ReglasDelSensor.reboteVigenteMs)
    }

    /// `sinRebote(s, ahoraMs)`.
    public func sinRebote(_ ahoraMs: Double) -> Double? {
        guard let r = rachaDeRebote(ahoraMs) else { return nil }
        return r.arriba ? 0 : (ahoraMs - r.desde) / 1000
    }

    /// `senales(s, ahoraMs)`.
    public func senales(_ ahoraMs: Double) -> Senales? {
        let r = rachaDeRebote(ahoraMs)
        let enBici = vivo && actividad?.estado == "bici" && (actividad?.confianza ?? 0) >= 1
        if r == nil && !vivo { return nil }
        return Senales(
            reboteVivo: r != nil,
            rebota: r.map { $0.arriba && $0.fresco } ?? false,
            reboteDesde: (r?.arriba ?? false) ? r!.desde : nil,
            sinReboteDesde: r.map { !$0.arriba } ?? false ? r!.desde : nil,
            enBici: enBici
        )
    }
}

/// Lo que dice el sensor ahora (`senales`). Horas en ms.
public struct Senales: Equatable {
    public var reboteVivo: Bool
    public var rebota: Bool
    public var reboteDesde: Double?
    public var sinReboteDesde: Double?
    public var enBici: Bool
}
