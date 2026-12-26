import SwiftUI
import WidgetKit
import ActivityKit
import UIKit

/// La extensión de pantalla bloqueada: dibuja la Live Activity del entreno (tarjeta en la pantalla bloqueada y la isla dinámica).
/// Los datos llegan de la app (`EntrenoLivePlugin`); aquí solo se dibujan. Los tiempos usan el reloj del sistema (`Text(timerInterval:)`), así que
/// avanzan solos sin que la app esté despierta.

@main
struct EntrenoWidgetBundle: WidgetBundle {
    var body: some Widget {
        EntrenoLiveActivity()
    }
}

private func color(_ tipo: String) -> Color {
    switch tipo {
    case "descanso": return Color(red: 0.20, green: 0.78, blue: 0.55)
    case "cardio": return Color(red: 1.00, green: 77 / 255, blue: 106 / 255) // el acento de la carrera (#FF4D6A)
    case "pausa": return Color(red: 0.96, green: 0.65, blue: 0.14)
    default: return Color(red: 0.31, green: 0.45, blue: 1.00)
    }
}

private func icono(_ tipo: String) -> String {
    switch tipo {
    case "descanso": return "pause.circle.fill"
    case "cardio": return "figure.run"
    case "pausa": return "pause.fill"
    default: return "dumbbell.fill"
    }
}

/// El tiempo que se ve: cuenta regresiva si hay hora de fin, cronómetro si hay hora de inicio.
private struct Tiempo: View {
    let estado: EntrenoAtributos.ContentState
    var body: some View {
        if let fin = estado.finMs {
            let hasta = Date(timeIntervalSince1970: fin / 1000)
            Text(timerInterval: Date.now...max(hasta, Date.now.addingTimeInterval(1)), countsDown: true)
                .monospacedDigit()
        } else if let inicio = estado.inicioMs {
            Text(Date(timeIntervalSince1970: inicio / 1000), style: .timer)
                .monospacedDigit()
        } else if let s = estado.transcurridoS {
            Text(relojFijo(s)).monospacedDigit() // en pausa: lo que lleva, quieto
        } else {
            Text("")
        }
    }
}

/// Los colores de la pantalla de carrera (2 nov 2026): la tarjeta negra, el gris de las etiquetas, el rojo del tiempo y el círculo del botón.
private let negroDeTarjeta = Color(red: 11 / 255, green: 12 / 255, blue: 16 / 255)
private let grisDeEtiqueta = Color(red: 138 / 255, green: 143 / 255, blue: 156 / 255)
private let acento = Color(red: 1, green: 77 / 255, blue: 106 / 255)
private let fondoDelBoton = Color(red: 42 / 255, green: 43 / 255, blue: 49 / 255)

/// «12:05» o «1:02:33»: el tiempo fijo de la pausa (en pausa el cronómetro no corre).
private func relojFijo(_ segundos: Double) -> String {
    let s = max(0, Int(segundos))
    let h = s / 3600, m = (s % 3600) / 60, r = s % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, r) : String(format: "%02d:%02d", m, r)
}

/// El botón redondo de la tarjeta: pausa (corriendo) o seguir (en pausa). Desde iOS 17 hace lo mismo que en la app; antes solo se ve (tocar la tarjeta abre la app).
private struct BotonDeLaTarjeta: View {
    let enPausa: Bool
    var body: some View {
        let dibujo = Image(systemName: enPausa ? "play.fill" : "pause.fill")
            .font(.system(size: 13, weight: .heavy))
            .foregroundStyle(.white)
            .frame(width: 34, height: 34)
            .background(Circle().fill(fondoDelBoton))
        if #available(iOS 17.0, *) {
            Button(intent: AccionDeLaTarjeta(accion: enPausa ? "reanuda" : "pausa")) { dibujo }
                .buttonStyle(.plain)
        } else {
            dibujo
        }
    }
}

/// La tarjeta de la carrera (como la vista de mapa de la app): arriba el ícono, el tiempo en rojo y el botón; abajo el ritmo y la distancia, grandes.
/// En pausa el tiempo va en gris (fijo) y el ritmo es el promedio.
private struct TarjetaDeCarrera: View {
    let estado: EntrenoAtributos.ContentState
    var body: some View {
        let enPausa = estado.tipo == "pausa"
        VStack(spacing: 8) {
            HStack {
                Image(systemName: estado.simbolo ?? "figure.run").font(.system(size: 19, weight: .semibold)).foregroundStyle(grisDeEtiqueta).frame(width: 34, alignment: .leading)
                Spacer()
                Tiempo(estado: estado).font(.system(size: 22, weight: .heavy)).foregroundStyle(enPausa ? grisDeEtiqueta : acento)
                Spacer()
                BotonDeLaTarjeta(enPausa: enPausa)
            }
            HStack(spacing: 0) {
                Columna(valor: estado.ritmo ?? "–:––", etiqueta: estado.etiquetaRitmo ?? "Ritmo (/km)", apagado: enPausa)
                Columna(valor: estado.distancia ?? "0.00", etiqueta: "Distancia (km)", apagado: enPausa)
            }
            if let p = estado.pulso, !enPausa {
                Label("\(p) lpm", systemImage: "heart.fill").font(.system(size: 15, weight: .heavy)).foregroundStyle(acento)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .background(negroDeTarjeta)
    }

    private struct Columna: View {
        let valor: String
        let etiqueta: String
        let apagado: Bool
        var body: some View {
            VStack(spacing: 2) {
                Text(valor).font(.system(size: 30, weight: .heavy)).monospacedDigit().foregroundStyle(apagado ? Color(white: 0.62) : .white).lineLimit(1).minimumScaleFactor(0.6)
                Text(etiqueta).font(.system(size: 11, weight: .semibold)).foregroundStyle(grisDeEtiqueta).lineLimit(1)
            }
            .frame(maxWidth: .infinity)
        }
    }
}

private struct VistaBloqueada: View {
    let estado: EntrenoAtributos.ContentState
    let nombre: String
    var vieja: Bool = false
    var body: some View {
        // Los entrenos del plan traen `estado`: la tarjeta de color (1 dic 2026). La carrera con GPS trae distancia: su propia tarjeta (no se toca).
        // Lo demás (el cronómetro libre), la de siempre.
        if estado.estado != nil {
            let w = min(UIScreen.main.bounds.width, 430) - 32
            VStack(spacing: 2) {
                ForEach(0..<2, id: \.self) { f in
                    HStack(spacing: 2) {
                        ForEach(0..<3, id: \.self) { k in
                            TarjetaDeEntreno(estado: estado, vieja: vieja).environment(\.modo, f * 3 + k)
                                .frame(width: w, height: 160, alignment: .top).clipped().scaleEffect(0.325).frame(width: w * 0.325, height: 52)
                        }
                    }
                }
            }.frame(height: 110)
        } else if estado.distancia != nil {
            TarjetaDeCarrera(estado: estado)
        } else {
            VistaDeSiempre(estado: estado, nombre: nombre)
        }
    }
}

private struct VistaDeSiempre: View {
    let estado: EntrenoAtributos.ContentState
    let nombre: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Image(systemName: icono(estado.tipo)).foregroundStyle(color(estado.tipo))
                Text(nombre).font(.caption.weight(.semibold)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
                Spacer()
                if let p = estado.pulso {
                    Label("\(p)", systemImage: "heart.fill").font(.caption.weight(.bold)).foregroundStyle(Color(red: 1, green: 0.35, blue: 0.37))
                }
            }
            HStack(alignment: .firstTextBaseline) {
                Text(estado.titulo).font(.title3.weight(.heavy)).foregroundStyle(.white).lineLimit(1)
                Spacer()
                Tiempo(estado: estado).font(.system(size: 34, weight: .heavy, design: .rounded)).foregroundStyle(color(estado.tipo))
            }
            if estado.distancia != nil || estado.ritmo != nil {
                HStack(spacing: 14) {
                    if let d = estado.distancia { Text(d).font(.headline.weight(.bold)).foregroundStyle(.white) }
                    if let r = estado.ritmo { Text(r).font(.headline.weight(.semibold)).foregroundStyle(.white.opacity(0.8)) }
                }
            }
            if !estado.detalle.isEmpty {
                Text(estado.detalle).font(.subheadline).foregroundStyle(.white.opacity(0.75)).lineLimit(1)
            }
        }
        .padding(16)
        .background(Color(red: 0.07, green: 0.08, blue: 0.11))
    }
}

