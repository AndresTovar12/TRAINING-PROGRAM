import Foundation
import ActivityKit

/* LA CARRERA FUERA DE LA APP, DESDE SWIFT (Entrega 2, 10 dic 2026): la pantalla bloqueada (Live Activity) y el Apple Watch. Lo mismo que mandaba la página
   (`muestraEnPantallaBloqueada` y `enviaAlReloj` en `PantallaDeCarrera.jsx`), pero desde `CarreraEnVivo`: así se actualiza aunque la página duerma.
   Solo se manda si algo cambió (como `lib/pantallaBloqueada.js` y `lib/relojApple.js`). */

/// La tarjeta de la carrera (los mismos campos que arma la página).
struct DatosDeLaTarjeta: Equatable {
    var nombre: String
    var titulo: String
    var detalle: String
    var tipo: String
    var distancia: String
    var ritmo: String
    var etiquetaRitmo: String
    var simbolo: String
    var pulso: Int?
    /// Corriendo: la hora de inicio fija (inicio + pausas); el reloj de la tarjeta cuenta solo.
    var inicioMs: Double?
    /// En pausa: el tiempo que lleva (fijo).
    var transcurridoS: Double?
}

enum PantallaBloqueadaDeCarrera {
    private static var viva = false
    private static var ultima: DatosDeLaTarjeta?
    /// Una tras otra: dos pedidos seguidos no crean dos tarjetas.
    private static var fila: Task<Void, Never>?

    static func muestra(_ d: DatosDeLaTarjeta) {
        guard d != ultima else { return }
        ultima = d
        guard #available(iOS 16.2, *) else { return }
        let e = EntrenoAtributos.ContentState(
            titulo: d.titulo, detalle: d.detalle, tipo: d.tipo, finMs: nil, inicioMs: d.inicioMs, distancia: d.distancia, ritmo: d.ritmo,
            pulso: d.pulso, simbolo: d.simbolo, etiquetaRitmo: d.etiquetaRitmo, transcurridoS: d.transcurridoS
        )
        let contenido = ActivityContent(state: e, staleDate: TarjetaNativa.vence(e))
        let nombre = d.nombre
        let antes = fila
        fila = Task {
            await antes?.value
            if !viva {
                guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
                // Una sola a la vez: si quedó una de antes, se cierra.
                for vieja in Activity<EntrenoAtributos>.activities { await vieja.end(nil, dismissalPolicy: .immediate) }
                do {
                    _ = try Activity<EntrenoAtributos>.request(attributes: EntrenoAtributos(nombre: nombre), content: contenido, pushType: nil)
                    viva = true
                } catch {
                    // Desde el fondo iOS no deja crearla: se vuelve a intentar en la siguiente publicación.
                    viva = false
                    ultima = nil
                }
            } else {
                let vivas = Activity<EntrenoAtributos>.activities
                for a in vivas { await a.update(contenido) }
                viva = !vivas.isEmpty
                if vivas.isEmpty { ultima = nil }
            }
        }
    }

    static func quita() {
        ultima = nil
        guard #available(iOS 16.2, *) else { viva = false; return }
        let antes = fila
        fila = Task {
            await antes?.value
            for a in Activity<EntrenoAtributos>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            viva = false
        }
    }
}

enum RelojDeCarrera {
    private static var ultima: DatosDeLaTarjeta?

    /// Lo que se ve en el reloj (`enviaAlReloj`): título, detalle, tipo, deporte y, corriendo, la hora de inicio. El pulso no se le regresa.
    static func manda(_ d: DatosDeLaTarjeta, deporte: String) {
        var sinPulso = d
        sinPulso.pulso = nil
        guard sinPulso != ultima else { return }
        ultima = sinPulso
        var datos: [String: Any] = ["orden": "estado", "titulo": d.titulo, "detalle": d.detalle, "tipo": d.tipo, "deporte": deporte]
        if let i = d.inicioMs { datos["inicioMs"] = i }
        ReceptorDelReloj.compartido.mandaGuiado(datos)
        ReceptorDelReloj.compartido.abreLaAppDelReloj(deporte: deporte)
    }

    /// El reloj deja de medir y guarda el entreno en Apple Salud. `true` si el reloj sí estaba acompañando la carrera.
    @discardableResult
    static func termina() -> Bool {
        guard ultima != nil else { return false }
        ultima = nil
        ReceptorDelReloj.compartido.relojAbierto = false
        ReceptorDelReloj.compartido.mandaGuiado(["orden": "fin"])
        return true
    }
}
