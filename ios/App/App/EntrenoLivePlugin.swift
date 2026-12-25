import Foundation
import Capacitor
import ActivityKit
import UIKit

/// El puente entre la web (JavaScript) y la pantalla bloqueada: empezar, actualizar y terminar la Live Activity del entreno.
/// En la web: `lib/pantallaBloqueada.js`. Sin iOS 16.2 o con las actividades apagadas en Ajustes, no hace nada y avisa `disponible: false`.
@objc(EntrenoLivePlugin)
public class EntrenoLivePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "EntrenoLivePlugin"
    public let jsName = "EntrenoLive"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "empieza", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "actualiza", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "termina", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendientes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "abreAjustes", returnType: CAPPluginReturnPromise)
    ]

    private var actual: Any?
    private var oyente: NSObjectProtocol?

    /// Al abrir la app no puede haber un entreno en marcha: si quedó una tarjeta de antes (la app se cerró a la fuerza), se quita para que no se quede «entrenando» horas.
    /// Y se escucha el botón redondo de la tarjeta de la carrera (`AccionDeLaTarjeta`): llega a la página como «accion» («pausa» o «reanuda»).
    override public func load() {
        oyente = NotificationCenter.default.addObserver(forName: avisoDeLaTarjeta, object: nil, queue: .main) { [weak self] aviso in
            guard let accion = aviso.userInfo?["accion"] as? String else { return }
            self?.notifyListeners("accion", data: ["accion": accion])
        }
        guard #available(iOS 16.2, *) else { return }
        // Si iOS abrió la app por detrás para atender un botón de la tarjeta (teléfono bloqueado), la tarjeta sigue: es la del entreno en marcha.
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState != .background else { return }
            Task { for vieja in Activity<EntrenoAtributos>.activities { await vieja.end(nil, dismissalPolicy: .immediate) } }
        }
    }

    deinit {
        if let oyente = oyente { NotificationCenter.default.removeObserver(oyente) }
    }

    @available(iOS 16.2, *)
    private func estado(_ call: CAPPluginCall) -> EntrenoAtributos.ContentState {
        // La tarjeta de entreno (con `estado`) trae listas y objetos: se lee todo de una vez desde el JSON que mandó la página.
        if call.getString("estado") != nil, let leido = deJSON(call.options, como: EntrenoAtributos.ContentState.self) {
            return leido
        }
        return EntrenoAtributos.ContentState(
            titulo: call.getString("titulo") ?? "Entrenando",
            detalle: call.getString("detalle") ?? "",
            tipo: call.getString("tipo") ?? "trabajo",
            finMs: call.getDouble("finMs"),
            inicioMs: call.getDouble("inicioMs"),
            distancia: call.getString("distancia"),
            ritmo: call.getString("ritmo"),
            pulso: call.getInt("pulso"),
            simbolo: call.getString("simbolo"),
            etiquetaRitmo: call.getString("etiquetaRitmo"),
            transcurridoS: call.getDouble("transcurridoS")
        )
    }

    /// Un diccionario de la página → un tipo de Swift. Los campos que faltan quedan vacíos; los que sobran se ignoran.
    private func deJSON<T: Decodable>(_ dic: [AnyHashable: Any]?, como: T.Type) -> T? {
        guard let dic = dic, JSONSerialization.isValidJSONObject(dic), let datos = try? JSONSerialization.data(withJSONObject: dic) else { return nil }
        return try? JSONDecoder().decode(T.self, from: datos)
    }

    /// La cola de los próximos pasos (para los botones con el teléfono bloqueado: ver `TarjetaNativa`). Viene junto con la tarjeta.
    @available(iOS 16.2, *)
    private func guardaCola(_ call: CAPPluginCall) {
        let alSeguir = call.options?["alSeguir"].flatMap { JSONSerialization.isValidJSONObject($0) ? try? JSONSerialization.data(withJSONObject: $0) : nil }
        guard call.getString("estado") != nil || alSeguir != nil else { return }
        // La lista tal cual llegó de la página (JSON): se guarda como datos y la lee `TarjetaNativa.cola()`.
        let lista = call.options?["cola"]
        let datos = lista.flatMap { JSONSerialization.isValidJSONObject($0) ? try? JSONSerialization.data(withJSONObject: $0) : nil }
        TarjetaNativa.guardaCola(datos, inicioMs: call.getDouble("inicioEntrenoMs"), sesion: call.getString("sesion"),
                                 alSeguir: alSeguir, pausadaEn: call.getDouble("pausadaEnMs"), conReloj: call.getBool("conReloj") ?? false)
    }

    @objc func empieza(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["disponible": false]); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["disponible": false]); return }
        let e = estado(call)
        let contenido = ActivityContent(state: e, staleDate: TarjetaNativa.vence(e))
        guardaCola(call)
        Task {
            // Una sola a la vez: si quedó una de antes, se cierra.
            for vieja in Activity<EntrenoAtributos>.activities { await vieja.end(nil, dismissalPolicy: .immediate) }
            do {
                let nueva = try Activity<EntrenoAtributos>.request(attributes: EntrenoAtributos(nombre: call.getString("nombre") ?? "Entreno"), content: contenido, pushType: nil)
                self.actual = nueva
                call.resolve(["disponible": true, "id": nueva.id])
            } catch {
                call.resolve(["disponible": false, "error": error.localizedDescription])
            }
        }
    }

    @objc func actualiza(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["disponible": false]); return }
        let e = estado(call)
        let contenido = ActivityContent(state: e, staleDate: TarjetaNativa.vence(e))
        guardaCola(call)
        Task {
            let vivas = Activity<EntrenoAtributos>.activities
            // Un botón de la tarjeta ya la dejó así: no se vuelve a cambiar (se veía cambiar dos veces). La cola nueva ya quedó guardada arriba.
            for a in vivas where !TarjetaNativa.dicenLoMismo(a.content.state, e) { await a.update(contenido) }
            call.resolve(["disponible": !vivas.isEmpty])
        }
    }

    /// Quita la tarjeta. Con la tarjeta del final (`estado: "terminado"`), la deja unos minutos y se quita sola.
    @objc func termina(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        let final: EntrenoAtributos.ContentState? = call.getString("estado") == "terminado" ? estado(call) : nil
        TarjetaNativa.guardaCola(nil, inicioMs: nil)
        TarjetaNativa.quitaAvisos()
        Task {
            for a in Activity<EntrenoAtributos>.activities {
                if let final = final {
                    await a.end(ActivityContent(state: final, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(4 * 60)))
                } else {
                    await a.end(nil, dismissalPolicy: .immediate)
                }
            }
            self.actual = nil
            call.resolve()
        }
    }

    /// Lo que se tocó en la tarjeta con el teléfono bloqueado y la página aún no aplica: `{ acciones: [{ accion, clave, t }] }`. Se borra al leerlo.
    @objc func pendientes(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["acciones": []]); return }
        call.resolve(["acciones": TarjetaNativa.pendientes()])
    }

    /// Abre los Ajustes de Training Lab (ahí se prenden los avisos que se negaron).
    @objc func abreAjustes(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }
}
