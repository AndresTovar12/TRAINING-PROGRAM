import Foundation
import Capacitor
import CoreMotion

/* EL SENSOR DE MOVIMIENTO (2 nov 2026, bug «parado en la calle sumó 50 m en 87 s y la pausa automática nunca entró»).

   Entre edificios el GPS del iPhone daba ~0.9 m/s estando quieto. El sensor de movimiento no se deja engañar por eso: `CMMotionActivityManager` dice si estás
   quieto, caminando, corriendo o en bici, y `CMPedometer` cuenta los pasos. Este archivo solo los enciende y avisa lo que dicen; lo que se decide con eso vive en
   el motor de la carrera (`src/lib/sensorDeMovimiento.js` en la página; `ios/MotorDeCarrera/.../Sensor.swift` en la carrera nativa).

   UN SOLO SENSOR, VARIOS QUE ESCUCHAN (Entrega 2, 10 dic 2026). `SensorDelTelefono.compartido` es el único que habla con Core Motion. Lo usan la página (este
   plugin: `lib/movimientoNativo.js`) y la carrera nativa (`CarreraEnVivo.swift`), cada una con su nombre: se enciende con la primera y se apaga cuando se va la
   última. Cada aviso llega a todas, en el hilo principal.

   Métodos del plugin: `estado` (qué hay y si hay permiso), `inicia` (enciende; contesta de inmediato), `detiene`.
   Avisos: `movimiento` { estado: quieto|caminando|corriendo|bici|auto|desconocido, confianza: 0-2, en: ms desde cuándo }, `pasos` { pasos (desde que se
   encendió), en: ms, cadencia?: pasos/s (`currentCadence`), ritmo?: s/m (`currentPace`) }, `permiso` { permiso: si|negado|restringido|sin_preguntar } y `falla` { cual: pasos }.
   La primera vez, iOS pregunta el permiso con `NSMotionUsageDescription` del Info.plist («Para saber cuándo te detienes y no sumar metros de más»).

   EL REBOTE (3 nov 2026, `docs/superpowers/specs/2026-11-03-pausa-automatica-rebote.md`). A pie el cuerpo rebota con cada paso; parado, no. `CMMotionManager`
   lee `deviceMotion` a 20 Hz y cada segundo manda UN aviso `rebote` { en: ms, valor: g }: la desviación estándar de la magnitud de `userAcceleration` (la
   aceleración sin la gravedad) en ese segundo. No pide permiso y se enciende aunque el de movimiento esté negado. Aquí no se decide nada. */
final class SensorDelTelefono {
    static let compartido = SensorDelTelefono()
    typealias Aviso = (_ tipo: String, _ datos: [String: Any]) -> Void

    private var clientes: [String: Aviso] = [:]
    private let actividad = CMMotionActivityManager()
    private let podometro = CMPedometer()
    private let cola: OperationQueue = {
        let q = OperationQueue()
        q.name = "tl.movimiento"
        q.maxConcurrentOperationCount = 1
        return q
    }()
    private var midiendo = false
    private var vuelta = 0

    // El rebote: `deviceMotion` a 20 Hz, en su propia cola. Las muestras del segundo que va se juntan aquí (solo desde esa cola).
    private let acelerometro = CMMotionManager()
    private let colaDelRebote: OperationQueue = {
        let q = OperationQueue()
        q.name = "tl.rebote"
        q.maxConcurrentOperationCount = 1
        return q
    }()
    private var magnitudes: [Double] = []
    private var segundoDesde: TimeInterval = 0

    static func permiso() -> String {
        switch CMMotionActivityManager.authorizationStatus() {
        case .authorized: return "si"
        case .denied: return "negado"
        case .restricted: return "restringido"
        case .notDetermined: return "sin_preguntar"
        @unknown default: return "sin_preguntar"
        }
    }

    /// Moverse gana: el iPhone puede marcar «quieto» junto con «en auto» (parado en un semáforo) o en la transición.
    private static func nombre(_ a: CMMotionActivity) -> String {
        if a.cycling { return "bici" }
        if a.running { return "corriendo" }
        if a.walking { return "caminando" }
        if a.automotive { return "auto" }
        if a.stationary { return "quieto" }
        return "desconocido"
    }

    /// Qué tiene este iPhone y si hay permiso (lo que contestan `estado` e `inicia`).
    func lo() -> [String: Any] {
        ["actividad": CMMotionActivityManager.isActivityAvailable(), "pasos": CMPedometer.isStepCountingAvailable(),
         "hayRebote": acelerometro.isDeviceMotionAvailable, "permiso": Self.permiso()]
    }

    /// A todos los que escuchan, en el hilo principal.
    private func avisa(_ tipo: String, _ datos: [String: Any]) {
        DispatchQueue.main.async { for c in self.clientes.values { c(tipo, datos) } }
    }

