import SwiftUI

/// La pantalla del reloj: lo que toca, el tiempo, el pulso y dos botones.
struct VistaDelEntreno: View {
    @EnvironmentObject var modelo: ModeloDelEntreno

    private var color: Color {
        switch modelo.tipo {
        case "descanso": return Color(red: 0.20, green: 0.78, blue: 0.55)
        case "cardio": return Color(red: 1.00, green: 0.35, blue: 0.37)
        case "pausa": return Color(red: 0.96, green: 0.65, blue: 0.14)
        default: return Color(red: 0.31, green: 0.45, blue: 1.00)
        }
    }

    private static let verde = Color(red: 0.17, green: 0.84, blue: 0.60)
    private static let ambar = Color(red: 1.00, green: 0.69, blue: 0.13)
    private static let tenue = Color(red: 0.55, green: 0.58, blue: 0.63)
    private static let gris = Color(red: 0.23, green: 0.24, blue: 0.27)

    private func mmss(_ s: Double) -> String { String(format: "%d:%02d", Int(s) / 60, Int(s) % 60) }
    private func metros(_ m: Double) -> String { m >= 1000 ? String(format: "%.2f km", m / 1000) : "\(Int(m)) m" }

    /// El botón del reloj (siempre hay uno): «Empezar», «Llegué», «Pausa» o «Seguir». Verde, salvo «Pausa» (gris).
    @ViewBuilder private func botonDelTramo(_ texto: String) -> some View {
        Button(action: { modelo.enviaAccion(texto == "Seguir" && modelo.tipo == "pausa" ? "seguir" : "listo") }) {
            Text(texto).font(.system(size: 14, weight: .black)).frame(maxWidth: .infinity)
                .foregroundStyle(texto == "Pausa" ? Color.white : Color.black)
        }
        .tint(texto == "Pausa" ? Self.gris : Self.verde)
    }

    /// LA INTERACTIVA EN LA MUÑECA (4 dic 2026, tablero «Trabajos»; pendiente de revisión). Antes de salir: el tramo, la meta y «Empezar».
    /// En el tramo: «2/4» y el pulso; el tiempo de este tramo contra la meta (verde, o ámbar si va tarde); la barra; lo que falta; y su botón.
    @ViewBuilder private func vistaDelTramo(_ t: TramoDelIphone) -> some View {
        let boton = modelo.boton ?? "Listo"
        if t.fase == "antes" || t.fase == "cuenta" {
            VStack(spacing: 6) {
                Text(t.de > 1 ? "\(modelo.titulo) · \(t.n) de \(t.de)" : modelo.titulo)
                    .font(.system(size: 11, weight: .bold)).foregroundStyle(Self.tenue).lineLimit(1)
                Text(metros(t.metaM)).font(.system(size: 30, weight: .black, design: .rounded)).monospacedDigit()
                Text("la meta").font(.system(size: 11, weight: .bold)).foregroundStyle(Self.tenue)
                botonDelTramo(boton)
            }
            .frame(maxWidth: .infinity)
        } else {
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text("\(t.n)/\(t.de)").foregroundStyle(Self.tenue)
                    Spacer()
                    if modelo.pulso > 0 { Text("♥ \(modelo.pulso)").foregroundStyle(Color(red: 1, green: 0.30, blue: 0.42)) }
                }
                .font(.system(size: 10, weight: .heavy))
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Group {
                        if let fijo = t.segFijo { Text(mmss(fijo)) }
                        else if let desde = t.desdeMs { Text(Date(timeIntervalSince1970: desde / 1000), style: .timer) }
                        else { Text("0:00") }
                    }
                    .font(.system(size: 36, weight: .heavy, design: .rounded)).monospacedDigit()
                    .foregroundStyle(t.tarde ? Self.ambar : Self.verde)
                    if let meta = t.metaS { Text("/ \(mmss(meta))").font(.system(size: 13, weight: .heavy)).foregroundStyle(Self.tenue).monospacedDigit() }
                }
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Self.gris)
                        Capsule().fill(Color.white).frame(width: g.size.width * min(1, max(0, t.parte)))
                    }
                }
                .frame(height: 4)
                .padding(.top, 4)
                Text(metros(t.faltan)).font(.system(size: 12, weight: .heavy)).monospacedDigit().frame(maxWidth: .infinity, alignment: .trailing)
                if !boton.isEmpty { botonDelTramo(boton) }
            }
        }
    }

    // Fila 15 del plan (4 dic 2026): al deslizar a la derecha, los controles de siempre (Pausa, Saltar, Terminar, Volver), también acompañando al iPhone.
    var body: some View {
        TabView(selection: $modelo.pagina) {
            ControlesDeLaSesion().tag(0)
            Group {
                if modelo.activo, modelo.tipo == "tramo", let t = modelo.tramo {
                    vistaDelTramo(t).padding(.horizontal, 4)
                } else {
                    cuerpoDeSiempre
                }
            }
            .tag(1)
        }
        .tabViewStyle(.page)
    }

    private var cuerpoDeSiempre: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text(modelo.titulo)
                    .font(.headline)
                    .lineLimit(2)
                if let fin = modelo.finMs {
                    Text(timerInterval: Date.now...max(Date(timeIntervalSince1970: fin / 1000), Date.now.addingTimeInterval(1)), countsDown: true)
                        .font(.system(size: 40, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(color)
                } else if let fijo = modelo.fijoS {
                    // En pausa: lo que faltaba, quieto.
                    Text(String(format: "%d:%02d", Int(fijo) / 60, Int(fijo) % 60))
                        .font(.system(size: 40, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(color)
                } else if let inicio = modelo.inicioMs {
                    Text(Date(timeIntervalSince1970: inicio / 1000), style: .timer)
                        .font(.system(size: 34, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(color)
                }
                if !modelo.detalle.isEmpty {
                    Text(modelo.detalle)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
                if modelo.pulso > 0 {
                    Label("\(modelo.pulso)", systemImage: "heart.fill")
                        .font(.title3.weight(.bold))
                        .foregroundStyle(Color(red: 1, green: 0.35, blue: 0.37))
                }
                if modelo.activo && modelo.tipo == "pausa" {
                    Button(action: { modelo.enviaAccion("seguir") }) {
                        Text("Seguir").frame(maxWidth: .infinity)
                    }
                    .tint(color)
                } else if modelo.activo {
                    // Lo mismo que dice el iPhone: «Empezar», «Llegué» o «Listo». Vacío (fin automático): sin botón, el tramo termina solo.
                    if modelo.boton != "" {
                        Button(action: { modelo.enviaAccion("listo") }) {
                            Text(modelo.boton ?? "Listo").frame(maxWidth: .infinity)
                        }
                        .tint(color)
                    }
                    Button(action: { modelo.enviaAccion("siguiente") }) {
                        Text("Siguiente").frame(maxWidth: .infinity)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 4)
    }
}
