/* Una pantalla bloqueada, unos avisos y una vibración de mentira: con esto el Swift de la tarjeta corre en una Mac sin Xcode.
   Lo usan `prueba-tarjeta-seguir.mjs` (los toques) y `dibuja-tarjeta.mjs` (cómo se ve). */
import Foundation
import AppIntents
public protocol ActivityAttributes { associatedtype ContentState }
public protocol LiveActivityIntent: AppIntent {}
public enum ActivityState { case active, ended }
public struct ActivityContent<S> { public var state: S; public var staleDate: Date?; public init(state: S, staleDate: Date?) { self.state = state; self.staleDate = staleDate } }
public enum Despedida { case immediate; case after(Date) }
public final class Activity<A: ActivityAttributes> {
    public static var activities: [Activity<A>] { get { (todas as? [Activity<A>]) ?? [] } set { todas = newValue } }
    public var activityState: ActivityState = .active
    public var content: ActivityContent<A.ContentState>
    public init(_ s: A.ContentState) { content = ActivityContent(state: s, staleDate: nil) }
    public var cambios = 0
    public func update(_ c: ActivityContent<A.ContentState>) async { content = c; cambios += 1 }
    public func end(_ c: ActivityContent<A.ContentState>?, dismissalPolicy: Despedida) async { if let c = c { content = c }; activityState = .ended }
}
public var todas: [Any] = []
public struct UNNotificationSoundName { public init(_ s: String) {} }
public final class UNNotificationSound { public init(named: UNNotificationSoundName) {} }
public final class UNMutableNotificationContent { public var sound: UNNotificationSound? ; public init() {} }
public final class UNTimeIntervalNotificationTrigger { public init(timeInterval: Double, repeats: Bool) {} }
public final class UNNotificationRequest { let id: String; public init(identifier: String, content: UNMutableNotificationContent, trigger: UNTimeIntervalNotificationTrigger) { id = identifier } }
public final class UNUserNotificationCenter {
    static let uno = UNUserNotificationCenter()
    public static func current() -> UNUserNotificationCenter { uno }
    var puestos: [String] = []
    public func add(_ p: UNNotificationRequest) { puestos.append(p.id) }
    public func removePendingNotificationRequests(withIdentifiers ids: [String]) { puestos.removeAll { ids.contains($0) } }
}
public class UIImpactFeedbackGenerator { public enum Estilo { case rigid }; public static var veces = 0; public init(style: Estilo) {}; public func impactOccurred() { Self.veces += 1 } }