    /// Enciende el sensor para `cliente` (si ya estaba encendido, solo se suma). Contesta en el acto lo que hay; lo que diga el sensor llega por `alAviso`.
    /// Siempre desde el hilo principal.
    @discardableResult
    func enciende(_ cliente: String, alAviso: @escaping Aviso) -> [String: Any] {
        let yaHabia = !clientes.isEmpty
        clientes[cliente] = alAviso
        let r = lo()
        guard !yaHabia else { return r }
        // El rebote no pide permiso: se enciende siempre.
        enciendeRebote()
        let hayActividad = CMMotionActivityManager.isActivityAvailable()
        let hayPasos = CMPedometer.isStepCountingAvailable()
        guard hayActividad || hayPasos, !midiendo else { return r }
        switch CMMotionActivityManager.authorizationStatus() {
        case .denied, .restricted:
            break
        case .notDetermined:
            // La pregunta del permiso: la consulta la dispara y contesta cuando la persona decide. Solo entonces se enciende (o no). Un `apaga` que llega
            // mientras iOS pregunta gana (`vuelta`).
            midiendo = true
            let esta = vuelta
            let ahora = Date()
            actividad.queryActivityStarting(from: ahora.addingTimeInterval(-60), to: ahora, to: cola) { [weak self] _, _ in
                DispatchQueue.main.async {
                    guard let self = self, self.vuelta == esta else { return }
                    let p = Self.permiso()
                    self.avisa("permiso", ["permiso": p])
                    if p == "si" { self.mide(hayActividad: hayActividad, hayPasos: hayPasos) } else { self.midiendo = false }
                }
            }
        default:
            midiendo = true
            mide(hayActividad: hayActividad, hayPasos: hayPasos)
        }
        return r
    }

    /// Se va `cliente`; sin nadie, se apaga todo. Siempre desde el hilo principal.
    func apaga(_ cliente: String) {
        guard clientes.removeValue(forKey: cliente) != nil, clientes.isEmpty else { return }
        vuelta += 1
        if acelerometro.isDeviceMotionActive { acelerometro.stopDeviceMotionUpdates() }
        guard midiendo else { return }
        actividad.stopActivityUpdates()
        podometro.stopUpdates()
        midiendo = false
    }

    /// Cada segundo, la desviación estándar de la magnitud de `userAcceleration` (g). Corre en `colaDelRebote`.
    private func anotaMuestra(_ m: CMDeviceMotion) {
        let a = m.userAcceleration
        magnitudes.append((a.x * a.x + a.y * a.y + a.z * a.z).squareRoot())
        if segundoDesde == 0 { segundoDesde = m.timestamp }
        guard m.timestamp - segundoDesde >= 1 else { return }
        let n = Double(magnitudes.count)
        let media = magnitudes.reduce(0, +) / n
        let varianza = magnitudes.reduce(0) { $0 + ($1 - media) * ($1 - media) } / n
        magnitudes.removeAll(keepingCapacity: true)
        segundoDesde = m.timestamp
        avisa("rebote", ["en": Date().timeIntervalSince1970 * 1000, "valor": varianza.squareRoot()])
    }

    private func enciendeRebote() {
        guard acelerometro.isDeviceMotionAvailable, !acelerometro.isDeviceMotionActive else { return }
        acelerometro.deviceMotionUpdateInterval = 1.0 / 20.0
        colaDelRebote.addOperation { [weak self] in
            self?.magnitudes.removeAll()
            self?.segundoDesde = 0
        }
        acelerometro.startDeviceMotionUpdates(to: colaDelRebote) { [weak self] m, _ in
            guard let self = self, let m = m else { return }
            self.anotaMuestra(m)
        }
    }

    private func mide(hayActividad: Bool, hayPasos: Bool) {
        if hayActividad {
            actividad.startActivityUpdates(to: cola) { [weak self] a in
                guard let self = self, let a = a else { return }
                self.avisa("movimiento", ["estado": Self.nombre(a), "confianza": a.confidence.rawValue, "en": a.startDate.timeIntervalSince1970 * 1000])
            }
        }
        if hayPasos {
            podometro.startUpdates(from: Date()) { [weak self] datos, error in
                guard let self = self else { return }
                if error != nil { self.avisa("falla", ["cual": "pasos"]); return }
                guard let datos = datos else { return }
                // La cadencia (pasos/s) y el ritmo (s/m) pueden no venir (al arrancar o con pocos pasos): entonces no se mandan y se usan los pasos contados.
                var aviso: [String: Any] = ["pasos": datos.numberOfSteps.intValue, "en": datos.endDate.timeIntervalSince1970 * 1000]
                if let cadencia = datos.currentCadence { aviso["cadencia"] = cadencia.doubleValue }
                if let ritmo = datos.currentPace { aviso["ritmo"] = ritmo.doubleValue }
                self.avisa("pasos", aviso)
            }
        }
    }
}

@objc(MovimientoPlugin)
public class MovimientoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MovimientoPlugin"
    public let jsName = "Movimiento"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "estado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "inicia", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "detiene", returnType: CAPPluginReturnPromise)
    ]

    @objc func estado(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(SensorDelTelefono.compartido.lo()) }
    }

    @objc func inicia(_ call: CAPPluginCall) {
        // Contesta en el acto: lo que diga el sensor llega después, por los avisos.
        DispatchQueue.main.async {
            let r = SensorDelTelefono.compartido.enciende("pagina") { [weak self] tipo, datos in self?.notifyListeners(tipo, data: datos) }
            call.resolve(r)
        }
    }

    @objc func detiene(_ call: CAPPluginCall) {
        call.resolve()
        DispatchQueue.main.async { SensorDelTelefono.compartido.apaga("pagina") }
    }
}