// MARK: - La tarjeta de entreno (rediseño del 25 dic 2026)
//
// Cómo se ve: https://claude.ai/artifact/KrEoTB2rQiAYm1JbdSCRk7 (los doce momentos). Cómo se mueve: https://claude.ai/artifact/SonaUd7pS9yHG6df9aSrVb («Nueva»).
//
// UNA SOLA VISTA para todos los momentos. iOS anima entre la tarjeta de antes y la nueva solo lo que reconoce como la MISMA pieza; si la vista cambia con if/else o
// `ViewThatFits`, la trata como otra y la desvanece. Por eso cada pieza (nombre, círculos, botón…) está siempre en su mismo lugar del código, se dibuja a su tamaño base
// y `Acomodo` dice dónde va y a qué escala. Lo que cambia de texto con el ejercicio va en `Pasa`. `Acomodo` mide los textos antes de dibujar: así todo baja junto cuando algo no cabe.

private let azulSerie = Color(red: 47 / 255, green: 84 / 255, blue: 235 / 255)        // #2F54EB
private let verdeDescanso = Color(red: 23 / 255, green: 166 / 255, blue: 115 / 255)   // #17A673
private let naranjaVencido = Color(red: 232 / 255, green: 137 / 255, blue: 12 / 255)  // #E8890C
private let grisTerminado = Color(red: 32 / 255, green: 35 / 255, blue: 44 / 255)     // #20232C
private let grisPausa = Color(red: 74 / 255, green: 82 / 255, blue: 102 / 255)        // #4A5266

/// ¿Se acabó el tiempo y no ha empezado? (descanso que llegó a cero, o un paso por tiempo que acabó)
private func vencida(_ e: EntrenoAtributos.ContentState, vieja: Bool) -> Bool {
    vieja && e.finMs != nil && (e.estado == "descanso" || e.porTiempo == true)
}

private func colorDeEntreno(_ e: EntrenoAtributos.ContentState, vieja: Bool) -> Color {
    if vencida(e, vieja: vieja) { return naranjaVencido }
    switch e.estado {
    case "descanso": return verdeDescanso
    case "terminado": return grisTerminado
    case "pausa": return grisPausa
    default: return azulSerie
    }
}

