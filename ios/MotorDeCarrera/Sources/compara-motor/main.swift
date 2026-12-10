import Foundation
import MotorDeCarrera

/* `swift run compara-motor <trazas…>`: reproduce cada traza con el motor de Swift de tres formas (normal con el ritmo de ahora, sin sensor y sin pausa
   automática) y escribe un JSON con lo que dio. `scripts/prueba-motor-swift.mjs` hace lo mismo con el motor de JS y compara. */

struct CambioDeMarcha: Codable { let t: Double; let a: String; let motivo: String }

struct Resultado: Codable {
    let distanciaM: Double
    let segundos: Double
    let totalS: Double
    let pausas: [Double]
    let reanudas: [Double]
    let marchas: [CambioDeMarcha]
    let metros: [Double]
    let distancias: [Double]
    let ritmos: [Double?]?
    let muestras: Int
    let ultima: Muestra?
}

func resultado(_ r: Reproduccion) -> Resultado {
    Resultado(distanciaM: r.distanciaM, segundos: r.segundos, totalS: r.totalS, pausas: r.pausas, reanudas: r.reanudas,
              marchas: r.marchas.map { CambioDeMarcha(t: $0.t, a: $0.a, motivo: $0.motivo) }, metros: r.metros, distancias: r.distancias, ritmos: r.ritmos,
              muestras: r.muestras.count, ultima: r.muestras.last)
}

var salida: [String: [String: Resultado]] = [:]
for ruta in CommandLine.arguments.dropFirst() {
    do {
        let traza = try JSONDecoder().decode(Traza.self, from: try Data(contentsOf: URL(fileURLWithPath: ruta)))
        salida[ruta] = [
            "normal": resultado(try reproduceTraza(traza, conRitmo: true)),
            "sinSensor": resultado(try reproduceTraza(traza, sinSensor: true)),
            "sinPausa": resultado(try reproduceTraza(traza, pausaAutomatica: false)),
        ]
    } catch {
        FileHandle.standardError.write("no pude leer \(ruta): \(error)\n".data(using: .utf8)!)
        exit(1)
    }
}
let codifica = JSONEncoder()
codifica.outputFormatting = [.sortedKeys]
FileHandle.standardOutput.write(try codifica.encode(salida))
