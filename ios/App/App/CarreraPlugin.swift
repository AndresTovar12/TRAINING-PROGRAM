import Foundation
import UIKit
import Capacitor

/* EL PUENTE ENTRE LA PÁGINA Y LA CARRERA NATIVA (Entrega 2, 10 dic 2026). En la página: `src/lib/carreraNativa.js`.

   Métodos:
     · `disponible` → { ok }.
     · `abre({ usuario, id, nombre, icono, color, gps, deporte, desplazamiento, pausaAutomatica, tipoDeMapa, avisoAlIniciar, altoBarra })`: «antes de salir»
       con esa actividad, o la carrera que va. → { ok, cronometro } (`ok: false`: no se pudo enseñar; la página usa su pantalla).
     · `muestra` / `oculta` / `cierra`: enseñar, esconder (la carrera sigue) y cerrar (antes de salir suelta el GPS).
     · `altoDeBarra({ alto, cx, cy, r })`: lo que mide la barra de la app y su ● (antes de salir la vista termina arriba de ella, con un hueco para el ●).
     · `estado` → { cronometro, visible } · `pausa` · `reanuda` · `descarta`.
     · `bandeja` → { entradas: [texto JSON] }: carreras terminadas que la página todavía no guarda. `confirma({ id })`: ya quedó guardada. `fallo({ id, texto })`.
   Avisos: `estado` { cronometro, visible } (arrancó, pausó, siguió, terminó), `terminada` { id } (hay que guardarla), `minimizada`, `eligeActividad`,
   `empiezaSinGps`, `descartada`, `ajuste` { pausaAutomatica | tipoDeMapa }, `relojTermino` { fin }. */
@objc(CarreraPlugin)
public class CarreraPlugin: CAPPlugin, CAPBridgedPlugin, OyenteDeCarrera {
    public let identifier = "CarreraPlugin"
    public let jsName = "Carrera"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "disponible", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "abre", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "muestra", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "oculta", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cierra", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "altoDeBarra", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pausa", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reanuda", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "descarta", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bandeja", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "confirma", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fallo", returnType: CAPPluginReturnPromise)
    ]

    private var carrera: CarreraEnVivo { CarreraEnVivo.compartida }
    private var pantalla: PantallaDeCarreraNativa { PantallaDeCarreraNativa.compartida }

    override public func load() {
        DispatchQueue.main.async {
            self.carrera.oyente = self
            // El mapa se crea desde ya (revisión de la Entrega 2, punto B): al abrir la carrera ya está y el punto sale sin esperar.
            _ = MapaDeApple.compartido
            if let vc = self.bridge?.viewController { self.pantalla.instala(en: vc) }
            // El GPS de la página ya está cargado: si la carrera venía de antes (se restauró al abrir la app), se le vuelve a pedir.
            self.carrera.restaura()
            self.carrera.repitePedidoDelGps()
            // La precarga del mapa, ~1 s después (revisión del build 168): la primera vez que se abre el tracker, el mapa ya está bajado.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.pantalla.precarga() }
        }
    }

    func avisa(_ evento: String, _ datos: [String: Any]) {
        notifyListeners(evento, data: datos)
    }

    private func enMain(_ call: CAPPluginCall, _ f: @escaping () -> PluginCallResultData?) {
        DispatchQueue.main.async {
            if let r = f() { call.resolve(r) } else { call.resolve() }
        }
    }

    @objc func disponible(_ call: CAPPluginCall) { call.resolve(["ok": true]) }

    @objc func abre(_ call: CAPPluginCall) {
        enMain(call) {
            var actividad: ActividadDeCarrera?
            if let id = call.getString("id"), let deporte = call.getString("deporte") {
                actividad = ActividadDeCarrera(id: id, nombre: call.getString("nombre") ?? "Correr", icono: call.getString("icono"), color: call.getString("color"),
                                               gps: call.getBool("gps") ?? true, deporte: deporte, desplazamiento: call.getString("desplazamiento"))
            }
            self.carrera.abre(usuario: call.getString("usuario") ?? "", actividad: actividad, pausaAutomatica: call.getBool("pausaAutomatica") ?? true,
                              tipoDeMapa: call.getString("tipoDeMapa") ?? "Normal", avisoAlIniciar: call.getString("avisoAlIniciar"))
            // Solo el alto: el ● lo manda la página aparte (`altoDeBarra`) y aquí no se borra.
            if let alto = call.getDouble("altoBarra") { self.pantalla.ponSoloAltoBarra(CGFloat(alto)) }
            let ok = self.carrera.fase != .cerrada && self.pantalla.muestra()
            return ["ok": ok, "cronometro": self.carrera.cronometroParaLaPagina()]
        }
    }

    @objc func muestra(_ call: CAPPluginCall) {
        enMain(call) { ["ok": self.carrera.fase != .cerrada && self.pantalla.muestra()] }
    }

    @objc func oculta(_ call: CAPPluginCall) {
        enMain(call) { self.pantalla.oculta(); return nil }
    }

    @objc func cierra(_ call: CAPPluginCall) {
        enMain(call) { self.pantalla.oculta(); self.carrera.cierra(); return nil }
    }

    /// `{ alto, cx?, cy?, r? }`: lo que mide la barra (desde su orilla de arriba) y el ● que sobresale (centro y radio, en puntos de la pantalla).
    @objc func altoDeBarra(_ call: CAPPluginCall) {
        enMain(call) {
            var circulo: (centro: CGPoint, radio: CGFloat)?
            if let x = call.getDouble("cx"), let y = call.getDouble("cy"), let r = call.getDouble("r"), r > 0 {
                circulo = (CGPoint(x: x, y: y), CGFloat(r))
            }
            self.pantalla.ponAltoBarra(CGFloat(call.getDouble("alto") ?? 0), circulo: circulo)
            return nil
        }
    }

    @objc func estado(_ call: CAPPluginCall) {
        enMain(call) { ["cronometro": self.carrera.cronometroParaLaPagina(), "visible": self.carrera.pantalla.visible] }
    }

    @objc func pausa(_ call: CAPPluginCall) { enMain(call) { self.carrera.pausa(); return nil } }
    @objc func reanuda(_ call: CAPPluginCall) { enMain(call) { self.carrera.reanuda(); return nil } }
    @objc func descarta(_ call: CAPPluginCall) { enMain(call) { self.carrera.descarta(); return nil } }

    @objc func bandeja(_ call: CAPPluginCall) {
        enMain(call) { ["entradas": self.carrera.bandeja()] }
    }

    @objc func confirma(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("Falta el id"); return }
        enMain(call) { self.carrera.confirma(id); return nil }
    }

    @objc func fallo(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("Falta el id"); return }
        enMain(call) { self.carrera.fallo(id, texto: call.getString("texto") ?? "No se pudo guardar. Revisa tu conexión e inténtalo otra vez."); return nil }
    }
}