private func hora(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

/// «1:12», «12:05» o «1:02:33»: un tiempo quieto, escrito como lo escribe la cuenta de iOS.
private func tiempoQuieto(_ segundos: Double) -> String {
    let s = max(0, Int(segundos.rounded()))
    return s >= 3600 ? String(format: "%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60) : String(format: "%d:%02d", s / 60, s % 60)
}

/// El ancho de un texto con la letra del sistema.
private func ancho(_ texto: String, _ tam: CGFloat, _ peso: UIFont.Weight, _ tracking: CGFloat = 0, digitos: Bool = false) -> CGFloat {
    let fuente = digitos ? UIFont.monospacedDigitSystemFont(ofSize: tam, weight: peso) : UIFont.systemFont(ofSize: tam, weight: peso)
    return ceil((texto as NSString).size(withAttributes: [.font: fuente, .kern: tracking]).width)
}

/// Qué dice la tarjeta en este momento.
private struct Momento {
    enum Clase: String { case serie, descanso, final }
    enum Cuenta { case baja(Double), sube(Double), quieta(Double) }
    struct Numero: Hashable { let n: String; let unidad: String }

    var clase: Clase = .serie
    var etiqueta: String?
    /// Naranja: desde cuándo corre el tiempo de más.
    var deMas: Double?
    var nombre = ""
    var numeros: [Numero] = []
    var cuenta: Cuenta?
    var circulos: EntrenoAtributos.ContentState.Circulos?
    /// El círculo de ahora se llena con el tiempo: corriendo (de una hora a otra) o quieto en pausa (de 0 a 1).
    var corre: ClosedRange<Date>?
    var lleno: Double?
    var chips: [String] = []
    var nota: String?
    /// El renglón de abajo que nunca se quita: «Luego: Push Ups · 15 reps», «Abre la app para empezar».
    var abajo: String?
    var trazo: Trazo.Cual = .listo
    /// Lo que hace el botón grande (nil: solo abre la app).
    var accion: String?
    var mas15 = false
    var despues = "serie"
    /// Biserie, triserie o circuito: mientras sea el mismo, la tarjeta mide igual y los círculos no se cambian.
    var grupo: String?
    var nombresDelGrupo: [String] = []
    /// Lo que tiene que cambiar para que el recuadro se mueva: mismas reps y kilos, se queda quieto. Un tiempo es siempre el mismo recuadro (corre, se pausa y se acaba ahí).
    var llaveDeLaCaja: String {
        let deTiempo = cuenta != nil || (numeros.count == 1 && (numeros[0].unidad.hasPrefix("seg") || numeros[0].unidad.hasPrefix("min")))
        return deTiempo ? "tiempo" : numeros.map { "\($0.n) \($0.unidad)" }.joined(separator: " · ")
    }

    init(_ e: EntrenoAtributos.ContentState, vieja: Bool) {
        let enPausa = e.estado == "pausa"
        let base = enPausa ? e.queEra : e.estado
        if base == "terminado" {
            clase = .final
            nombre = "Entreno\nterminado"
            abajo = e.resumen
            trazo = .abre
            return
        }
        grupo = e.grupo
        nombresDelGrupo = e.nombresDelGrupo ?? []
        circulos = e.circulos
        if let c = circulos, c.llena {
            if let f = e.finMs, let d = e.desdeMs, f > d { corre = hora(d)...hora(f) }
            if let q = e.quietoS, let de = e.quietoDeS, de > 0 { lleno = min(1, max(0, 1 - q / de)) }
        }
        if vencida(e, vieja: vieja) {
            let descanso = base == "descanso"
            etiqueta = descanso ? "¡Vamos!" : "Tiempo terminado"
            deMas = e.finMs
            nombre = e.alVencer?.nombre ?? e.sigue ?? (descanso ? "" : e.ejercicio ?? e.titulo)
            numeros = Momento.numeros(e.alVencer?.queHacer)
            circulos = e.alVencer?.circulos ?? circulos
            corre = nil
            trazo = descanso ? .sigue : .listo
            accion = descanso ? "empezarYa" : "serieHecha"
            despues = descanso ? "serie" : e.despues ?? "serie"
            return
        }
        if base == "descanso" {
            clase = .descanso
            etiqueta = enPausa ? "Descanso en pausa" : e.etiqueta ?? "Descanso"
            nombre = e.sigue ?? ""
            cuenta = enPausa ? .quieta(e.quietoS ?? 0) : e.finMs.map { .baja($0) } ?? e.inicioMs.map { .sube($0) }
            trazo = enPausa ? .play : .sigue
            accion = enPausa ? "seguir" : "empezarYa"
            mas15 = !enPausa && e.finMs != nil
            return
        }
        // En un grupo, «Última serie del entreno» ya lo dice el renglón de abajo («Luego: fin del entreno»): con los dos habría que achicar todo.
        etiqueta = enPausa ? "En pausa" : grupo == nil ? e.etiqueta : nil
        nombre = e.ejercicio ?? e.titulo
        numeros = Momento.numeros(e.queHacer)
        if e.porTiempo == true { cuenta = enPausa ? e.quietoS.map { .quieta($0) } : e.finMs.map { .baja($0) } }
        chips = e.chips ?? []
        nota = e.nota.flatMap { $0.isEmpty ? nil : $0 }
        if e.abrir == true { abajo = e.siguiente } else { abajo = e.luego }
        despues = e.despues ?? "serie"
        trazo = e.abrir == true ? .abre : enPausa ? .play : .listo
        accion = e.abrir == true ? nil : enPausa ? "seguir" : "serieHecha"
    }

    /// «5 por lado · 20 kg» en piezas → 5 «/lado» y 20 «kg». Los datos no cambian (los usa la isla); solo se escriben distinto aquí.
    static func numeros(_ piezas: [EntrenoAtributos.ContentState.Pieza]?) -> [Numero] {
        var salida: [Numero] = []
        for p in piezas ?? [] {
            let t = p.t.trimmingCharacters(in: .whitespaces)
            if t.isEmpty || t == "·" { continue }
            if p.u == true, let ultimo = salida.last {
                let unidad = t == "reps por lado" ? "/lado" : t.replacingOccurrences(of: " por lado", with: "/lado")
                salida[salida.count - 1] = Numero(n: ultimo.n, unidad: unidad)
            } else {
                salida.append(Numero(n: t, unidad: ""))
            }
        }
        return salida
    }
}

/// Los círculos de un ancho: las mismas reglas de `src/lib/circulosDeSeries.js` (18, 14, 12 y 10; el anillo sobresale; ✓ de 14 para arriba; más de 12, la barra).
private struct FilaDeCirculos {
    var lado: CGFloat = 18
    var centros: [CGFloat] = []
    var ancho: CGFloat = 0
    var barra = false
    /// El anillo de la de ahora sobresale 3.5 (2.5 en los chicos).
    var anillo: CGFloat { lado >= 18 ? 25 : lado + 6 }
    var grueso: CGFloat { lado >= 18 ? 2.5 : 2 }

    init(total: Int, ahora: Int, en W: CGFloat) {
        let n = CGFloat(total)
        for base in [18, 14, 12, 10] as [CGFloat] where total <= 12 {
            let p: CGFloat = base >= 18 ? 4 : 3
            guard n * base + (n - 1) * (2 * p + 2) + 2 * p <= W else { continue }
            lado = base
            let hueco = total > 1 ? min(12, (W - 2 * p - n * base) / (n - 1)) : 0
            // La primera, cuando es la de ahora, se recorre lo que sobresale su anillo: así queda alineada con el nombre.
            let corre = ahora == 1 ? (anillo - base) / 2 : 0
            centros = (0..<total).map { base / 2 + corre + CGFloat($0) * (base + hueco) }
            ancho = (centros.last ?? 0) + (ahora == total ? anillo : base) / 2
            return
        }
        barra = true
        ancho = min(W, 190)
    }
}

/// Dónde va cada pieza y a qué escala. Todo se mide aquí, antes de dibujar.
private struct Acomodo {
    struct Lugar { var x: CGFloat = 0; var y: CGFloat = 0; var k: CGFloat = 1 }
    static let izquierda: CGFloat = 18, derecha: CGFloat = 14, arriba: CGFloat = 13, abajo: CGFloat = 13, tope: CGFloat = 160

    var alto: CGFloat = 0
    var etiqueta = Lugar(), nombre = Lugar(), caja = Lugar(), circulos = Lugar(), chips = Lugar(), nota = Lugar(), renglon = Lugar(), reloj = Lugar()
    var renglones = 1
    var anchoDelNombre: CGFloat = 0
    var anchoDeLaCaja: CGFloat = 0
    var fila: FilaDeCirculos?
    var lado: CGFloat = 58
    var yDelBoton: CGFloat = 0
    var losChips: [String] = []
    var conNota = false

    init(_ m: Momento, ancho W: CGFloat) {
        let util = W - Acomodo.izquierda - Acomodo.derecha
        switch m.clase {
        case .final:
            alto = 116
            yDelBoton = 29
            nombre = Lugar(x: 93, y: 13)
            anchoDelNombre = util - 75 - 68
            renglon = Lugar(x: 93, y: 82)
        case .descanso:
            etiqueta = Lugar(x: Acomodo.izquierda, y: 13)
            reloj = Lugar(x: Acomodo.izquierda - 2, y: 20.5)
            yDelBoton = 27.5
            let k: CGFloat = 22 / 31
            nombre = Lugar(x: 45, y: 87, k: k)
            anchoDelNombre = (W - 45 - Acomodo.derecha) / k
            circulos = Lugar(x: Acomodo.izquierda, y: 119)
            if let c = m.circulos { fila = FilaDeCirculos(total: c.total, ahora: c.ahora, en: util) }
            alto = m.grupo != nil ? Acomodo.tope : m.nombre.isEmpty ? 99 : 156
        case .serie:
            deSerie(m, W, util)
        }
    }

    private mutating func deSerie(_ m: Momento, _ W: CGFloat, _ util: CGFloat) {
        let deEtiqueta: CGFloat = m.etiqueta == nil ? 0 : 17.5
        anchoDeLaCaja = Acomodo.mideCaja(m)
        let hayCaja = anchoDeLaCaja > 0
        let columna: CGFloat = (hayCaja ? 44 : 0) + (m.circulos == nil ? 0 : 34)
        let deAbajo: CGFloat = m.abajo == nil ? 0 : 22
        let palabras = m.nombre.split(separator: " ").map(String.init)
        let entero = Acomodo.mideNombre(m.nombre)

        func boton(_ q: CGFloat) -> CGFloat { max(44, 58 * q) }
        func delNombre(_ r: Int) -> CGFloat { r == 1 ? 34 : 71 }
        func mide(_ q: CGFloat, _ r: Int, mas: CGFloat = 0) -> CGFloat {
            Acomodo.arriba + Acomodo.abajo + q * (deEtiqueta + delNombre(r) + deAbajo + mas) + max(columna * q, boton(q))
        }
        func cabe(_ q: CGFloat, _ r: Int) -> Bool {
            let nombreCabe = r == 1 ? entero * q <= util : Acomodo.parte(palabras, en: util / q) <= 2
            return nombreCabe && (anchoDeLaCaja - 9) * q <= util - boton(q) - 8 && mide(q, r) <= Acomodo.tope
        }
        // En un grupo, los nombres que caben en un renglón van todos del tamaño del más largo: al cambiar de ejercicio, lo demás no se mueve.
        let deTodos = m.nombresDelGrupo.map { min(1, util / Acomodo.mideNombre($0)) }.filter { $0 >= 0.9 }.min() ?? 1
        // Todo baja junto: un renglón hasta 90 %; si no, dos, con el tamaño más grande que quepa.
        var q: CGFloat = 0.55
        renglones = 2
        let unRenglon = stride(from: min(1, max(0.9, (deTodos * 100).rounded(.down) / 100)), through: 0.899, by: -0.01).first { cabe($0, 1) }
        if let s = unRenglon { q = s; renglones = 1 } else if let s = stride(from: CGFloat(1), through: 0.55, by: -0.01).first(where: { cabe($0, 2) }) { q = s }
        lado = boton(q)

        let columnaUtil = (util - lado - 10) / q
        if let c = m.circulos { fila = FilaDeCirculos(total: c.total, ahora: c.ahora, en: columnaUtil) }
        // Lo de más, sin achicar lo principal: se quita primero la nota (queda el aviso «Nota») y luego los chips.
        let alLado = fila.map { $0.ancho + 14 } ?? 0
        let aviso = m.nota == nil ? [] : ["📝 Nota"]
        var enOtroRenglon = false
        for (nota, chips) in [(m.nota != nil, m.chips), (false, m.chips + aviso), (false, aviso), (false, [])] {
            let largo = Acomodo.mideChips(chips)
            let abajoDeLosCirculos = !chips.isEmpty && alLado + largo > columnaUtil
            if abajoDeLosCirculos && largo > util / q { continue }
            if mide(q, renglones, mas: (nota ? 22 : 0) + (abajoDeLosCirculos ? 28 : 0)) <= Acomodo.tope + 0.5 {
                conNota = nota; losChips = chips; enOtroRenglon = abajoDeLosCirculos
                break
            }
        }

        let x = Acomodo.izquierda
        var y = Acomodo.arriba
        etiqueta = Lugar(x: x, y: y, k: q)
        y += deEtiqueta * q
        nombre = Lugar(x: x, y: y - 1.5 * q, k: q)
        anchoDelNombre = renglones == 1 ? util / q : Acomodo.parejo(palabras, hasta: util / q)
        y += delNombre(renglones) * q
        let altoDeLaFila = max(columna * q, lado)
        var yc = y + (altoDeLaFila - columna * q) / 2
        yDelBoton = y + (altoDeLaFila - lado) / 2
        if hayCaja { caja = Lugar(x: x - 9 * q, y: yc + 8 * q, k: q); yc += 44 * q }
        circulos = Lugar(x: x, y: yc + 10 * q, k: q)
        chips = Lugar(x: x + alLado * q, y: yc + 11 * q, k: q)
        y += altoDeLaFila
        if enOtroRenglon { chips = Lugar(x: x, y: y + 6 * q, k: q); y += 28 * q }
        if m.abajo != nil { renglon = Lugar(x: x, y: y + 5 * q, k: q); y += 22 * q }
        if conNota { nota = Lugar(x: x, y: y + 5 * q, k: q); y += 22 * q }
        alto = m.grupo != nil ? Acomodo.tope : min(Acomodo.tope, y + Acomodo.abajo)
    }

    static func mideNombre(_ t: String) -> CGFloat { ancho(t, 31, .black, -0.9) + 1 }
    static func mideChips(_ chips: [String]) -> CGFloat { chips.isEmpty ? 0 : chips.reduce(CGFloat(chips.count - 1) * 6) { $0 + ancho($1, 13, .heavy) + 16 } }
    /// La cuenta mide lo que mide su texto de ahora (los dígitos son todos del mismo ancho).
    static func mideCuenta(_ c: Momento.Cuenta, _ tam: CGFloat, _ peso: UIFont.Weight, _ tracking: CGFloat) -> CGFloat {
        let s: Double
        switch c {
        case .baja(let fin): s = fin / 1000 - Date().timeIntervalSince1970
        case .sube(let desde): s = Date().timeIntervalSince1970 - desde / 1000
        case .quieta(let q): s = q
        }
        return ancho(tiempoQuieto(s), tam, peso, tracking, digitos: true) + 2
    }
    static func mideCaja(_ m: Momento) -> CGFloat {
        if let c = m.cuenta { return mideCuenta(c, 31, .heavy, -1) + 21 }
        guard !m.numeros.isEmpty else { return 0 }
        return m.numeros.reduce(CGFloat(m.numeros.count - 1) * 13 + 21) { suma, x in
            suma + ancho(x.n, 31, .heavy, -1, digitos: true) + (x.unidad.isEmpty ? 0 : 3 + ancho(x.unidad, 14.5, .bold))
        }
    }
    /// En cuántos renglones queda el nombre (99 si una palabra sola no cabe).
    static func parte(_ palabras: [String], en W: CGFloat) -> Int {
        var r = 1
        var linea = ""
        for p in palabras {
            let junto = linea.isEmpty ? p : "\(linea) \(p)"
            if mideNombre(junto) <= W { linea = junto; continue }
            if linea.isEmpty || mideNombre(p) > W { return 99 }
            r += 1
            linea = p
        }
        return r
    }
    /// El ancho más angosto con el que sigue en dos renglones: así quedan parejos.
    static func parejo(_ palabras: [String], hasta W: CGFloat) -> CGFloat {
        guard palabras.count > 2 else { return W }
        let cortes = (1..<palabras.count).map { i in max(mideNombre(palabras[..<i].joined(separator: " ")), mideNombre(palabras[i...].joined(separator: " "))) }
        return min(W, (cortes.min() ?? W) + 2)
    }
}

/// Los dibujos de los botones, en un cuadro de 24.
private struct Trazo: Shape {
    enum Cual: CaseIterable { case listo, sigue, play, abre, baja }
    let cual: Cual
    func path(in r: CGRect) -> Path {
        var p = Path()
        switch cual {
        case .listo: p.move(to: CGPoint(x: 5, y: 13)); p.addLine(to: CGPoint(x: 10, y: 18)); p.addLine(to: CGPoint(x: 19, y: 7))
        case .sigue: p.move(to: CGPoint(x: 9, y: 5)); p.addLine(to: CGPoint(x: 16, y: 12)); p.addLine(to: CGPoint(x: 9, y: 19))
        case .play: p.move(to: CGPoint(x: 8, y: 5.5)); p.addLine(to: CGPoint(x: 8, y: 18.5)); p.addLine(to: CGPoint(x: 18.5, y: 12)); p.closeSubpath()
        case .abre:
            p.move(to: CGPoint(x: 7, y: 17)); p.addLine(to: CGPoint(x: 17, y: 7))
            p.move(to: CGPoint(x: 9, y: 7)); p.addLine(to: CGPoint(x: 17, y: 7)); p.addLine(to: CGPoint(x: 17, y: 15))
        case .baja:
            p.move(to: CGPoint(x: 5, y: 3)); p.addLine(to: CGPoint(x: 5, y: 12))
            p.addQuadCurve(to: CGPoint(x: 9, y: 16), control: CGPoint(x: 5, y: 16)); p.addLine(to: CGPoint(x: 20, y: 16))
            p.move(to: CGPoint(x: 15, y: 11)); p.addLine(to: CGPoint(x: 20, y: 16)); p.addLine(to: CGPoint(x: 15, y: 21))
        }
        return p.applying(CGAffineTransform(scaleX: r.width / 24, y: r.height / 24))
    }
}

/// Un trazo ya pintado: `lado` del cuadro y `grueso` en medidas de ese cuadro de 24.
private struct Dibujo: View {
    let cual: Trazo.Cual
    let lado: CGFloat
    var grueso: CGFloat = 4.4
    let color: Color
    var body: some View {
        ZStack {
            if cual == .play { Trazo(cual: cual).fill(color) }
            Trazo(cual: cual).stroke(color, style: StrokeStyle(lineWidth: (cual == .play ? 2.4 : grueso) * lado / 24, lineCap: .round, lineJoin: .round))
        }
        .frame(width: lado, height: lado)
    }
}

// MARK: Los movimientos

/// Las curvas del prototipo. En iOS 16 el sistema las ignora y usa la suya. `nil`: nada se desplaza («Reducir movimiento», o la pantalla siempre encendida atenuada).
private enum Mueve {
    static let acomodo = Animation.timingCurve(0.23, 1, 0.32, 1, duration: 1.8)
    static let destello = Animation.timingCurve(0.3, 0.7, 0.2, 1, duration: 0.46)
    static func entra(_ quieto: Bool) -> AnyTransition {
        quieto ? .opacity : .asymmetric(insertion: .opacity.animation(acomodo.delay(0.54)), removal: .opacity.animation(.easeOut(duration: 0.6)))
    }
}

/// LO QUE CAMBIA CON EL EJERCICIO (arreglo del 25 dic 2026): lo viejo sale a la izquierda y lo nuevo entra desde la derecha, uno detrás del otro. Es la forma que Apple documenta
/// para Live Activities: `.id`, `.transition(.push(from:))` y `.animation(_:value:)` en la vista. Con la animación pegada a la transición, el iPhone solo desvanecía los dos en el
/// mismo lugar y se leían encimados. Los dos ocupan el mismo ancho (`ancho`): por eso nunca se tocan. Si `llave` no cambia, no se mueve nada.
private struct Modo: EnvironmentKey { static let defaultValue = 0 }
private extension EnvironmentValues { var modo: Int { get { self[Modo.self] } set { self[Modo.self] = newValue } } }

private struct Pasa<V: View>: View {
    @Environment(\.modo) private var modo
    let llave: String
    let ancho: CGFloat
    let quieto: Bool
    @ViewBuilder let vista: () -> V
    var body: some View {
        let curva: Animation = modo == 1 || modo >= 4 ? .easeOut(duration: 1.5) : Mueve.acomodo
        if modo == 0 || modo >= 4 {
            ZStack(alignment: .topLeading) {
                vista().frame(width: ancho, alignment: .topLeading).id(llave).transition(.push(from: .trailing))
            }.animation(curva, value: llave).clipped()
        } else {
            ZStack(alignment: .topLeading) {
                vista().frame(width: ancho, alignment: .topLeading).id(llave).transition(.push(from: .trailing))
            }.animation(curva, value: llave)
        }
    }
}

/// El círculo que se llena al tocar «✓».
private struct DelCirculo {
    /// Dónde está, desde el centro del botón; lo que mide lleno y lo que mide con su anillo.
    let dx: CGFloat, dy: CGFloat, lado: CGFloat, anillo: CGFloat
    /// Faltan ejercicios de la vuelta: al entrar el que sigue, regresa a su anillo. Si no, la tarjeta nueva ya lo trae lleno en el mismo lugar.
    let regresa: Bool
    var alCambiar: AnyTransition { .asymmetric(insertion: .identity, removal: regresa ? .opacity : .identity) }
}

/// EL TOQUE RESPONDE AL INSTANTE (iOS 17). Apple cambia el aspecto de un `Toggle` en cuanto se toca, sin esperar a la app; por eso lo que se ve al tocar vive en su estilo.
/// Con descanso (o el final) después: el botón se pone verde con ✓ blanco y sale el destello. Sin descanso: solo se hunde, y sale el destello. La tarjeta nueva lo apaga.
/// El círculo de esa serie (o vuelta) se llena ahí mismo con su ✓ y un latido; así se ve la respuesta mientras el iPhone cambia la tarjeta.
@available(iOS 17.0, *)
private struct AlTocar: ToggleStyle {
    let lado: CGFloat
    let tinte: Color
    /// ✓: con destello y con el círculo de esa serie. «›» y ▶ solo se hunden.
    let marca: Bool
    let despues: String
    /// Dónde está el círculo de esta serie, desde el centro del botón, y su tamaño.
    let circulo: DelCirculo?
    let clave: String
    let quieto: Bool

    func makeBody(configuration: Configuration) -> some View {
        let on = configuration.isOn
        let verde = marca && despues != "serie"
        Circle().fill(Color.white.opacity(0.001))
            .frame(width: lado, height: lado)
            .contentShape(Circle())
            .overlay {
                ZStack {
                    // Tapa el anillo de abajo. Va detrás del destello para que no se note.
                    if marca, let c = circulo {
                        Circle().fill(tinte).frame(width: c.anillo + 1.5, height: c.anillo + 1.5).offset(x: c.dx, y: c.dy)
                            .opacity(on ? 1 : 0).animation(nil, value: on)
                            .id("a.\(clave)").transition(c.alCambiar)
                    }
                    if marca && !quieto {
                        Circle().fill(.white).frame(width: 760, height: 760)
                            .scaleEffect(on ? 1 : 0.001).opacity(on ? 0 : 0.34)
                            .animation(on ? Mueve.destello : nil, value: on)
                            // Si la tarjeta nueva llega antes de que acabe, este destello termina de irse solo en vez de cortarse.
                            .id(clave).transition(.asymmetric(insertion: .identity, removal: .opacity))
                    }
                    ZStack {
                        if verde {
                            Circle().fill(verdeDescanso)
                            Circle().strokeBorder(.white, lineWidth: 3)
                            Dibujo(cual: .listo, lado: lado * 28 / 58, color: .white)
                        } else {
                            Circle().strokeBorder(tinte, lineWidth: 2.5)
                        }
                    }
                    .frame(width: lado, height: lado)
                    .opacity(on ? 1 : 0)
                    if marca, let c = circulo {
                        ZStack {
                            Circle().fill(.white)
                            if c.lado >= 14 { Dibujo(cual: .listo, lado: c.lado * 2 / 3, grueso: 4.8, color: tinte) }
                        }
                        .frame(width: c.lado, height: c.lado)
                        // El latido, en 0.3 s: crece de más y regresa a su tamaño (1.28 × 0.78 = 1).
                        .scaleEffect(on || quieto ? 1.28 : 0.4).animation(quieto ? nil : .easeOut(duration: 0.9), value: on)
                        .scaleEffect(on || quieto ? 1 / 1.28 : 1).animation(quieto ? nil : .easeInOut(duration: 0.9).delay(0.9), value: on)
                        .offset(x: c.dx, y: c.dy)
                        .opacity(on ? 1 : 0).animation(quieto ? nil : .easeOut(duration: 0.08), value: on)
                        .id("c.\(clave)").transition(c.alCambiar)
                    }
                }
                .fixedSize()
                .animation(.easeOut(duration: 0.16), value: on)
                .allowsHitTesting(false)
            }
    }
}

// MARK: Las piezas

/// El recuadro hundido de los números: azul marino al 20 %, sombra adentro arriba y una línea blanca abajo.
private struct Hundido: View {
    var body: some View {
        let forma = RoundedRectangle(cornerRadius: 13, style: .continuous)
        ZStack {
            forma.stroke(.white.opacity(0.2), lineWidth: 1).offset(y: 0.5)
                .mask(LinearGradient(stops: [.init(color: .clear, location: 0.6), .init(color: .black, location: 1)], startPoint: .top, endPoint: .bottom).padding(-2))
            forma.fill(Color(red: 4 / 255, green: 12 / 255, blue: 60 / 255).opacity(0.2)
                .shadow(.inner(color: Color(red: 4 / 255, green: 10 / 255, blue: 50 / 255).opacity(0.36), radius: 2, x: 0, y: 2)))
        }
    }
}

private struct TextoDeCuenta: View {
    let cuenta: Momento.Cuenta
    var body: some View {
        switch cuenta {
        case .baja(let fin): Text(timerInterval: Date.now...max(hora(fin), Date.now.addingTimeInterval(1)), countsDown: true)
        case .sube(let desde): Text(hora(desde), style: .timer)
        case .quieta(let s): Text(tiempoQuieto(s))
        }
    }
}

private struct CajaDeNumeros: View {
    let m: Momento
    let ancho: CGFloat
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 13) {
            if let c = m.cuenta {
                TextoDeCuenta(cuenta: c).font(.system(size: 31, weight: .heavy)).tracking(-1).monospacedDigit()
                    .multilineTextAlignment(.leading).frame(width: ancho - 21, alignment: .leading)
            } else {
                ForEach(Array(m.numeros.enumerated()), id: \.offset) { _, x in
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text(x.n).font(.system(size: 31, weight: .heavy)).tracking(-1).monospacedDigit()
                        if !x.unidad.isEmpty { Text(x.unidad).font(.system(size: 14.5, weight: .bold)).foregroundStyle(.white.opacity(0.88)) }
                    }
                }
            }
        }
        .foregroundStyle(.white).lineLimit(1).contentTransition(.identity)
        .fixedSize()
        .padding(.leading, 9)
        .frame(width: ancho, height: 36, alignment: .leading)
        .background(Hundido())
    }
}

