/* Corre TarjetaNativa de verdad (ios/App/App/EntrenoLiveActivity.swift) con una pantalla bloqueada y unos avisos de mentira. Lo arma y lo llama `prueba-tarjeta-seguir.mjs`. */
import Foundation

func revisa(_ que: String, _ bien: Bool) { print(bien ? "  ✓ \(que)" : "  ✗ \(que)"); if !bien { limpia(); exit(1) } }
/// Pasa el rato que protege del doble toque.
func respira() { TarjetaNativa.cambioEn = 0 }
func limpia() { respira(); for k in ["cola", "acciones", "inicio", "sesion", "alSeguir", "pausadaEn", "conReloj"] { UserDefaults.standard.removeObject(forKey: "tl.tarjeta.\(k)") } }

struct Caso: Decodable { var clave: String; var titulo: String; var pausadaEnMs: Double; var inicioEntrenoMs: Double; var restaS: Double? }
let datos = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: [String: Any]]
func json(_ x: Any) -> Data { try! JSONSerialization.data(withJSONObject: x) }
typealias Estado = EntrenoAtributos.ContentState

func enPausa(_ nombre: String) -> (Caso, Activity<EntrenoAtributos>) {
    limpia(); UNUserNotificationCenter.uno.puestos = []
    let d = datos[nombre]!
    let caso = try! JSONDecoder().decode(Caso.self, from: json(d))
    TarjetaNativa.guardaCola(json(d["cola"]!), inicioMs: caso.inicioEntrenoMs, sesion: "s1", alSeguir: json(d["alSeguir"]!), pausadaEn: caso.pausadaEnMs)
    let e = try! JSONDecoder().decode(Estado.self, from: json(d["enGris"]!))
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
revisa("serie: tocar ▶ dos veces no mueve nada más", { var x = viva.content.state; x.vez = nil; return x == e }())
respira()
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
revisa("reloj: su pausa deja la tarjeta en pausa, con ▶ y sin aviso", viva.content.state.tipo == "pausa" && viva.content.state.clave == caso.clave && viva.content.state.estado == "pausa" && viva.content.state.queEra == "serie" && viva.content.state.finMs == nil && casi((viva.content.state.quietoS ?? 0) * 1000, caso.restaS! * 1000 + 5000, 1100) && UNUserNotificationCenter.uno.puestos.isEmpty)
await TarjetaNativa.pausaConElReloj(false, clave: caso.clave, t: ahora)
revisa("reloj: su «Seguir» la regresa con lo que faltaba", casi(viva.content.state.finMs, antes + 5000))
respira()
await TarjetaNativa.pausaConElReloj(true, clave: caso.clave, t: ahora)
await TarjetaNativa.avanzaConElReloj(clave: caso.clave, t: ahora)
revisa("reloj: si marca estando en pausa, la tarjeta avanza", viva.content.state.clave != caso.clave && viva.content.state.tipo != "pausa")
_ = TarjetaNativa.pendientes()
await TarjetaNativa.atiende("seguir", clave: "otra")
revisa("un ▶ de una tarjeta vieja no cuenta", TarjetaNativa.pendientes().isEmpty)

// 5. La pausa del reloj deja lo mismo que la de la página
for nombre in ["serie", "descanso", "porTiempo"] {
    let (c, v) = enPausa(nombre)
    let gris = v.content.state
    let corriendo = try! JSONDecoder().decode(Estado.self, from: json(datos[nombre]!["alSeguir"]!))
    revisa("\(nombre): en pausa, la página y el reloj ponen la misma tarjeta", TarjetaNativa.dicenLoMismo(TarjetaNativa.quieta(corriendo, en: c.pausadaEnMs), gris))
}

// 6. El camino completo con el teléfono bloqueado: serie, descanso, naranja, pausa, seguir… hasta el final
var avisosAlReloj: [String] = []
let oyente = NotificationCenter.default.addObserver(forName: toqueDeLaTarjeta, object: nil, queue: nil) { avisosAlReloj.append($0.userInfo?["accion"] as? String ?? "") }
limpia(); UNUserNotificationCenter.uno.puestos = []; UIImpactFeedbackGenerator.veces = 0
let d = datos["camino"]!
let inicio = d["inicioEntrenoMs"] as! Double
let tarjetas = try! JSONDecoder().decode([Estado].self, from: json(d["tarjetas"]!))
TarjetaNativa.guardaCola(json(d["cola"]!), inicioMs: inicio, sesion: "s1", conReloj: true)
viva = Activity<EntrenoAtributos>(tarjetas[0])
Activity<EntrenoAtributos>.activities = [viva]
var peor = 0.0
var marcadas: [String] = []
for (i, esta) in tarjetas.enumerated() {
    revisa("camino: va en \(esta.clave!)", viva.content.state.clave == esta.clave)
    // La que mandaría la página encima, medio segundo distinta, no la vuelve a cambiar.
    var suya = esta
    suya.finMs = viva.content.state.finMs.map { $0 + 500 }; suya.desdeMs = viva.content.state.desdeMs.map { $0 + 500 }; suya.inicioMs = viva.content.state.inicioMs
    revisa("camino: la página dice lo mismo que el botón", TarjetaNativa.dicenLoMismo(viva.content.state, suya))
    suya.finMs = viva.content.state.finMs.map { $0 + 15000 } ?? 1
    revisa("camino: si cambia algo, sí se nota", !TarjetaNativa.dicenLoMismo(viva.content.state, suya))
    let accion = esta.estado == "descanso" ? "empezarYa" : "serieHecha"
    if i == 1 { // a medio descanso: pausa y seguir
        await TarjetaNativa.pausaConElReloj(true, clave: esta.clave!, t: ahora)
        revisa("camino: el descanso queda en pausa", viva.content.state.estado == "pausa" && viva.content.state.queEra == "descanso" && viva.content.state.quietoS != nil)
        respira()
        await TarjetaNativa.atiende("seguir", clave: esta.clave!)
        revisa("camino: y sigue", viva.content.state.estado == "descanso" && viva.content.state.finMs != nil)
    }
    respira()
    let cambios = viva.cambios, empezo = ahora
    if i == 0 { // dos toques al mismo tiempo, y uno más en cuanto cambia
        async let uno: Void = TarjetaNativa.atiende(accion, clave: esta.clave!)
        async let otro: Void = TarjetaNativa.atiende(accion, clave: esta.clave!)
        _ = await (uno, otro)
        revisa("doble toque: la tarjeta cambia una vez", viva.cambios == cambios + 1 && viva.content.state.clave == tarjetas[1].clave)
        await TarjetaNativa.atiende("empezarYa", clave: tarjetas[1].clave!)
        revisa("doble toque: el que cae en la tarjeta nueva no cuenta", viva.content.state.clave == tarjetas[1].clave && viva.content.state.vez == 1)
    } else {
        await TarjetaNativa.atiende(accion, clave: esta.clave!)
    }
    peor = max(peor, TarjetaNativa.tardo)
    if accion == "serieHecha" {
        marcadas.append(esta.clave!)
        // Con descanso o final después, espera a los 0.3 s; una serie que sigue sin descanso, no.
        let espero = viva.content.state.estado != "serie"
        if i > 0 { revisa("camino: \(espero ? "espera el botón verde (0.3 s)" : "sin espera")", espero ? (290...600).contains(ahora - empezo) : ahora - empezo < 150) }
    }
}
revisa("final: «2 ejercicios · 20 min», y la isla como siempre", viva.activityState == .ended && viva.content.state.resumen == "2 ejercicios · 20 min" && viva.content.state.queHacer?.map { $0.t }.joined() == "20 min · 4 series")
notas = TarjetaNativa.pendientes()
revisa("ninguna serie se pierde ni se marca dos veces", notas.filter { $0["accion"] as? String == "serieHecha" }.map { $0["clave"] as! String } == marcadas && marcadas.count == 4)
try? await Task.sleep(nanoseconds: 100_000_000)
revisa("una vibración por serie", UIImpactFeedbackGenerator.veces == 4)
revisa("con el reloj: un aviso por toque", avisosAlReloj == notas.map { $0["accion"] as! String })

// 7. «Solo teléfono»: al reloj, nada
avisosAlReloj = []
TarjetaNativa.guardaCola(json(d["cola"]!), inicioMs: inicio, sesion: "s1", conReloj: false)
viva = Activity<EntrenoAtributos>(tarjetas[0]); Activity<EntrenoAtributos>.activities = [viva]; respira()
await TarjetaNativa.atiende("serieHecha", clave: tarjetas[0].clave!)
try? await Task.sleep(nanoseconds: 50_000_000)
revisa("solo teléfono: al reloj no se le manda nada", avisosAlReloj.isEmpty)
print(String(format: "  · del toque a la tarjeta nueva, sin contar la espera del destello: %.1f ms (lo más, en esta Mac)", peor))
NotificationCenter.default.removeObserver(oyente)
limpia()
