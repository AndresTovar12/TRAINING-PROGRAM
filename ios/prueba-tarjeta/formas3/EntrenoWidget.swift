import ActivityKit
import SwiftUI
import WidgetKit

// Solo para la prueba: el mismo cambio de nombre, movido de diez formas, en cámara lenta. La que el iPhone respete es la que usa la tarjeta.
private let lenta = Animation.easeOut(duration: 1.5)

private struct Fila<V: View>: View {
    let n: Int
    @ViewBuilder let v: () -> V
    var body: some View {
        HStack(spacing: 4) {
            Text("\(n)").font(.system(size: 9, weight: .bold)).foregroundStyle(.yellow).frame(width: 14)
            v().font(.system(size: 14, weight: .heavy)).foregroundStyle(.white).lineLimit(1).frame(width: 140, height: 21, alignment: .leading).clipped()
        }
    }
}

private struct Pasa<V: View>: View {
    let llave: String
    let ancho: CGFloat
    @ViewBuilder let vista: () -> V
    var body: some View {
        ZStack(alignment: .topLeading) { vista().frame(width: ancho, alignment: .topLeading).id(llave).transition(.push(from: .trailing)) }.animation(lenta, value: llave)
    }
}
private struct Pasa2<V: View>: View {
    let llave: String
    let ancho: CGFloat
    @ViewBuilder let vista: () -> V
    var body: some View {
        vista().frame(width: ancho, alignment: .topLeading).id(llave).transition(.push(from: .trailing)).animation(lenta, value: llave)
    }
}
private struct Puesta: ViewModifier {
    func body(content: Content) -> some View { content.scaleEffect(0.95, anchor: .topLeading).offset(x: 2, y: 1) }
}
private let entra = AnyTransition.asymmetric(insertion: .opacity.animation(lenta), removal: .opacity.animation(lenta))

private struct Formas: View {
    let clave: String
    @Environment(\.accessibilityReduceMotion) private var reducir
    @Environment(\.isLuminanceReduced) private var atenuada
    private static let nombres = ["Back Squat", "Bench Press", "Bicep Curl", "Remo", "Plancha"]
    private var orden: Int {
        let todas = ["0.1.0", "1.1.0", "2.1.0", "d.2.1.0", "0.2.0", "1.2.0", "2.2.0", "d.2.2.0", "0.3.0", "1.3.0", "2.3.0", "3.1.0", "d.3.1.0", "3.2.0", "4.1.0"]
        return todas.firstIndex(of: clave) ?? 15
    }
    private func nombre(_ i: Int) -> String { Self.nombres[((i % 5) + 5) % 5] + " \(i)" }
    var body: some View {
        let k = orden, t = nombre(k)
        HStack(alignment: .top, spacing: 6) {
            VStack(alignment: .leading, spacing: 2) {
                Fila(n: 1) { Pasa(llave: t, ancho: 140) { Text(t).contentTransition(.identity) } }
                Fila(n: 2) { Pasa(llave: t, ancho: 140) { Text(t) } }
                Fila(n: 3) { GeometryReader { g in ZStack(alignment: .topLeading) { Pasa(llave: t, ancho: 140) { Text(t).contentTransition(.identity) } }.frame(width: g.size.width).animation(.easeOut(duration: 1.4), value: k) } }
                Fila(n: 4) { GeometryReader { g in ZStack(alignment: .topLeading) { Pasa2(llave: t, ancho: 140) { Text(t).contentTransition(.identity) } }.frame(width: g.size.width).animation(.easeOut(duration: 1.4), value: k) } }
                Fila(n: 5) { Pasa(llave: t, ancho: 140) { Text(t).contentTransition(.identity) }.modifier(Puesta()).transition(entra) }
                Text("lum \(atenuada ? "SI" : "no") · red \(reducir ? "SI" : "no")").font(.system(size: 9)).foregroundStyle(.yellow)
            }
            VStack(alignment: .leading, spacing: 2) {
                Fila(n: 6) { Pasa(llave: t, ancho: 140) { Text(t) }.modifier(Puesta()).transition(entra) }
                Fila(n: 7) { Pasa2(llave: t, ancho: 140) { Text(t).contentTransition(.identity) }.modifier(Puesta()).transition(entra) }
                Fila(n: 8) { Pasa2(llave: t, ancho: 140) { Text(t) }.modifier(Puesta()).transition(entra) }
                Fila(n: 9) { Pasa(llave: t, ancho: 140) { Text(t).contentTransition(.identity).fixedSize(horizontal: false, vertical: true).frame(width: 120, alignment: .topLeading) } }
                Fila(n: 10) { GeometryReader { g in ZStack(alignment: .topLeading) { Pasa2(llave: t, ancho: 140) { Text(t) }.modifier(Puesta()).transition(entra) }.frame(width: g.size.width).animation(.easeOut(duration: 1.4), value: k) } }
                Text("paso \(k)").font(.system(size: 9)).foregroundStyle(.yellow)
            }
        }
        .padding(8).frame(maxWidth: .infinity).frame(height: 150)
    }
}

struct EntrenoLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: EntrenoAtributos.self) { c in
            Formas(clave: c.state.clave ?? "").activityBackgroundTint(.black)
        } dynamicIsland: { c in
            DynamicIsland { DynamicIslandExpandedRegion(.center) { Text("x") } } compactLeading: { Text("x") } compactTrailing: { Text("x") } minimal: { Text("x") }
        }
    }
}

@main
struct Paquete: WidgetBundle {
    var body: some Widget { EntrenoLiveActivity() }
}