/// Un círculo por serie, vuelta o tramo. Cada uno trae todos sus dibujos y solo cambia cuál se ve: así iOS lo reconoce como el mismo al avanzar.
private struct Circulos: View {
    let c: EntrenoAtributos.ContentState.Circulos
    let fila: FilaDeCirculos
    let corre: ClosedRange<Date>?
    let lleno: Double?
    let tinte: Color
    var body: some View {
        ZStack(alignment: .topLeading) {
            if fila.barra {
                let hecho = fila.ancho * CGFloat(max(0, c.ahora - 1)) / CGFloat(max(1, c.total))
                Capsule().fill(.white.opacity(0.3)).frame(width: fila.ancho, height: 6).offset(y: 9)
                Capsule().fill(.white).frame(width: max(6, hecho), height: 6).offset(y: 9)
                Circle().fill(.white).frame(width: 14, height: 14).offset(x: min(fila.ancho - 14, max(0, hecho - 7)), y: 5)
            } else {
                ForEach(Array(fila.centros.enumerated()), id: \.offset) { i, x in
                    uno(hecha: i + 1 < c.ahora, ahora: i + 1 == c.ahora).frame(width: 30, height: 30).offset(x: x - 15, y: -3)
                }
            }
        }
        .frame(width: max(fila.ancho, 1), height: 24, alignment: .topLeading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(c.que ?? "Serie") \(c.ahora) de \(c.total)")
    }

    private func uno(hecha: Bool, ahora: Bool) -> some View {
        let tiempo = ahora && (corre != nil || lleno != nil)
        return ZStack {
            Circle().strokeBorder(.white.opacity(0.5), lineWidth: 2).frame(width: fila.lado, height: fila.lado).opacity(hecha || ahora ? 0 : 1)
            ZStack {
                Circle().fill(.white)
                if fila.lado >= 14 { Dibujo(cual: .listo, lado: fila.lado * 2 / 3, grueso: 4.8, color: tinte) }
            }
            .frame(width: fila.lado, height: fila.lado).opacity(hecha ? 1 : 0)
            // El que se acaba de llenar al tocar no se vuelve a pintar: cambia de golpe, debajo de la palomita que ya se ve.
            .animation(hecha ? nil : Mueve.acomodo, value: c.ahora)
            ZStack {
                Circle().fill(.white.opacity(0.3)).frame(width: fila.lado - 4, height: fila.lado - 4)
                Circle().strokeBorder(.white.opacity(tiempo ? 0.3 : 1), lineWidth: fila.grueso)
                // iOS no deja llenar el centro con el tiempo (sus barras de tiempo no aceptan otro dibujo): se llena el anillo.
                if tiempo {
                    if let r = corre {
                        ProgressView(timerInterval: r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }.progressViewStyle(.circular).tint(.white)
                    } else {
                        Circle().inset(by: fila.grueso / 2).trim(from: 0, to: lleno ?? 0).stroke(.white, style: StrokeStyle(lineWidth: fila.grueso, lineCap: .round)).rotationEffect(.degrees(-90))
                    }
                }
            }
            .frame(width: fila.anillo, height: fila.anillo).opacity(ahora ? 1 : 0)
            .animation(hecha ? nil : Mueve.acomodo, value: c.ahora)
        }
    }
}

/// El botón grande. El círculo blanco y su dibujo son siempre la misma pieza; encima va lo que se toca (nada, si solo abre la app).
private struct BotonGrande: View {
    let m: Momento
    let clave: String
    let lado: CGFloat
    let tinte: Color
    let circulo: DelCirculo?
    let quieto: Bool
    var body: some View {
        ZStack {
            Circle().fill(.white)
            ForEach([Trazo.Cual.listo, .sigue, .play, .abre], id: \.self) { t in
                Dibujo(cual: t, lado: lado * 28 / 58, color: tinte).opacity(t == m.trazo ? 1 : 0)
            }
            if #available(iOS 17.0, *), let accion = m.accion {
                Toggle(isOn: false, intent: BotonDelEntreno(accion: accion, clave: clave)) { EmptyView() }
                    .toggleStyle(AlTocar(lado: lado, tinte: tinte, marca: accion == "serieHecha", despues: m.despues, circulo: circulo, clave: clave, quieto: quieto))
                    .accessibilityLabel(accion == "serieHecha" ? "Serie hecha" : accion == "seguir" ? "Seguir" : "Empezar ya")
            }
        }
        .frame(width: lado, height: lado)
    }
}

