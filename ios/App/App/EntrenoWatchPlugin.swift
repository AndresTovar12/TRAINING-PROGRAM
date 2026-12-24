import Foundation
import UIKit
import Capacitor
import WatchConnectivity
import HealthKit

/* EL APPLE WATCH, DEL LADO DEL IPHONE (1 nov 2026, encargo «inicio, sin conexión y reloj», parte 3).

   `ReceptorDelReloj` es el único que habla con WatchConnectivity. Se activa al abrir la app (`AppDelegate`), ANTES que la web: así lo que el reloj manda con
   `transferUserInfo` (un entreno terminado sin el iPhone) se guarda en disco al recibirlo, aunque la web todavía no corra. Al abrir la app, la web lo pide
   (`pendientes`), lo pasa a la cola del teléfono (parte 2) y solo entonces dice que ya se puede borrar (`confirma`). Lo que ya se confirmó no se vuelve a
   entregar aunque el reloj lo mande otra vez.

   El contexto del iPhone (lo último que sabe el reloj, llegue cuando llegue) lleva DOS cosas: el plan (`mandaPlan`, parte 3.1) y lo que toca en el entreno que
   guía el iPhone (`envia`). Se juntan aquí: mandar una no borra la otra.

   El reloj publica en su contexto si tiene un entreno suyo en curso: se guarda y se le avisa a la web («Entreno en curso en tu reloj», parte 3.6). */
final class ReceptorDelReloj: NSObject, WCSessionDelegate {
    static let compartido = ReceptorDelReloj()
    weak var plugin: EntrenoWatchPlugin?

    private let llaveConfirmados = "tl.reloj.confirmados"
    private let llaveEstado = "tl.reloj.estado"
    private let llavePlan = "tl.reloj.plan"
    /// Los toques del reloj en un paso que pudo seguir solo (8 dic 2026, `lib/relojGuiado.js`): `[{ id, accion, clave, t }]`. Se guardan al llegar, aunque la web
    /// esté dormida, y se quedan hasta que la web los confirma (`confirmaAcciones`). Repetirlos no hace nada: la web ignora un paso ya hecho.
    private let llaveAcciones = "tl.reloj.acciones"
    private let disco = DispatchQueue(label: "tl.reloj.disco")
    private var contexto: [String: Any] = [:]
    private var arrancado = false

    func arranca() {
        guard WCSession.isSupported(), !arrancado else { return }
        arrancado = true
        if let plan = UserDefaults.standard.string(forKey: llavePlan) { contexto["plan"] = plan }
        WCSession.default.delegate = self
        WCSession.default.activate()
        NotificationCenter.default.addObserver(forName: toqueDeLaTarjeta, object: nil, queue: .main) { [weak self] aviso in
            guard let accion = aviso.userInfo?["accion"] as? String, let clave = aviso.userInfo?["clave"] as? String, let t = aviso.userInfo?["t"] as? Double else { return }
            self?.tocaronLaTarjeta(accion: accion, clave: clave, t: t)
        }
    }

    // MARK: El disco

    private var carpeta: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
        let url = base.appendingPathComponent("TrainingLab/del-reloj", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }
    private func archivo(_ id: String) -> URL {
        let limpio = id.filter { $0.isLetter || $0.isNumber || $0 == "-" }
        return carpeta.appendingPathComponent("\(limpio).json")
    }
    private var confirmados: [String] { UserDefaults.standard.stringArray(forKey: llaveConfirmados) ?? [] }

    /// Guarda lo que llegó. `false` si ya se había confirmado antes (no se vuelve a entregar).
    private func guarda(id: String, resultado: String) -> Bool {
        disco.sync {
            if confirmados.contains(id) { return false }
            try? Data(resultado.utf8).write(to: archivo(id), options: .atomic)
            return true
        }
    }

