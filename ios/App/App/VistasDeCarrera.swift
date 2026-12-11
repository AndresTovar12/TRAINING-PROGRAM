import SwiftUI

/* LA PANTALLA DE CARRERA NATIVA (Entrega 2, 10 dic 2026): las mismas 4 vistas de `PantallaDeCarrera.jsx` (spec
   `docs/superpowers/specs/2026-11-02-pantalla-de-carrera.md`, maqueta aprobada, colores A), en SwiftUI:
     1. Antes de salir: el mapa, y abajo la actividad, «INICIAR» y «AJUSTES». La barra de la app queda debajo, a la vista y se puede tocar.
     2. Corriendo, los números: negro, el tiempo arriba en rojo, el ritmo y la distancia enormes, el pulso del reloj y «Pausar».
     3. Corriendo, el mapa: la tarjeta negra con el tiempo, el ritmo y la distancia, y «Pausar».
     4. En pausa: el mapa teñido de azul, «EN PAUSA», la tarjeta en gris, «Reanudar» y «Finalizar» (se mantiene 1 s).
   Solo dibuja lo que dice `ModeloDePantalla` y avisa lo que se toca (`acciones`). El mapa llega de fuera (`fondo`): en el iPhone el de `MapaDelTracker`; en la
   Mac, una foto (las capturas de revisión). Se adapta al ancho de cualquier iPhone: los números grandes se encogen en uno angosto (como `min(100px, 25.6vw)`).
   La letra es la del sistema (SF), muy parecida a Inter; los íconos son los de Apple más parecidos a los de la página. */

private extension Color {
    init(_ hex: UInt32, _ alfa: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alfa)
    }
}

/// Los colores de la opción A (`C` de `carrera.js`).
private enum C {
    static let tarjeta = Color(0x0B0C10)
    static let hoja = Color(0x16171C)
    static let gris = Color(0x8A8F9C)
    static let grisClaro = Color(0x9A9AA2)
    static let asa = Color(0x3A3B42)
    static let azul = Color(0x2F55F0)
    static let acento = Color(0xFF4D6A)
    static let acentoOscuro = Color(0x8A1F33)
    static let redondo = Color(0x282830, 0.92)
    static let sobreElMapa = Color(0x0A0A0E, 0.85)
    static let botonDelMapa = Color(0x0A0A0E, 0.88)
    static let prendido = Color(0x7FA0FF)
}

/// Dónde empieza el panel de abajo (para que el mapa y sus botones queden arriba de él).
private struct InicioDelPanel: PreferenceKey {
    static var defaultValue: CGFloat = .infinity
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = min(value, nextValue()) }
}

private extension View {
    /// Mide dónde empieza esta pieza (en la pantalla de carrera).
    func midePanel() -> some View {
        background(GeometryReader { g in Color.clear.preference(key: InicioDelPanel.self, value: g.frame(in: .named("carrera")).minY) })
    }
}

struct VistaDeCarrera<Fondo: View>: View {
    @ObservedObject var m: ModeloDePantalla
    let fondo: Fondo
    /// Solo en la Mac (las capturas): el espacio de la isla y de la barra de inicio del iPhone que se simula.
    var extra = EdgeInsets()

    var body: some View {
        GeometryReader { g in
            let arriba = g.safeAreaInsets.top + extra.top
            // El hosting llega siempre hasta abajo de la pantalla (el mapa nunca cambia de tamaño, revisión del build 168). Antes de salir, lo de abajo lo tapa
            // la barra de la app (queda fuera del marco, a la vista): todo va arriba de ella.
            let abajo = (m.fase == .antes && m.altoBarra > 0) ? m.altoBarra : g.safeAreaInsets.bottom + extra.bottom
            let alto = g.size.height + g.safeAreaInsets.top + g.safeAreaInsets.bottom
            contenido(ancho: g.size.width, alto: alto, arriba: arriba, abajo: abajo)
                .frame(width: g.size.width, height: alto)
                .coordinateSpace(name: "carrera")
                .onPreferenceChange(InicioDelPanel.self) { y in
                    let panel = y.isFinite ? max(0, alto - y) : 0
                    if abs(panel - m.altoDelPanel) > 0.5 { m.altoDelPanel = panel }
                }
                .ignoresSafeArea()
        }
        .preferredColorScheme(.dark)
    }