private struct Raiz: ViewModifier {
    let modo: Int
    let momento: String
    func body(content: Content) -> some View {
        if modo == 2 || modo >= 4 { content } else { content.animation(nil, value: momento) }
    }
}

private struct TarjetaDeEntreno: View {
    let estado: EntrenoAtributos.ContentState
    let vieja: Bool
    /// El ancho con el que se decide qué cabe. La tarjeta de verdad mide lo mismo o un poco más: nunca se sale nada.
    var anchoSeguro: CGFloat = min(UIScreen.main.bounds.width, UIScreen.main.bounds.height, 430) - 32
    @Environment(\.accessibilityReduceMotion) private var reducir
    @Environment(\.isLuminanceReduced) private var atenuada
    @Environment(\.modo) private var modo
    private var ct: ContentTransition { modo == 5 ? .interpolate : .identity }
    private func ent(_ q: Bool) -> AnyTransition { modo >= 3 ? .identity : Mueve.entra(q) }

    var body: some View {
        let m = Momento(estado, vieja: vieja)
        let a = Acomodo(m, ancho: anchoSeguro)
        let quieto = reducir || atenuada
        let tinte = colorDeEntreno(estado, vieja: vieja)
        let momento = "\(estado.estado ?? "")\(estado.clave ?? "")\(vieja)"
        GeometryReader { g in
            piezas(m, a, g.size.width, tinte, quieto)
                .frame(width: g.size.width, height: a.alto, alignment: .topLeading)
                .animation(quieto ? nil : Mueve.acomodo, value: momento)
        }
        // El alto cambia DE GOLPE aquí (`nil`), y solo el iPhone encoge o estira la tarjeta. Si no se dice, él también anima este alto, centrado: en el iPhone simulado
        // (25 dic 2026) el contenido brincaba 12 pt y abajo asomaba una franja. Lo de adentro trae su propia animación.
        .frame(height: a.alto, alignment: .top)
        .background { tinte.frame(height: 480).animation(quieto ? nil : Mueve.acomodo, value: momento) }
        .modifier(Raiz(modo: modo, momento: momento))
        .overlay(alignment: .bottomTrailing) { Text("\(modo) " + (quieto ? "QUIETO" : "mueve")).font(.system(size: 20)).foregroundStyle(.yellow) }
    }

