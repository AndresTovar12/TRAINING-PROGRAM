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
        HStack(alignment: .top, spacing: 6) {
            VStack(alignment: .leading, spacing: 2) {
                Fila(n: 1) { Text(t).id(k).transition(.push(from: .trailing)).animation(lenta, value: k) }
                Fila(n: 2) { ZStack(alignment: .topLeading) { Text(t).frame(width: 140, alignment: .topLeading).id(k).transition(.push(from: .trailing)) }.animation(lenta, value: k) }
                Fila(n: 3) { GeometryReader { _ in ZStack(alignment: .topLeading) { Text(t).frame(width: 140, alignment: .topLeading).id(k).transition(.push(from: .trailing)) }.animation(lenta, value: k) } }
                Fila(n: 4) { Text(t).id(k).transition(.move(edge: .trailing)).animation(lenta, value: k) }
                Fila(n: 5) { Text(t).id(k).transition(.asymmetric(insertion: .push(from: .trailing), removal: .identity)).animation(lenta, value: k) }
                Text("lum \(atenuada ? "SI" : "no") · red \(reducir ? "SI" : "no")").font(.system(size: 9)).foregroundStyle(.yellow)
            }
            VStack(alignment: .leading, spacing: 2) {
                Fila(n: 6) { Text(t).id(k).transition(.asymmetric(insertion: .move(edge: .trailing), removal: .identity)).animation(lenta, value: k) }
                Fila(n: 7) { Text(t).id(k).transition(.push(from: .trailing).animation(lenta)) }
                Fila(n: 8) { Text(t).id(k).transition(.push(from: .trailing)) }
                // Tres lugares fijos que solo se mueven: el que se va, el que está y el que sigue.
                Fila(n: 9) {
                    ZStack(alignment: .leading) {
                        ForEach(0..<3, id: \.self) { lugar in
                            let d = ((lugar - k) % 3 + 3) % 3 // 0: el que está · 1: el que sigue · 2: el que se fue
                            Text(nombre(d == 0 ? k : d == 1 ? k + 1 : k - 1)).offset(x: d == 0 ? 0 : d == 1 ? 140 : -140).opacity(d == 0 ? 1 : 0)
                        }
                    }.animation(lenta, value: k)
                }
                Fila(n: 10) { Text(t).id(k).transition(.asymmetric(insertion: .opacity.animation(lenta), removal: .identity)) }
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
