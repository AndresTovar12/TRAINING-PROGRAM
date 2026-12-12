import Foundation
/* Las pruebas del reloj que sigue solo: las compila y corre `scripts/prueba-reloj-sigue-solo.mjs` junto con el código de verdad del reloj. */

// --- Los 15 segundos, despierto ---
let cero = Date(timeIntervalSince1970: 1_797_000_000)
var fallas = 0
// `pasos`: (segundo, ¿sin el iPhone?). Devuelve el segundo en que sigue solo, o nil.
func sigue(_ pasos: [(Double, Bool)]) -> Double? {
    var c = CuentaSinIphone()
    for (s, sin) in pasos where c.revisa(sinIphone: sin, ahora: cero.addingTimeInterval(s)) { return s }
    return nil
}
func cada(_ de: Int, _ a: Int, _ sin: Bool = true) -> [(Double, Bool)] { (de...a).map { (Double($0), sin) } }
func prueba(_ nombre: String, _ es: Double?, _ debe: Double?) {
    if es == debe { print("  ✓ \(nombre)") } else { fallas += 1; print("  ✗ \(nombre): \(String(describing: es)), debía ser \(String(describing: debe))") }
}
prueba("despierto y sin el iPhone: sigue solo a los 15 s", sigue(cada(0, 30)), 15)
prueba("el iPhone vuelve a los 10 s y se va otra vez: cuenta desde cero", sigue(cada(0, 10) + [(11, false)] + cada(12, 40)), 27)
prueba("dormido 60 s: al despertar no sigue solo; hacen falta 15 s despierto", sigue(cada(0, 5) + cada(65, 90)), 80)
prueba("despierta con el iPhone al lado (tarda 3 s en verse): nunca sigue solo", sigue(cada(0, 5) + cada(65, 68) + cada(69, 120, false)), nil)
prueba("se despierta a ratos, cada 10 s: nunca junta 15 s despierto", sigue(stride(from: 0.0, through: 300, by: 10).map { ($0, true) }), nil)
prueba("revisiones de 2 a 3 s (reloj ocupado): siguen siendo despierto", sigue(stride(from: 0.0, through: 60, by: 3).map { ($0, true) }), 15)
prueba("la hora del reloj cambia hacia atrás: empieza de nuevo", sigue(cada(100, 110) + cada(50, 90)), 65)