    private func en(_ l: Acomodo.Lugar) -> some ViewModifier { Puesta(l: l) }

    @ViewBuilder
    private func piezas(_ m: Momento, _ a: Acomodo, _ W: CGFloat, _ tinte: Color, _ quieto: Bool) -> some View {
        let clave = estado.clave ?? ""
        let xb = W - Acomodo.derecha - a.lado
        let util = W - Acomodo.izquierda - Acomodo.derecha
        let descansa = m.clase == .descanso, final = m.clase == .final
        ZStack(alignment: .topLeading) {
            if let c = m.circulos, let f = a.fila {
                Pasa(llave: m.grupo ?? m.nombre, ancho: util / a.circulos.k, quieto: quieto) { Circulos(c: c, fila: f, corre: m.corre, lleno: m.lleno, tinte: tinte) }
                    .modifier(en(a.circulos)).transition(ent(quieto))
            }
            // El botón va antes que los textos para que su destello quede detrás de ellos, y después de los círculos para llenar el de esta serie al tocar.
            BotonGrande(m: m, clave: clave, lado: a.lado, tinte: tinte, circulo: delCirculo(m, a, xb), quieto: quieto).offset(x: xb, y: a.yDelBoton)

            if final {
                ZStack { Circle().fill(verdeDescanso); Dibujo(cual: .listo, lado: 34, grueso: 4.2, color: .white) }
                    .frame(width: 62, height: 62).offset(x: Acomodo.izquierda, y: 27).transition(Mueve.entra(quieto)).accessibilityHidden(true)
            }
            if let t = m.etiqueta {
                etiqueta(t, m.deMas).frame(width: util / a.etiqueta.k, height: 15, alignment: .leading).modifier(en(a.etiqueta)).transition(Mueve.entra(quieto))
            }
            if !m.nombre.isEmpty {
                Pasa(llave: m.nombre, ancho: util / a.nombre.k, quieto: quieto) {
                    Text(m.nombre).font(.system(size: final ? 27 : 31, weight: .black)).tracking(final ? -0.7 : -0.9)
                        .foregroundStyle(.white).lineLimit(final ? 2 : a.renglones).truncationMode(.tail).multilineTextAlignment(.leading).contentTransition(ct)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(width: a.anchoDelNombre, alignment: .topLeading)
                }
                .modifier(en(a.nombre)).transition(ent(quieto))
            }
            if m.clase == .serie, a.anchoDeLaCaja > 0 {
                let columna = (util - a.lado) / a.caja.k
                Pasa(llave: m.llaveDeLaCaja, ancho: columna, quieto: quieto) { CajaDeNumeros(m: m, ancho: a.anchoDeLaCaja) }
                    // Al entrar no pasa por encima del botón.
                    .mask(alignment: .topLeading) { Rectangle().frame(width: columna + 60, height: 60).offset(x: -60, y: -12) }
                    .modifier(en(a.caja)).transition(ent(quieto))
            }
            if descansa, let c = m.cuenta {
                TextoDeCuenta(cuenta: c).font(.system(size: 60, weight: .black)).tracking(-2.4).monospacedDigit().foregroundStyle(.white)
                    .lineLimit(1).minimumScaleFactor(0.6).multilineTextAlignment(.leading).contentTransition(.identity)
                    .frame(width: xb - (m.mas15 ? 54 : 0) - 10 - a.reloj.x, height: 72, alignment: .leading)
                    .modifier(en(a.reloj)).transition(Mueve.entra(quieto))
            }
            if m.mas15 {
                masQuince(clave).offset(x: xb - 54, y: a.yDelBoton + 7).transition(Mueve.entra(quieto))
            }
            if descansa, !m.nombre.isEmpty {
                Dibujo(cual: .baja, lado: 20, grueso: 3.2, color: .white.opacity(0.8)).offset(x: Acomodo.izquierda, y: 90).transition(Mueve.entra(quieto)).accessibilityLabel("Sigue")
            }
            if !a.losChips.isEmpty {
                Pasa(llave: a.losChips.joined(separator: "·"), ancho: util / a.chips.k, quieto: quieto) { HStack(spacing: 6) {
                    ForEach(a.losChips, id: \.self) { c in
                        Text(c).font(.system(size: 13, weight: .heavy)).foregroundStyle(.white).lineLimit(1).fixedSize()
                            .padding(.horizontal, 8).frame(height: 22).background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.white.opacity(0.18)))
                    }
                } }
                .modifier(en(a.chips)).transition(Mueve.entra(quieto))
            }
            if let t = m.abajo {
                let largo = (final ? xb - 103 : util) / a.renglon.k
                Pasa(llave: t, ancho: largo, quieto: quieto) { renglon(t, final ? 14.5 : 13.5, fuerte: true).frame(width: largo, alignment: .leading) }.modifier(en(a.renglon)).transition(ent(quieto))
            }
            if a.conNota, let t = m.nota {
                Pasa(llave: t, ancho: util / a.nota.k, quieto: quieto) { renglon(t, 13.5, fuerte: false).frame(width: util / a.nota.k, alignment: .leading) }.modifier(en(a.nota)).transition(Mueve.entra(quieto))
            }
        }
    }

    /// El círculo de la serie que se marca, desde el centro del botón. En un grupo es el de la vuelta, y se llena con cada ejercicio.
    private func delCirculo(_ m: Momento, _ a: Acomodo, _ xb: CGFloat) -> DelCirculo? {
        guard let c = m.circulos, let f = a.fila, !f.barra, f.centros.indices.contains(c.ahora - 1) else { return nil }
        let k = a.circulos.k
        return DelCirculo(dx: a.circulos.x + f.centros[c.ahora - 1] * k - (xb + a.lado / 2), dy: a.circulos.y + 12 * k - (a.yDelBoton + a.lado / 2),
                          lado: f.lado * k, anillo: f.anillo * k, regresa: estado.superserie == true)
    }

    private func etiqueta(_ t: String, _ deMas: Double?) -> some View {
        let texto = deMas.map { Text("\(t) +") + Text(hora($0), style: .timer) } ?? Text(t)
        return texto.textCase(.uppercase).font(.system(size: 12, weight: .heavy)).tracking(0.9).monospacedDigit().foregroundStyle(.white.opacity(0.88))
            .lineLimit(1).multilineTextAlignment(.leading).contentTransition(.identity)
    }

    private func renglon(_ t: String, _ tam: CGFloat, fuerte: Bool) -> some View {
        Text(t).font(.system(size: tam, weight: fuerte ? .bold : .semibold)).foregroundStyle(.white.opacity(fuerte ? 1 : 0.92)).lineLimit(1).truncationMode(.tail).contentTransition(ct)
    }

    @ViewBuilder
    private func masQuince(_ clave: String) -> some View {
        let dibujo = Circulo(lado: 44, blanco: false) { Text("+15").font(.system(size: 14, weight: .black)).foregroundStyle(.white) }
        if #available(iOS 17.0, *) {
            Button(intent: BotonDelEntreno(accion: "mas15", clave: clave)) { dibujo }.buttonStyle(.plain).accessibilityLabel("Quince segundos más")
        } else {
            dibujo
        }
    }
}