    /// Lo que el reloj mandó y la web todavía no pasa a su cola.
    func pendientes() -> [[String: String]] {
        disco.sync {
            let archivos = (try? FileManager.default.contentsOfDirectory(at: carpeta, includingPropertiesForKeys: [.creationDateKey])) ?? []
            return archivos
                .filter { $0.pathExtension == "json" }
                .sorted { (a, b) in
                    let fa = (try? a.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
                    let fb = (try? b.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .distantPast
                    return fa < fb
                }
                .compactMap { url in
                    guard let datos = try? Data(contentsOf: url), let texto = String(data: datos, encoding: .utf8) else { return nil }
                    return ["id": url.deletingPathExtension().lastPathComponent, "resultado": texto]
                }
        }
    }

    /// Ya quedó en la cola del teléfono: se borra del disco y se anota (si el reloj lo manda otra vez, ya no se entrega).
    func confirma(_ id: String) {
        disco.sync {
            try? FileManager.default.removeItem(at: archivo(id))
            var lista = confirmados.filter { $0 != id }
            lista.append(id)
            UserDefaults.standard.set(Array(lista.suffix(300)), forKey: llaveConfirmados)
        }
    }

    /// Lo último que publicó el reloj sobre su entreno en curso (el texto tal cual), o `nil`.
    var estadoDelReloj: String? { UserDefaults.standard.string(forKey: llaveEstado) }

    // MARK: Al reloj

    private func mandaContexto() -> Bool {
        guard WCSession.isSupported() else { return false }
        let s = WCSession.default
        guard s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return false }
        do {
            try s.updateApplicationContext(contexto)
            return true
        } catch {
            print("Reloj: no se pudo mandar el contexto: \(error.localizedDescription)")
            return false
        }
    }

    /// El plan del reloj (lo de `planParaElReloj`, como texto). Se guarda para que, si la app se cierra, el siguiente contexto lo siga llevando.
    func mandaPlan(_ texto: String) -> Bool {
        contexto["plan"] = texto
        UserDefaults.standard.set(texto, forKey: llavePlan)
        return mandaContexto()
    }

    /// Lo que toca en el entreno que guía el iPhone: en el contexto (llega aunque el reloj esté dormido) y como mensaje (al instante si está despierto).
    func mandaGuiado(_ datos: [String: Any]) {
        var guiado = datos
        guiado["en"] = Date().timeIntervalSince1970 * 1000
        contexto["guiado"] = guiado
        _ = mandaContexto()
        // El mensaje también lleva `en` (11 dic 2026): el reloj aplica cada estado una sola vez y en orden, y un contexto que llega tarde no regresa a uno viejo.
        if WCSession.isSupported(), WCSession.default.activationState == .activated, WCSession.default.isReachable {
            WCSession.default.sendMessage(guiado, replyHandler: nil, errorHandler: nil)
        }
    }

    /// «Ya subió»: si el reloj está cerca, su pantalla final pasa a «{quien} ya lo ve».
    func avisaSubido(_ id: String) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        WCSession.default.sendMessage(["subido": id], replyHandler: nil, errorHandler: nil)
    }

