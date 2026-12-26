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
        let x: CGFloat = k % 2 == 0 ? 0 : 70
        HStack(alignment: .top, spacing: 6) {
            VStack(alignment: .leading, spacing: 2) {
                Fila(n: 1) { Text(t).offset(x: x).animation(lenta, value: k) }
                Fila(n: 2) { Text(t).contentTransition(.identity).offset(x: x).animation(lenta, value: k) }
                Fila(n: 3) { Text("Fijo").offset(x: x).animation(lenta, value: k) }
                Fila(n: 4) { Text("Fijo").contentTransition(.identity).offset(x: x).animation(lenta, value: k) }
                Fila(n: 5) { ZStack { Text("Fijo").id(1).transition(.push(from: .trailing)) }.offset(x: x).animation(lenta, value: k) }
                Text("lum \(atenuada ? "SI" : "no") · red \(reducir ? "SI" : "no")").font(.system(size: 9)).foregroundStyle(.yellow)
            }
            VStack(alignment: .leading, spacing: 2) {
                Fila(n: 6) { ZStack { Text("Fijo").id(1).transition(.push(from: .trailing)) }.animation(lenta, value: 1).offset(x: x).animation(lenta, value: k) }
                Fila(n: 7) { Text("Fijo").scaleEffect(x > 0 ? 0.7 : 1, anchor: .topLeading).offset(x: x).animation(lenta, value: k) }
                Fila(n: 8) { Text(t).contentTransition(.identity).id(k).transition(.push(from: .trailing)).animation(lenta, value: k) }
                Fila(n: 9) { Text(t).id(k).transition(.push(from: .trailing)).animation(lenta, value: k).animation(nil, value: k) }
                Fila(n: 10) { Circle().fill(.white).frame(width: 16, height: 16).id(1).transition(.push(from: .trailing)).offset(x: x).animation(lenta, value: k) }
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