/// En su lugar y a su escala, desde la esquina de arriba a la izquierda.
private struct Puesta: ViewModifier {
    let l: Acomodo.Lugar
    func body(content: Content) -> some View { content.scaleEffect(l.k, anchor: .topLeading).offset(x: l.x, y: l.y) }
}

// MARK: - La isla dinámica (igual que siempre)

private func iconoDeEntreno(_ e: EntrenoAtributos.ContentState, vieja: Bool) -> String {
    if vencida(e, vieja: vieja) { return "bolt.fill" }
    switch e.estado {
    case "descanso": return "timer"
    case "terminado": return "checkmark.seal.fill"
    default: return "dumbbell.fill"
    }
}

/// Lo que hay que hacer, con las unidades chicas: «8 reps · 80 kg».
private func textoDePiezas(_ piezas: [EntrenoAtributos.ContentState.Pieza], grande: CGFloat = 27, chica: CGFloat = 14) -> Text {
    piezas.reduce(Text("")) { suma, p in
        p.u == true
            ? suma + Text(p.t).font(.system(size: chica, weight: .heavy)).foregroundColor(Color.white.opacity(0.72))
            : suma + Text(p.t).font(.system(size: grande, weight: .heavy)).foregroundColor(Color.white.opacity(0.95))
    }
}

