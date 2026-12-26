import SwiftUI
import UIKit
import notify
import ActivityKit

/// Una app de mentira que solo pone la tarjeta del entreno, para grabarla en un iPhone simulado.
@main
struct Prueba: App {
    @State private var texto = "…"
    var body: some Scene {
        WindowGroup {
            Text(texto).task {
                struct Caso: Decodable { var primera: EntrenoAtributos.ContentState }
                let datos = try! Data(contentsOf: Bundle.main.url(forResource: "caso", withExtension: "json")!)
                let todo = try! JSONSerialization.jsonObject(with: datos) as! [String: Any]
                let caso = try! JSONDecoder().decode(Caso.self, from: datos)
                for a in Activity<EntrenoAtributos>.activities { await a.end(nil, dismissalPolicy: .immediate) }
                TarjetaNativa.guardaCola(try! JSONSerialization.data(withJSONObject: todo["cola"]!), inicioMs: Date().timeIntervalSince1970 * 1000 - 600_000, sesion: "s1")
                do {
                    _ = try Activity.request(attributes: EntrenoAtributos(nombre: "Fuerza"), content: ActivityContent(state: caso.primera, staleDate: nil))
                    texto = "lista"
                } catch { texto = "error \(error)" }
                if ProcessInfo.processInfo.environment["SOLA"] == "1" {
                    // Sin toques: el mismo código que corre el botón. Avanza cuando la prueba ya ve la tarjeta y lo pide.
                    let tarea = UIApplication.shared.beginBackgroundTask()
                    var visto: UInt64 = 0
                    var ficha: Int32 = 0
                    notify_register_check("mx.prueba.paso", &ficha)
                    notify_get_state(ficha, &visto)
                    for _ in 0..<1200 {
                        try? await Task.sleep(nanoseconds: 100_000_000)
                        var ahora: UInt64 = 0
                        notify_get_state(ficha, &ahora)
                        if ahora == visto { continue }
                        visto = ahora
                        guard let e = Activity<EntrenoAtributos>.activities.first(where: { $0.activityState == .active })?.content.state, let clave = e.clave else { break }
                        await TarjetaNativa.atiende(e.estado == "descanso" ? "empezarYa" : "serieHecha", clave: clave)
                        NSLog("SOLA %@ TARDO %.1f ms", clave, TarjetaNativa.tardo)
                    }
                    UIApplication.shared.endBackgroundTask(tarea)
                    return
                }
                var antes = -1.0
                while true { // lo que tardó cada toque, sin contar la espera del destello
                    if TarjetaNativa.tardo != antes { antes = TarjetaNativa.tardo; NSLog("TARDO %.1f ms", antes)
                        let u = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("tardo.txt")
                        let previo = (try? String(contentsOf: u, encoding: .utf8)) ?? ""
                        try? (previo + String(format: "%.1f\n", antes)).write(to: u, atomically: true, encoding: .utf8) }
                    try? await Task.sleep(nanoseconds: 100_000_000)
                }
            }
        }
    }
}