    @ViewBuilder
    private func contenido(ancho: CGFloat, alto: CGFloat, arriba: CGFloat, abajo: CGFloat) -> some View {
        let pantalla = m.pantalla
        let enMapa = pantalla != "numeros" && !m.precargando
        ZStack(alignment: .top) {
            // El mapa, siempre en el mismo lugar: el mismo desde «antes de salir» hasta finalizar.
            fondo.frame(width: ancho, height: alto)
            // La precarga (al abrir la app, sin que se vea): solo el mapa, nada encima.
            if m.precargando { EmptyView() } else {
                if pantalla == "numeros" { Color.black }
                if pantalla == "pausa" {
                    LinearGradient(stops: [.init(color: Color(0x2F55F0, 0.55), location: 0), .init(color: Color(0x14143C, 0.35), location: 0.45),
                                           .init(color: .clear, location: 0.75)], startPoint: .top, endPoint: .bottom)
                        .allowsHitTesting(false)
                }
                switch pantalla {
                case "antes": antesDeSalir(arriba: arriba, abajo: abajo)
                case "numeros": numeros(ancho: ancho, alto: alto, arriba: arriba, abajo: abajo)
                default: conMapa(arriba: arriba, abajo: abajo)
                }
                if enMapa { botonesDelMapa(arriba: arriba) }
                if m.corta { avisoDeCorta }
                if m.ajustesAbiertos { hojaDeAjustes(abajo: abajo) }
                if let a = m.aviso {
                    Text(a).font(.system(size: 14, weight: .bold)).foregroundColor(.white).multilineTextAlignment(.center)
                        .padding(.horizontal, 16).padding(.vertical, 10).background(Capsule().fill(Color(0x0A0A0E, 0.94)))
                        .padding(.horizontal, 24).padding(.top, arriba + 70)
                }
            }
        }
        .frame(width: ancho, height: alto)
        .clipped()
    }

    // MARK: Piezas