/// La cuenta regresiva (o hacia arriba si no hay fin), para la isla chica.
private struct TiempoDeEntreno: View {
    let estado: EntrenoAtributos.ContentState
    let vieja: Bool
    var body: some View {
        if let fin = estado.finMs {
            let hasta = Date(timeIntervalSince1970: fin / 1000)
            if vencida(estado, vieja: vieja) {
                Text(hasta, style: .timer).monospacedDigit()
            } else {
                Text(timerInterval: Date.now...max(hasta, Date.now.addingTimeInterval(1)), countsDown: true).monospacedDigit()
            }
        } else if let inicio = estado.inicioMs {
            Text(Date(timeIntervalSince1970: inicio / 1000), style: .timer).monospacedDigit()
        } else {
            Text(estado.pie ?? "").lineLimit(1)
        }
    }
}

/// Un círculo de botón: blanco (el principal) o blanco al 22 % («+15»).
private struct Circulo<Contenido: View>: View {
    let lado: CGFloat
    let blanco: Bool
    @ViewBuilder let contenido: () -> Contenido
    var body: some View {
        contenido().frame(width: lado, height: lado).background(Circle().fill(blanco ? Color.white : Color.white.opacity(0.22)))
    }
}

/// Los botones de la isla, a la derecha: ✓ (serie hecha), «+15» y › (empezar ya), solo › si se acabó el descanso, ↗ al final (abre la app).
/// Desde iOS 17 hacen lo mismo que en la app sin despertarla (`BotonDelEntreno`); antes solo se ven (tocar la tarjeta abre la app).
private struct BotonesDeEntreno: View {
    let estado: EntrenoAtributos.ContentState
    let vieja: Bool
    var chico: Bool = false
    var body: some View {
        let tinte = colorDeEntreno(estado, vieja: vieja)
        let lado: CGFloat = chico ? 44 : 58
        let ladoChico: CGFloat = chico ? 40 : 54
        let clave = estado.clave ?? ""
        HStack(spacing: 8) {
            if estado.estado == "terminado" || estado.abrir == true {
                Circulo(lado: lado, blanco: true) { Image(systemName: "arrow.up.right").font(.system(size: chico ? 17 : 21, weight: .black)).foregroundStyle(tinte) }
            } else if estado.estado == "descanso" {
                if !vencida(estado, vieja: vieja), estado.finMs != nil {
                    boton("mas15", clave) { Circulo(lado: ladoChico, blanco: false) { Text("+15").font(.system(size: chico ? 13 : 15, weight: .black)).foregroundStyle(.white) } }
                }
                boton("empezarYa", clave) { Circulo(lado: lado, blanco: true) { Image(systemName: "chevron.right").font(.system(size: chico ? 19 : 24, weight: .black)).foregroundStyle(tinte) } }
            } else {
                boton("serieHecha", clave) { Circulo(lado: lado, blanco: true) { Image(systemName: "checkmark").font(.system(size: chico ? 19 : 24, weight: .black)).foregroundStyle(tinte) } }
            }
        }
    }

    @ViewBuilder
    private func boton<Dibujo: View>(_ accion: String, _ clave: String, @ViewBuilder dibujo: () -> Dibujo) -> some View {
        if #available(iOS 17.0, *) {
            Button(intent: BotonDelEntreno(accion: accion, clave: clave)) { dibujo() }.buttonStyle(.plain)
        } else {
            dibujo()
        }
    }
}

/// La isla grande: el nombre y qué hacer (o la cuenta).
private struct IslaDeEntreno: View {
    let estado: EntrenoAtributos.ContentState
    let vieja: Bool
    var body: some View {
        let e = estado
        VStack(alignment: .leading, spacing: 2) {
            if vencida(e, vieja: vieja) {
                Text("¡Vamos!").font(.system(size: 22, weight: .black)).foregroundStyle(.white)
            } else {
                Text(e.estado == "descanso" ? (e.etiqueta ?? "Descanso") : (e.ejercicio ?? e.titulo)).font(.system(size: 17, weight: .heavy)).foregroundStyle(.white).lineLimit(1)
                if e.finMs != nil && (e.estado == "descanso" || e.porTiempo == true) {
                    TiempoDeEntreno(estado: e, vieja: vieja).font(.system(size: 28, weight: .black)).foregroundStyle(colorDeEntreno(e, vieja: vieja))
                } else if let p = e.queHacer, !p.isEmpty {
                    textoDePiezas(p, grande: 20, chica: 12).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Mientras la tarjeta se encoge, abajo se ve un instante el fondo que pinta el iPhone. Desde iOS 26 lo pinta con un velo blanco (7 % medido): sin esto se ve una franja más clara.
private func comoFondoDelSistema(_ c: Color) -> Color {
    guard #available(iOS 26.0, *) else { return c }
    var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
    guard UIColor(c).getRed(&r, green: &g, blue: &b, alpha: &a) else { return c }
    let sin = { (v: CGFloat) in Double(max(0, (v - 0.07) / 0.93)) }
    return Color(red: sin(r), green: sin(g), blue: sin(b))
}

struct EntrenoLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: EntrenoAtributos.self) { contexto in
            VistaBloqueada(estado: contexto.state, nombre: contexto.attributes.nombre, vieja: contexto.isStale)
                .activityBackgroundTint(contexto.state.estado != nil ? comoFondoDelSistema(colorDeEntreno(contexto.state, vieja: contexto.isStale))
                    : (contexto.state.distancia != nil ? negroDeTarjeta : Color(red: 0.07, green: 0.08, blue: 0.11)))
        } dynamicIsland: { contexto in
            let e = contexto.state
            let vieja = contexto.isStale
            // En pausa la isla dice lo de siempre (título, «En pausa» y su ícono ámbar): solo cambia la tarjeta.
            let deEntreno = e.estado != nil && e.estado != "pausa"
            let tinte = deEntreno ? colorDeEntreno(e, vieja: vieja) : color(e.tipo)
            let simbolo = deEntreno ? iconoDeEntreno(e, vieja: vieja) : icono(e.tipo)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: simbolo).font(.title2).foregroundStyle(tinte)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if deEntreno {
                        BotonesDeEntreno(estado: e, vieja: vieja, chico: true)
                    } else {
                        Tiempo(estado: e).font(.system(size: 28, weight: .heavy, design: .rounded)).foregroundStyle(tinte)
                    }
                }
                DynamicIslandExpandedRegion(.center) {
                    if deEntreno {
                        IslaDeEntreno(estado: e, vieja: vieja)
                    } else {
                        Text(e.titulo).font(.headline).lineLimit(1)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if deEntreno {
                        Text(vieja ? (e.vencido ?? "") : (e.siguiente ?? e.pie ?? "")).font(.subheadline.weight(.semibold)).foregroundStyle(.white.opacity(0.8)).lineLimit(1)
                    } else {
                        Text(e.detalle.isEmpty ? (e.distancia ?? "") : e.detalle).font(.subheadline).lineLimit(1)
                    }
                }
            } compactLeading: {
                Image(systemName: simbolo).foregroundStyle(tinte)
            } compactTrailing: {
                if deEntreno {
                    TiempoDeEntreno(estado: e, vieja: vieja).frame(maxWidth: 56).foregroundStyle(tinte)
                } else {
                    Tiempo(estado: e).frame(maxWidth: 56).foregroundStyle(tinte)
                }
            } minimal: {
                Image(systemName: simbolo).foregroundStyle(tinte)
            }
        }
    }
}