    /// «Lo recibí» (24 dic 2026): la página hizo lo que se tocó en el reloj. Sin esta respuesta en 2.5 s, lo hace el reloj solo.
    func avisaRecibida(_ id: String) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        WCSession.default.sendMessage(["recibida": id], replyHandler: nil, errorHandler: nil)
    }

    /// La sesión que se está entrenando, porque el reloj no la tenía (24 dic 2026). Por mensaje; si no se puede, por la fila de WatchConnectivity.
    func mandaSesion(_ texto: String) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
        let s = WCSession.default
        guard s.isPaired, s.isWatchAppInstalled else { return }
        if s.isReachable {
            s.sendMessage(["sesionGuiada": texto], replyHandler: nil, errorHandler: { _ in _ = s.transferUserInfo(["sesionGuiada": texto]) })
        } else {
            _ = s.transferUserInfo(["sesionGuiada": texto])
        }
    }

    /// Un toque en la tarjeta de la pantalla bloqueada (24 dic 2026): la página puede estar dormida, así que se le avisa al reloj desde aquí.
    private func tocaronLaTarjeta(accion: String, clave: String, t: Double) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        WCSession.default.sendMessage(["toque": ["accion": accion, "clave": clave, "t": t] as [String: Any]], replyHandler: nil, errorHandler: nil)
    }

    private let almacen = HKHealthStore()
    /// Ya se le pidió al reloj que abriera su app en este entreno (la página o la carrera nativa, Entrega 2).
    var relojAbierto = false
    /// Cuándo se le pidió. Si no se pudo, se intenta otra vez, como mucho cada minuto (24 dic 2026).
    private var pedidoEn = Date.distantPast

    /// Pide al reloj que abra su app y empiece a medir (así el pulso fluye sin tener que abrirla a mano). Solo una vez por entreno.
    func abreLaAppDelReloj(deporte: String?) {
        guard !relojAbierto, Date().timeIntervalSince(pedidoEn) >= 60, WCSession.isSupported(), WCSession.default.isWatchAppInstalled, HKHealthStore.isHealthDataAvailable() else { return }
        relojAbierto = true
        pedidoEn = Date()
        let config = HKWorkoutConfiguration()
        switch deporte {
        case "correr": config.activityType = .running; config.locationType = .outdoor
        case "caminar": config.activityType = .walking; config.locationType = .outdoor
        case "bici": config.activityType = .cycling; config.locationType = .outdoor
        // Nadar en el iPhone va con mapa y no pregunta dónde: el reloj acompaña sin suponer una alberca (y Salud pide el lugar en toda natación).
        case "natacion": config.activityType = .swimming; config.locationType = .outdoor; config.swimmingLocationType = .openWater
        case "remo": config.activityType = .rowing; config.locationType = .indoor
        case "fuerza": config.activityType = .traditionalStrengthTraining; config.locationType = .indoor
        case "hiit": config.activityType = .highIntensityIntervalTraining; config.locationType = .indoor
        case "yoga": config.activityType = .yoga; config.locationType = .indoor
        case "funcional": config.activityType = .functionalStrengthTraining; config.locationType = .indoor
        default: config.activityType = .other; config.locationType = .indoor
        }
        /* LO QUE CONTESTA (24 dic 2026; antes se ignoraba). La documentación de Apple dice que existe desde iOS 10 y que contesta con un sí o no y un error; no dice cuál
           error da cuando el reloj no está. Por eso se toma cualquier «no» como «no abrió»: se le avisa a la página y se puede volver a pedir. */
        almacen.startWatchApp(with: config) { [weak self] abrio, error in
            guard !abrio else { return }
            let e = error as NSError?
            DispatchQueue.main.async {
                self?.relojAbierto = false
                self?.plugin?.avisa("relojNoAbre", ["dominio": e?.domain ?? "", "codigo": e?.code ?? 0])
            }
        }
    }

    /// Terminó el entreno: el siguiente vuelve a pedirle al reloj que abra su app.
    func olvidaQueSeAbrio() {
        relojAbierto = false
        pedidoEn = .distantPast
    }

    // MARK: WCSessionDelegate

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        // Lo que el reloj publicó mientras la app estaba cerrada.
        recibeEstado(session.receivedApplicationContext)
        if contexto["plan"] == nil, let plan = session.applicationContext["plan"] { contexto["plan"] = plan }
    }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { WCSession.default.activate() }

    /// Guarda un toque con clave y avisa a la web (si está despierta, lo usa al instante; si no, lo lee al despertar).
    private func recibeAccionGuiada(_ m: [String: Any]) {
        guard let accion = m["accion"] as? String, let clave = m["clave"] as? String, let t = m["t"] as? Double else { return }
        let id = (m["id"] as? String) ?? UUID().uuidString
        var toque: [String: Any] = ["id": id, "accion": accion, "clave": clave, "t": t]
        if let sesion = m["sesion"] as? String { toque["sesion"] = sesion } // de qué sesión es (24 dic 2026)
        // Lo que se cambió en esa serie en el reloj (12 dic 2026): reps y kilos (texto) y segundos.
        if let reps = m["reps"] as? String { toque["reps"] = reps }
        if let kg = m["kg"] as? String { toque["kg"] = kg }
        if let seg = m["seg"] as? Int { toque["seg"] = seg }
        // El resultado de un Set con reloj hecho en el reloj (24 dic 2026): su lugar y lo anotado (texto JSON).
        if let formato = m["formato"] as? String, let resultado = m["resultado"] as? String { toque["formato"] = formato; toque["resultado"] = resultado }
        disco.sync {
            var lista = (UserDefaults.standard.array(forKey: llaveAcciones) as? [[String: Any]]) ?? []
            guard !lista.contains(where: { ($0["id"] as? String) == id }) else { return }
            lista.append(toque)
            UserDefaults.standard.set(Array(lista.suffix(200)), forKey: llaveAcciones)
        }
        plugin?.avisa("accion", toque)
        // Con la app fuera de la vista, la tarjeta de la pantalla bloqueada avanza también (24 dic 2026): lo que se hace en el reloj se ve ahí.
        if #available(iOS 16.2, *), ["listo", "siguiente", "pausa", "seguir"].contains(accion) {
            DispatchQueue.main.async {
                guard UIApplication.shared.applicationState != .active else { return }
                Task {
                    if accion == "pausa" || accion == "seguir" { await TarjetaNativa.pausaConElReloj(accion == "pausa", clave: clave, t: t) } else { await TarjetaNativa.avanzaConElReloj(clave: clave, t: t) }
                }
            }
        }
    }

    /// Los toques guardados, en orden.
    var accionesGuardadas: [[String: Any]] { disco.sync { (UserDefaults.standard.array(forKey: llaveAcciones) as? [[String: Any]]) ?? [] } }

    /// Ya los aplicó la web.
    func confirmaAcciones(_ ids: [String]) {
        disco.sync {
            let lista = (UserDefaults.standard.array(forKey: llaveAcciones) as? [[String: Any]]) ?? []
            UserDefaults.standard.set(lista.filter { !ids.contains(($0["id"] as? String) ?? "") }, forKey: llaveAcciones)
        }
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        // Cualquier mensaje dice que el reloj está ahí (24 dic 2026): antes solo contaban el pulso y los metros.
        plugin?.avisa("senal", [:])
        if let id = message["faltaSesion"] as? String { plugin?.avisa("faltaSesion", ["sesion": id]); return }
        // Un toque «vivo»: lo decide la página ahora o lo hace el reloj solo. No se guarda: aplicarlo más tarde sería hacerlo dos veces.
        if message["vivo"] as? Bool == true {
            var toque: [String: Any] = ["vivo": true]
            for clave in ["accion", "clave", "id", "sesion"] { if let v = message[clave] as? String { toque[clave] = v } }
            if let t = message["t"] as? Double { toque["t"] = t }
            plugin?.avisa("accion", toque)
            return
        }
        if message["clave"] != nil, message["accion"] != nil { recibeAccionGuiada(message) }
        else if let accion = message["accion"] as? String { plugin?.avisa("accion", ["accion": accion]) }
        if let bpm = message["pulso"] as? Int {
            plugin?.avisa("pulso", ["bpm": bpm])
            // La carrera nativa (Entrega 2, `CarreraEnVivo.swift`) lo lee directo, aunque la página duerma.
            DispatchQueue.main.async { NotificationCenter.default.post(name: Notification.Name("TLRelojPulso"), object: nil, userInfo: ["bpm": bpm]) }
        }
        if let m = message["metros"] as? Double { plugin?.avisa("metros", ["metros": m]) }
    }

    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any]) {
        // Un toque que no pudo ir como mensaje (el iPhone no estaba al alcance): llega en la fila de WatchConnectivity.
        if let toque = userInfo["accionGuiada"] as? [String: Any] { recibeAccionGuiada(toque); return }
        guard let id = userInfo["id"] as? String, let resultado = userInfo["resultado"] as? String else { return }
        if guarda(id: id, resultado: resultado) { plugin?.avisa("resultado", ["id": id]) }
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        recibeEstado(applicationContext)
    }

    private func recibeEstado(_ contextoDelReloj: [String: Any]) {
        guard let estado = contextoDelReloj["estado"] as? String else { return }
        UserDefaults.standard.set(estado, forKey: llaveEstado)
        plugin?.avisa("enCurso", ["enCurso": estado])
    }
}