// --- El iPhone vuelve y ahí se marca una serie ---
let pasos = #"""
[{"c":"0.1.0","t":"e","n":"Squat"},{"c":"d.0.1.0","t":"d","n":"","seg":90},{"c":"0.2.0","t":"e","n":"Squat"},{"c":"d.0.2.0","t":"d","n":"","seg":90},{"c":"0.3.0","t":"e","n":"Squat"}]
"""#
let sesion = try! JSONDecoder().decode(SesionDelReloj.self, from: Data(#"{"id":"a|b","almacen":"a","llave":"b","nombre":"Fuerza","hecha":false,"pasos":\#(pasos)}"#.utf8))
func s(_ x: Double) -> Double { 1_797_000_000_000 + x * 1000 }
func ok(_ nombre: String, _ bien: Bool) { if bien { print("  ✓ \(nombre)") } else { fallas += 1; print("  ✗ \(nombre)") } }
// El iPhone hizo la serie 1 y se fue; el reloj sigue solo en el descanso 1.
func solo() -> EntrenoGuardado {
    var e = EntrenoGuardado(id: "e1", modo: "sesion", inicio: s(0), enLibras: false, sesion: sesion, otraVez: false, deporte: "fuerza", ubicacion: "no", delGuiado: true)
    e.hechos["0.1.0"] = MarcaDelReloj(t: s(60), n: "Squat", iphone: true)
    return e
}
// Lo que hace el reloj con cada estado del iPhone: decide y, si toca, avanza. `true` si avanzó.
func llega(_ e: inout EntrenoGuardado, _ clave: String?, _ t: Double?, ahora: Double, sesion: String? = "a|b") -> Bool {
    guard let a = avanceConElIphone(e, sesion: sesion, marcada: clave, marcadaMs: t, ahora: ahora) else { return false }
    e.avanza(con: a, ahora: ahora)
    return true
}
do {
    let a = avanceConElIphone(solo(), sesion: "a|b", marcada: "0.2.0", marcadaMs: s(200), ahora: s(260))
    ok("la decisión: avanza hasta la serie 2, a la hora del iPhone y no a la de llegada", a == AvanceConElIphone(hasta: 2, hora: s(200)))
    ok("una hora que todavía no pasa se toma como ahora", avanceConElIphone(solo(), sesion: "a|b", marcada: "0.2.0", marcadaMs: s(900), ahora: s(260))?.hora == s(260))
}
do {
    var e = solo()
    var r = llega(&e, "0.1.0", s(60), ahora: s(100))
    ok("el iPhone va igual: no se mueve", !r && e.actual?.c == "d.0.1.0")
    r = llega(&e, "0.2.0", s(200), ahora: s(203))
    ok("el iPhone marca una serie más adelante: el reloj pasa al descanso 2", r && e.actual?.c == "d.0.2.0")
    ok("ese descanso cuenta desde que se marcó allá", e.descanso(ahora: s(203))?.fin == s(290))
    r = llega(&e, "0.2.0", s(200), ahora: s(210))
    ok("la misma otra vez no hace nada", !r)
    r = llega(&e, "0.1.0", s(60), ahora: s(210))
    ok("el iPhone va atrás: nunca regresa", !r && e.actual?.c == "d.0.2.0")
    e.terminaDescanso(en: s(290))
    e.listo(reps: "6", en: s(330))
    ok("no duplica: el resultado solo lleva lo del reloj", Set(e.avance(fin: s(400)).hechos.keys) == ["d.0.2.0", "0.3.0"] && e.completo)
}
do {
    var e = solo()
    let r = llega(&e, "0.2.0", s(200), ahora: s(400))
    ok("llega tarde y el descanso ya venció: pasa a la serie 3", r && e.actual?.c == "0.3.0")
    ok("y el descanso quedó cerrado a su hora (290 s), no a la de llegada", e.hechos["d.0.2.0"]?.t == s(290))
}
do {
    var e = solo()
    ok("otra sesión: no se mueve", !llega(&e, "0.2.0", s(200), ahora: s(203), sesion: "a|otra") && !llega(&e, "0.2.0", s(200), ahora: s(203), sesion: nil) && e.actual?.c == "d.0.1.0")
    ok("un descanso que acabó por tiempo en el iPhone: no se mueve", !llega(&e, "d.0.1.0", s(150), ahora: s(151)))
    ok("un iPhone con la app vieja (no manda la serie): no se mueve", !llega(&e, nil, nil, ahora: s(151)))
    ok("un paso que no existe: no se mueve", !llega(&e, "9.9.9", s(150), ahora: s(151)))
    e.delGuiado = nil
    ok("un entreno que empezó en el reloj no le hace caso al iPhone", !llega(&e, "0.2.0", s(200), ahora: s(203)))
}
do {
    var e = solo()
    e.terminaDescanso(en: s(150))
    e.listo(kg: "80", en: s(200))
    var r = llega(&e, "0.2.0", s(200.4), ahora: s(200.6))
    ok("las dos marcan la misma serie casi a la vez: queda una sola, la del reloj", !r && e.actual?.c == "d.0.2.0" && e.hechos["0.2.0"]?.t == s(200) && e.hechos["0.2.0"]?.kg == "80")
    r = llega(&e, "0.3.0", s(320), ahora: s(321))
    ok("y cuando el iPhone sigue, no pisa lo que marcó el reloj", r && e.hechos["0.2.0"]?.kg == "80" && e.hechos["0.2.0"]?.iphone == nil && e.completo)
}
do {
    var e = solo()
    e.terminaDescanso(en: s(150))
    e.listo(en: s(200))
    ok("«Deshacer» dice qué serie deshizo (para avisarle al iPhone)", e.deshaz() == "0.2.0")
    e.deshechoEn = s(210)
    var r = llega(&e, "0.2.0", s(200), ahora: s(220))
    ok("«Deshacer» en el reloj: el iPhone no la vuelve a marcar", !r && e.actual?.c == "0.2.0")
    r = llega(&e, "0.2.0", s(230), ahora: s(231))
    ok("marcarla después en el iPhone sí cuenta", r)
}
do {
    var e = solo()
    e.terminaDescanso(en: s(150))
    e.listo(reps: "6", kg: "77.5", en: s(200))
    let t = toqueDeLaMarca(e.hechos["0.2.0"]!, accion: "listo", clave: "0.2.0", id: "e1:0.2.0")
    ok("el toque de una serie lleva lo que se cambió en el reloj", t["reps"] as? String == "6" && t["kg"] as? String == "77.5" && t["seg"] == nil && t["t"] as? Double == s(200))
    let d = toqueDeLaMarca(e.hechos["d.0.1.0"]!, accion: "listo", clave: "d.0.1.0", id: "e1:d.0.1.0")
    ok("sin cambios, el toque va como siempre", Set(d.keys) == ["accion", "clave", "t", "id"])
}
exit(fallas == 0 ? 0 : 1)
