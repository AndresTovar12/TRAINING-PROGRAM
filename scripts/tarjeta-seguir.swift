/* Corre TarjetaNativa de verdad (ios/App/App/EntrenoLiveActivity.swift) con una pantalla bloqueada y unos avisos de mentira. Lo arma y lo llama `prueba-tarjeta-seguir.mjs`. */
import Foundation

func revisa(_ que: String, _ bien: Bool) { print(bien ? "  ✓ \(que)" : "  ✗ \(que)"); if !bien { limpia(); exit(1) } }
func limpia() { for k in ["cola", "acciones", "inicio", "sesion", "alSeguir", "pausadaEn"] { UserDefaults.standard.removeObject(forKey: "tl.tarjeta.\(k)") } }

struct Caso: Decodable { var clave: String; var titulo: String; var pausadaEnMs: Double; var inicioEntrenoMs: Double; var restaS: Double? }
let datos = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: [String: Any]]
func json(_ x: Any) -> Data { try! JSONSerialization.data(withJSONObject: x) }
typealias Estado = EntrenoAtributos.ContentState

func enPausa(_ nombre: String) -> (Caso, Activity<EntrenoAtributos>) {
    limpia(); UNUserNotificationCenter.uno.puestos = []
    let d = datos[nombre]!
    let caso = try! JSONDecoder().decode(Caso.self, from: json(d))
    TarjetaNativa.guardaCola(json(d["cola"]!), inicioMs: caso.inicioEntrenoMs, sesion: "s1", alSeguir: json(d["alSeguir"]!), pausadaEn: caso.pausadaEnMs)
    var e = Estado(titulo: caso.titulo, detalle: "En pausa", tipo: "pausa")
    e.clave = caso.clave
    let viva = Activity<EntrenoAtributos>(e)
    Activity<EntrenoAtributos>.activities = [viva]
    return (caso, viva)
}
func casi(_ a: Double?, _ b: Double, _ tope: Double = 1500) -> Bool { a.map { abs($0 - b) < tope } ?? false }
var ahora: Double { Date().timeIntervalSince1970 * 1000 }

// 1. Una serie de reps
var (caso, viva) = enPausa("serie")
await TarjetaNativa.atiende("seguir", clave: caso.clave)
var e = viva.content.state
let duro = ahora - caso.pausadaEnMs
revisa("serie: vuelve la tarjeta de la serie, con el tiempo del entreno sin la pausa", e.estado == "serie" && e.clave == caso.clave && casi(e.inicioMs, caso.inicioEntrenoMs + duro))
revisa("serie: el inicio del entreno y la cola también se corren", casi(UserDefaults.standard.double(forKey: "tl.tarjeta.inicio"), caso.inicioEntrenoMs + duro) && TarjetaNativa.cola().allSatisfy { $0.inicioMs == nil || casi($0.inicioMs, caso.inicioEntrenoMs + duro) })
var notas = TarjetaNativa.pendientes()
revisa("serie: queda anotado para la página, con su sesión", notas.count == 1 && notas[0]["accion"] as? String == "seguir" && notas[0]["sesion"] as? String == "s1")
await TarjetaNativa.atiende("seguir", clave: caso.clave)
revisa("serie: tocar ▶ dos veces no mueve nada más", viva.content.state == e)
await TarjetaNativa.atiende("serieHecha", clave: caso.clave)
revisa("serie: y luego «✓» pasa al descanso", viva.content.state.estado == "descanso")

// 2. Un descanso
(caso, viva) = enPausa("descanso")
await TarjetaNativa.atiende("seguir", clave: caso.clave)
e = viva.content.state
revisa("descanso: sigue con lo que le faltaba, y suena al acabar", e.estado == "descanso" && casi(e.finMs, ahora + caso.restaS! * 1000) && UNUserNotificationCenter.uno.puestos == ["41001"])

// 3. Un paso por tiempo
(caso, viva) = enPausa("porTiempo")
await TarjetaNativa.atiende("seguir", clave: caso.clave)
e = viva.content.state
revisa("por tiempo: sigue con lo que le faltaba, y suena al acabar", e.porTiempo == true && casi(e.finMs, ahora + caso.restaS! * 1000) && UNUserNotificationCenter.uno.puestos == ["41002"])

// 4. Desde el reloj, con el teléfono bloqueado
let antes = e.finMs!
await TarjetaNativa.pausaConElReloj(true, clave: caso.clave, t: ahora - 5000)
revisa("reloj: su pausa deja la tarjeta en pausa, con ▶ y sin aviso", viva.content.state.tipo == "pausa" && viva.content.state.clave == caso.clave && viva.content.state.estado == nil && UNUserNotificationCenter.uno.puestos.isEmpty)
await TarjetaNativa.pausaConElReloj(false, clave: caso.clave, t: ahora)
revisa("reloj: su «Seguir» la regresa con lo que faltaba", casi(viva.content.state.finMs, antes + 5000))
await TarjetaNativa.pausaConElReloj(true, clave: caso.clave, t: ahora)
await TarjetaNativa.avanzaConElReloj(clave: caso.clave, t: ahora)
revisa("reloj: si marca estando en pausa, la tarjeta avanza", viva.content.state.clave != caso.clave && viva.content.state.tipo != "pausa")
_ = TarjetaNativa.pendientes()
await TarjetaNativa.atiende("seguir", clave: "otra")
revisa("un ▶ de una tarjeta vieja no cuenta", TarjetaNativa.pendientes().isEmpty)
limpia()