/// El puente entre la web (JavaScript) y el Apple Watch: manda al reloj lo que toca y su plan, y avisa a la web lo que el reloj mide, lo que se toca en su
/// pantalla y lo que terminó sin el iPhone. En la web: `lib/relojApple.js`. La app del reloj: `TrainingLabWatch`.
@objc(EntrenoWatchPlugin)
public class EntrenoWatchPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "EntrenoWatchPlugin"
    public let jsName = "EntrenoWatch"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "envia", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "termina", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "suelta", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acompana", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recibida", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mandaSesion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mandaPlan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendientes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "confirma", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "avisaSubido", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pasaAlTelefono", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acciones", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "confirmaAcciones", returnType: CAPPluginReturnPromise)
    ]

    private let receptor = ReceptorDelReloj.compartido

    override public func load() {
        receptor.plugin = self
        receptor.arranca()
    }

    /// Lo que el receptor quiere decirle a la web.
    func avisa(_ evento: String, _ datos: [String: Any]) {
        notifyListeners(evento, data: datos)
    }

    @objc func estado(_ call: CAPPluginCall) {
        // `ios`: la versión real del sistema (26 nov 2026, diagnóstico de Salud): desde iOS 26 el navegador la deja fija en 18.x.
        let ios = UIDevice.current.systemVersion
        guard WCSession.isSupported() else { call.resolve(["emparejado": false, "instalada": false, "alcanzable": false, "ios": ios]); return }
        let s = WCSession.default
        var r: [String: Any] = ["emparejado": s.isPaired, "instalada": s.isWatchAppInstalled, "alcanzable": s.isReachable, "ios": ios]
        if let enCurso = receptor.estadoDelReloj { r["enCurso"] = enCurso }
        call.resolve(r)
    }

    @objc func envia(_ call: CAPPluginCall) {
        var datos: [String: Any] = ["orden": "estado"]
        // `clave`, `cola`, `sigueSolo`, `local`, `inicioEntrenoMs` (8 dic 2026): lo que sigue, para que el reloj avance aunque la página duerma.
        // `alerta` (11 dic 2026): «meta» cuando un «Por tiempo» llegó a su meta; el reloj vibra una vez.
        // `marcada`, `marcadaMs` (12 dic 2026): la última serie que se marcó; si el reloj seguía solo, avanza con ella.
        // `sesion` (11 dic 2026): el id de la sesión en el plan del reloj; con él, si el iPhone se va, el reloj la sigue solo en el mismo paso.
        for clave in ["titulo", "detalle", "tipo", "deporte", "boton", "tramo", "clave", "cola", "alerta", "sesion", "marcada"] {
            if let v = call.getString(clave) { datos[clave] = v }
        }
        // `enPausa`, `pausaMs`, `restaS`, `pasoDesdeMs`, `pasoLlevaMs` (24 dic 2026): en qué punto va, para que el reloj lo tome igual, también en pausa.
        for clave in ["finMs", "inicioMs", "fijoS", "inicioEntrenoMs", "marcadaMs", "pausaMs", "restaS", "pasoDesdeMs", "pasoLlevaMs"] {
            if let v = call.getDouble(clave) { datos[clave] = v }
        }
        for clave in ["sigueSolo", "local", "enPausa"] {
            if let v = call.getBool(clave) { datos[clave] = v }
        }
        receptor.mandaGuiado(datos)
        receptor.abreLaAppDelReloj(deporte: datos["deporte"] as? String)
        call.resolve()
    }

    /// «Seguirlo aquí» (4 dic 2026): le pide al reloj que cierre la sesión que entrena solo y la mande a medias.
    @objc func pasaAlTelefono(_ call: CAPPluginCall) {
        // Solo si el reloj está cerca: si no, el iPhone lo dice y el botón vuelve (auditoría 4 dic, falla 2).
        let cerca = WCSession.isSupported() && WCSession.default.activationState == .activated && WCSession.default.isReachable
        if cerca { receptor.mandaGuiado(["orden": "pasa"]) }
        call.resolve(["enviado": cerca])
    }

    @objc func termina(_ call: CAPPluginCall) {
        receptor.olvidaQueSeAbrio()
        var datos: [String: Any] = ["orden": "fin"]
        if let sesion = call.getString("sesion") { datos["sesion"] = sesion }
        receptor.mandaGuiado(datos)
        call.resolve()
    }

    /// Se salió de la guía sin terminar (24 dic 2026): el entreno sigue en el reloj. Un reloj con la app de antes no conoce `sigue` y lo cierra, como siempre.
    @objc func suelta(_ call: CAPPluginCall) {
        receptor.olvidaQueSeAbrio()
        var datos: [String: Any] = ["orden": "fin", "sigue": true]
        if let sesion = call.getString("sesion") { datos["sesion"] = sesion }
        receptor.mandaGuiado(datos)
        call.resolve()
    }

    /// Con la guía cerrada, lo que cambió aquí (pausar, seguir, una serie) para el reloj que lleva ese entreno. No abre nada en el reloj.
    @objc func acompana(_ call: CAPPluginCall) {
        var datos: [String: Any] = ["orden": "acompana"]
        for clave in ["sesion", "marcada", "clave"] { if let v = call.getString(clave) { datos[clave] = v } }
        for clave in ["marcadaMs", "pausaMs", "finMs"] { if let v = call.getDouble(clave) { datos[clave] = v } }
        if let v = call.getBool("enPausa") { datos["enPausa"] = v }
        receptor.mandaGuiado(datos)
        call.resolve()
    }

    @objc func recibida(_ call: CAPPluginCall) {
        if let id = call.getString("id") { receptor.avisaRecibida(id) }
        call.resolve()
    }

    @objc func mandaSesion(_ call: CAPPluginCall) {
        if let texto = call.getString("sesion") { receptor.mandaSesion(texto) }
        call.resolve()
    }

    /// Los toques del reloj guardados (8 dic 2026): la web los aplica a su hora al despertar.
    @objc func acciones(_ call: CAPPluginCall) {
        call.resolve(["acciones": receptor.accionesGuardadas])
    }

    @objc func confirmaAcciones(_ call: CAPPluginCall) {
        let ids = (call.getArray("ids") as? [String]) ?? []
        receptor.confirmaAcciones(ids)
        call.resolve()
    }

    @objc func mandaPlan(_ call: CAPPluginCall) {
        guard let plan = call.getString("plan") else { call.reject("Falta el plan"); return }
        call.resolve(["enviado": receptor.mandaPlan(plan)])
    }

    @objc func pendientes(_ call: CAPPluginCall) {
        call.resolve(["resultados": receptor.pendientes()])
    }

    @objc func confirma(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { call.reject("Falta el id"); return }
        receptor.confirma(id)
        call.resolve()
    }

    @objc func avisaSubido(_ call: CAPPluginCall) {
        if let id = call.getString("id") { receptor.avisaSubido(id) }
        call.resolve()
    }
}