    private func redondo(_ simbolo: String, etiqueta: String, fondo: Color, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: simbolo).font(.system(size: 19, weight: .semibold)).foregroundColor(.white)
                .frame(width: 44, height: 44).background(Circle().fill(fondo))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(etiqueta)
    }

    // MARK: 1 · Antes de salir

    private func antesDeSalir(arriba: CGFloat, abajo: CGFloat) -> some View {
        ZStack(alignment: .topLeading) {
            redondo("chevron.down", etiqueta: "Cerrar", fondo: C.sobreElMapa, accion: m.acciones.minimizar)
                .padding(.top, 14 + arriba).padding(.leading, 16)
            VStack(spacing: 18) {
                Spacer(minLength: 0)
                VStack(spacing: 18) {
                    if let p = m.textoProblema {
                        HStack(spacing: 7) {
                            Circle().fill(C.gris).frame(width: 8, height: 8)
                            Text(p).font(.system(size: 12.5, weight: .bold))
                        }
                        .foregroundColor(.white).padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(C.sobreElMapa))
                    }
                    HStack(alignment: .top, spacing: 18) {
                        Button(action: m.acciones.cambiarActividad) {
                            VStack(spacing: 6) {
                                ZStack(alignment: .topTrailing) {
                                    Image(systemName: m.actividad?.simbolo ?? "figure.run").font(.system(size: 22, weight: .semibold)).foregroundColor(.white)
                                        .frame(width: 52, height: 52).background(Circle().fill(C.redondo))
                                    Image(systemName: "checkmark").font(.system(size: 9, weight: .black)).foregroundColor(.white)
                                        .frame(width: 18, height: 18).background(Circle().fill(C.azul)).overlay(Circle().stroke(Color(0x1A1A20), lineWidth: 2))
                                        .offset(x: 3, y: -3)
                                }
                                Text(m.nombre.uppercased(with: Locale(identifier: "es_MX"))).font(.system(size: 10.5, weight: .heavy)).tracking(0.6)
                                    .foregroundColor(.white).lineLimit(1).truncationMode(.tail).frame(maxWidth: 80)
                            }
                            .frame(width: 80)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Cambiar de actividad (ahora: \(m.nombre))")
                        Button(action: m.acciones.iniciar) {
                            Text("INICIAR").font(.system(size: 17, weight: .heavy)).tracking(0.3).foregroundColor(.white)
                                .frame(width: 96, height: 96).background(Circle().fill(C.azul))
                                .overlay(Circle().stroke(Color.white.opacity(0.06), lineWidth: 6).padding(-3))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Iniciar")
                        Button(action: { m.capasAbiertas = false; m.ajustesAbiertos = true }) {
                            VStack(spacing: 6) {
                                Image(systemName: "gearshape").font(.system(size: 21, weight: .semibold)).foregroundColor(.white)
                                    .frame(width: 52, height: 52).background(Circle().fill(C.redondo))
                                Text("AJUSTES").font(.system(size: 10.5, weight: .heavy)).tracking(0.6).foregroundColor(.white)
                            }
                            .frame(width: 80)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Ajustes de la carrera")
                    }
                }
                .padding(.horizontal, 16)
                // Con la barra de la app debajo (fuera de esta vista), 30 px arriba de ella; sin barra, arriba de la barra de inicio del iPhone.
                .padding(.bottom, (m.altoBarra > 0 ? 30 : 26) + abajo)
                .midePanel()
            }
            .frame(maxWidth: .infinity)
        }
    }

    // MARK: 2 · Los números

    private func numeros(ancho: CGFloat, alto: CGFloat, arriba: CGFloat, abajo: CGFloat) -> some View {
        VStack(spacing: 0) {
            ZStack {
                Text(m.tiempo).font(.system(size: 40, weight: .heavy)).monospacedDigit().tracking(-0.5).foregroundColor(C.acento)
                    .accessibilityLabel("Tiempo \(m.tiempo)")
                HStack {
                    redondo("chevron.down", etiqueta: "Minimizar", fondo: Color.white.opacity(0.12), accion: m.acciones.minimizar)
                    Spacer()
                    redondo("arrow.down.right.and.arrow.up.left", etiqueta: "Ver el mapa", fondo: .clear) { m.acciones.cambiarVista("mapa") }
                }
                .padding(.horizontal, 16)
            }
            .frame(height: 44)
            .padding(.top, 14 + arriba)
            VStack(spacing: min(40, max(18, alto * 0.05))) {
                numeroGrande(m.ritmo, m.etiquetaRitmo, ancho: ancho)
                numeroGrande(m.distancia, m.etiquetaDistancia, ancho: ancho)
                pulso(18)
            }
            .padding(.horizontal, 16)
            .frame(maxHeight: .infinity)
            hojaDeAbajo(abajo: abajo)
        }
    }

    private func numeroGrande(_ valor: String, _ etiqueta: String, ancho: CGFloat) -> some View {
        VStack(spacing: 6) {
            Text(valor).font(.system(size: min(100, ancho / 3.9), weight: .heavy)).monospacedDigit().tracking(-3).foregroundColor(.white)
                .lineLimit(1).minimumScaleFactor(0.6)
            Text(etiqueta).font(.system(size: 19, weight: .medium)).foregroundColor(C.gris)
        }
    }

    @ViewBuilder
    private func pulso(_ tamano: CGFloat) -> some View {
        if let lpm = m.pulso, lpm > 0 {
            HStack(spacing: 6) {
                Image(systemName: "heart.fill").font(.system(size: tamano - 2))
                Text("\(lpm) lpm").font(.system(size: tamano, weight: .heavy)).monospacedDigit()
            }
            .foregroundColor(C.acento)
        }
    }

    // MARK: 3 y 4 · El mapa y la pausa

    private func conMapa(arriba: CGFloat, abajo: CGFloat) -> some View {
        ZStack(alignment: .top) {
            HStack {
                redondo("chevron.down", etiqueta: "Minimizar", fondo: C.sobreElMapa, accion: m.acciones.minimizar)
                Spacer()
            }
            .padding(.horizontal, 16).padding(.top, 14 + arriba)
            if m.pausado {
                VStack(spacing: 8) {
                    Text("EN PAUSA").font(.system(size: 46, weight: .heavy)).tracking(-1).foregroundColor(.white)
                    if m.automatica { Text("Pausa automática").font(.system(size: 14, weight: .semibold)).foregroundColor(Color.white.opacity(0.78)) }
                }
                .padding(.horizontal, 64).padding(.top, 14 + arriba)
                .allowsHitTesting(false)
            }
            VStack(spacing: 12) {
                Spacer(minLength: 0)
                VStack(spacing: 12) {
                    tarjeta
                    hojaDeAbajo(abajo: abajo)
                }
                .midePanel()
            }
        }
    }

    private var tarjeta: some View {
        VStack(spacing: 0) {
            HStack {
                Image(systemName: m.actividad?.simbolo ?? "figure.run").font(.system(size: 20, weight: .semibold)).foregroundColor(C.gris).frame(width: 40, alignment: .leading)
                Spacer()
                Text(m.tiempo).font(.system(size: 19, weight: .heavy)).monospacedDigit().foregroundColor(m.pausado ? C.gris : C.acento)
                Spacer()
                Button { m.acciones.cambiarVista("numeros") } label: {
                    Image(systemName: "arrow.up.left.and.arrow.down.right").font(.system(size: 16, weight: .semibold))
                        .foregroundColor(m.pausado ? C.gris : .white).frame(width: 40, height: 40)
                }
                .buttonStyle(.plain)
                .disabled(m.pausado)
                .accessibilityLabel("Ver los números")
                .padding(.vertical, -8).padding(.trailing, -8)
            }
            HStack(spacing: 0) {
                columna(m.ritmo, m.etiquetaRitmo)
                columna(m.distancia, m.etiquetaDistancia)
            }
            .padding(.top, 8)
            if !m.pausado, let lpm = m.pulso, lpm > 0 { pulso(16).padding(.top, 6) }
        }
        .padding(EdgeInsets(top: 12, leading: 16, bottom: 14, trailing: 16))
        .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(C.tarjeta))
        .padding(.horizontal, 16)
    }

    private func columna(_ valor: String, _ etiqueta: String) -> some View {
        VStack(spacing: 2) {
            Text(valor).font(.system(size: 30, weight: .heavy)).monospacedDigit().tracking(-0.5).foregroundColor(m.pausado ? C.grisClaro : .white)
                .lineLimit(1).minimumScaleFactor(0.7)
            Text(etiqueta).font(.system(size: 11, weight: .semibold)).foregroundColor(C.gris).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: La hoja de abajo

    private func hojaDeAbajo(abajo: CGFloat) -> some View {
        VStack(spacing: 0) {
            Capsule().fill(C.asa).frame(width: 38, height: 5).padding(.bottom, 14)
            if let e = m.error {
                Text(e).font(.system(size: 14, weight: .semibold)).foregroundColor(Color(0xFFB3C0)).frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 12).padding(.vertical, 10)
                    .background(RoundedRectangle(cornerRadius: 14).fill(Color(0xFF4D6A, 0.16))).padding(.bottom, 10)
            }
            if m.pausado {
                HStack(spacing: 10) {
                    Button(action: m.acciones.reanudar) {
                        Label("Reanudar", systemImage: "play.fill").font(.system(size: 17, weight: .heavy)).foregroundColor(.white)
                            .frame(maxWidth: .infinity, minHeight: 58).background(Capsule().fill(C.azul)).opacity(m.guardando ? 0.6 : 1)
                    }
                    .buttonStyle(.plain)
                    .disabled(m.guardando)
                    BotonDeMantener(guardando: m.guardando, alTerminar: m.acciones.finalizar)
                }
                Text("Mantén «Finalizar» para terminar").font(.system(size: 12, weight: .semibold)).foregroundColor(C.gris).padding(.top, 10)
            } else {
                Button(action: m.acciones.pausar) {
                    Label("Pausar", systemImage: "pause.fill").font(.system(size: 17, weight: .heavy)).foregroundColor(.white)
                        .frame(maxWidth: .infinity, minHeight: 58).background(Capsule().fill(C.azul))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(EdgeInsets(top: 12, leading: 18, bottom: 14 + abajo, trailing: 18))
        .background(RoundedEsquinasDeArriba(radio: 28).fill(C.hoja))
    }

    // MARK: Los botones del mapa

    private func botonesDelMapa(arriba: CGFloat) -> some View {
        ZStack(alignment: .topTrailing) {
            // La brújula, sola arriba a la derecha: gira con el iPhone; tocarla deja el norte arriba (y otra vez para volver a girar).
            Button(action: m.acciones.alternaNorte) {
                Image(systemName: "safari").font(.system(size: 21, weight: .semibold)).rotationEffect(.degrees(-m.rumboDelMapa))
                    .foregroundColor(m.norteArriba ? .white : C.prendido).frame(width: 44, height: 44).background(Circle().fill(C.botonDelMapa))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(m.norteArriba ? "Norte arriba. Tocar para que el mapa gire hacia donde miras" : "El mapa gira hacia donde miras. Tocar para dejar el norte arriba")
            .padding(.top, 14 + arriba).padding(.trailing, 16)
            VStack(alignment: .trailing, spacing: 10) {
                Spacer(minLength: 0)
                ZStack(alignment: .bottomTrailing) {
                    VStack(spacing: 10) {
                        botonDelMapa(Image(systemName: "square.3.layers.3d"), prendido: m.capasAbiertas, etiqueta: "Tipo de mapa: estándar, satelital o híbrido") { m.capasAbiertas.toggle() }
                        botonDelMapa(Text(m.en3d ? "3D" : "2D").font(.system(size: 13, weight: .heavy)), prendido: m.en3d,
                                     etiqueta: m.en3d ? "Vista 3D inclinada. Tocar para ver el mapa plano en 2D" : "Vista 2D plana. Tocar para inclinar el mapa en 3D",
                                     accion: m.acciones.alterna3D)
                        botonDelMapa(Image(systemName: m.siguiendo ? "location.fill" : "location"), prendido: m.siguiendo,
                                     etiqueta: m.siguiendo ? "Siguiendo tu ubicación" : "Volver a mi ubicación", accion: m.acciones.recentra)
                    }
                    if m.capasAbiertas {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach([("Normal", "Estándar"), ("Satellite", "Satelital"), ("Hybrid", "Híbrido")], id: \.0) { par in
                                let tipo = par.0
                                Button { m.capasAbiertas = false; m.acciones.cambiarTipoDeMapa(tipo) } label: {
                                    Text(par.1).font(.system(size: 14, weight: .bold)).foregroundColor(.white).frame(minWidth: 96, alignment: .leading)
                                        .padding(.horizontal, 16).padding(.vertical, 10)
                                        .background(RoundedRectangle(cornerRadius: 12).fill(m.tipoDeMapa == tipo ? C.azul : Color.white.opacity(0.08)))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(8).background(RoundedRectangle(cornerRadius: 18).fill(Color(0x0A0A0E, 0.94)))
                        .offset(x: -54)
                    }
                }
                .padding(.trailing, 16)
                .padding(.bottom, m.altoDelPanel + 12)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
    }

    private func botonDelMapa<V: View>(_ dentro: V, prendido: Bool, etiqueta: String, accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            dentro.font(.system(size: 18, weight: .semibold)).foregroundColor(prendido ? C.prendido : .white)
                .frame(width: 44, height: 44).background(Circle().fill(C.botonDelMapa)).shadow(color: .black.opacity(0.35), radius: 7, y: 4)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(etiqueta)
    }

    // MARK: «Demasiado corta»

    private var avisoDeCorta: some View {
        ZStack {
            Color.black.opacity(0.6)
            VStack(spacing: 0) {
                Text("\(m.nombreDeLaCorta) demasiado corta").font(.system(size: 18, weight: .heavy)).foregroundColor(.white).padding(.bottom, 6)
                Text("\(m.verbos.0) al menos 30 segundos para guardar tu actividad.").font(.system(size: 14)).foregroundColor(Color(0xB8BAC2))
                    .multilineTextAlignment(.center).padding(.bottom, 16)
                HStack(spacing: 10) {
                    Button(action: m.acciones.descartar) {
                        Text("Descartar").font(.system(size: 15, weight: .heavy)).foregroundColor(.white)
                            .frame(maxWidth: .infinity, minHeight: 46).background(RoundedRectangle(cornerRadius: 14).fill(Color(0x2C2D33)))
                    }
                    .buttonStyle(.plain)
                    Button(action: m.acciones.seguir) {
                        Text("Seguir \(m.verbos.1)").font(.system(size: 15, weight: .heavy)).foregroundColor(Color(0x111318))
                            .frame(maxWidth: .infinity, minHeight: 46).background(RoundedRectangle(cornerRadius: 14).fill(Color.white))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(EdgeInsets(top: 20, leading: 18, bottom: 16, trailing: 18))
            .frame(maxWidth: 360)
            .background(RoundedRectangle(cornerRadius: 22).fill(Color(0x1C1D22)))
            .padding(24)
        }
    }

    // MARK: Ajustes

    private func hojaDeAjustes(abajo: CGFloat) -> some View {
        ZStack(alignment: .bottom) {
            Color.black.opacity(0.5).onTapGesture { m.ajustesAbiertos = false }
            VStack(alignment: .leading, spacing: 18) {
                HStack {
                    Text("Ajustes").font(.system(size: 20, weight: .heavy)).foregroundColor(.white)
                    Spacer()
                    Button { m.ajustesAbiertos = false } label: {
                        Image(systemName: "xmark").font(.system(size: 14, weight: .bold)).foregroundColor(.white)
                            .frame(width: 32, height: 32).background(Circle().fill(Color.white.opacity(0.12)))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Cerrar")
                }
                // Nadar no se pausa solo: el interruptor no haría nada.
                if m.deporte != "natacion" {
                    VStack(alignment: .leading, spacing: 8) {
                        Toggle(isOn: Binding(get: { m.pausaAutomatica }, set: { m.acciones.cambiarPausaAutomatica($0) })) {
                            Text("Pausa automática").font(.system(size: 16, weight: .semibold)).foregroundColor(.white)
                        }
                        .tint(C.azul)
                        .padding(.horizontal, 14).padding(.vertical, 12)
                        .background(RoundedRectangle(cornerRadius: 14).fill(Color.white.opacity(0.06)))
                        Text("El cronómetro se pausa solo cuando te detienes y sigue solo al volver a moverte.").font(.system(size: 13)).foregroundColor(C.gris)
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("Tipo de mapa").font(.system(size: 13, weight: .bold)).foregroundColor(C.gris)
                    Picker("Tipo de mapa", selection: Binding(get: { m.tipoDeMapa }, set: { m.acciones.cambiarTipoDeMapa($0) })) {
                        Text("Estándar").tag("Normal")
                        Text("Satelital").tag("Satellite")
                        Text("Híbrido").tag("Hybrid")
                    }
                    .pickerStyle(.segmented)
                }
                if m.problema != "negado" && m.problema != "no_hay" {
                    Button { m.ajustesAbiertos = false; m.acciones.empezarSinGps() } label: {
                        Text("Empezar sin GPS").font(.system(size: 15, weight: .heavy)).foregroundColor(C.azul).frame(maxWidth: .infinity).padding(.vertical, 8)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(EdgeInsets(top: 20, leading: 18, bottom: 18 + abajo, trailing: 18))
            .background(RoundedEsquinasDeArriba(radio: 24).fill(C.hoja))
        }
    }
}

/// Un rectángulo con las esquinas de arriba redondas (la hoja de abajo).
struct RoundedEsquinasDeArriba: Shape {
    var radio: CGFloat
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.maxY))
        p.addLine(to: CGPoint(x: r.minX, y: r.minY + radio))
        p.addArc(center: CGPoint(x: r.minX + radio, y: r.minY + radio), radius: radio, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
        p.addLine(to: CGPoint(x: r.maxX - radio, y: r.minY))
        p.addArc(center: CGPoint(x: r.maxX - radio, y: r.minY + radio), radius: radio, startAngle: .degrees(270), endAngle: .degrees(0), clockwise: false)
        p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
        p.closeSubpath()
        return p
    }
}

/// «Finalizar»: se MANTIENE 1 s. El fondo se llena de izquierda a derecha y, si se suelta antes, se vacía; así un toque sin querer no cierra la carrera.
struct BotonDeMantener: View {
    var guardando: Bool
    var alTerminar: () -> Void
    @State private var lleno: CGFloat = 0

    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(C.acentoOscuro)
                Rectangle().fill(C.acento).frame(width: g.size.width * lleno)
                HStack(spacing: 10) {
                    if guardando {
                        ProgressView().progressViewStyle(.circular).tint(.white)
                        Text("Guardando…")
                    } else {
                        Image(systemName: "checkmark").font(.system(size: 16, weight: .black))
                        Text("Finalizar")
                    }
                }
                .font(.system(size: 17, weight: .heavy)).foregroundColor(.white).frame(maxWidth: .infinity)
            }
            .clipShape(Capsule())
            .overlay(Capsule().stroke(C.acento, lineWidth: 2))
        }
        .frame(height: 58)
        .contentShape(Capsule())
        .onLongPressGesture(minimumDuration: 1, maximumDistance: 40, pressing: { aprieta in
            guard !guardando else { return }
            withAnimation(aprieta ? .linear(duration: 1) : .easeOut(duration: 0.25)) { lleno = aprieta ? 1 : 0 }
        }, perform: {
            guard !guardando else { return }
            lleno = 0
            alTerminar()
        })
        .accessibilityLabel("Mantén para finalizar")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { if !guardando { alTerminar() } }
    }
}
