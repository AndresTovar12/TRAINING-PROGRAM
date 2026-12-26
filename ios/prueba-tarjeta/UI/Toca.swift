import XCTest
import UIKit
import notify

final class Toca: XCTestCase {
    func testSola() throws {
        let app = XCUIApplication()
        app.launchEnvironment["SOLA"] = "1"
        app.launchEnvironment["PAUSA"] = "3200"
        let casa = bloquea(app)
        let texto = casa.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'Serie hecha' OR label CONTAINS[c] 'Back Squat' OR label CONTAINS[c] 'Allow Live'")).firstMatch
        for _ in 0..<2 where !texto.waitForExistence(timeout: 25) {
            NSLog("NO SE VE")
            XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")); sleep(3); XCUIDevice.shared.press(.home)
        }
        XCTAssertTrue(texto.waitForExistence(timeout: 20))
        NSLog("SE VE %d", texto.exists ? 1 : 0)
        sleep(3)
        var ficha: Int32 = 0
        notify_register_check("mx.prueba.paso", &ficha)
        for vez in 1...15 {
            notify_set_state(ficha, UInt64(vez) + 1000)
            notify_post("mx.prueba.paso")
            usleep(3_000_000)
        }
    }

    private func bloquea(_ app: XCUIApplication) -> XCUIApplication {
        app.launch()
        XCTAssertTrue(app.staticTexts["lista"].waitForExistence(timeout: 20), app.debugDescription)
        let casa = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        sleep(2)
        XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton"))
        sleep(2)
        XCUIDevice.shared.press(.home)
        sleep(3)
        let foto = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); foto.lifetime = .keepAlways; add(foto)
        for nombre in ["Allow", "Always Allow", "Permitir"] where casa.buttons[nombre].exists { casa.buttons[nombre].tap(); sleep(1) }
        return casa
    }

    func testTriserie() throws {
        let casa = bloquea(XCUIApplication())
        var tocados = 0
        for vez in 0..<9 {
            let boton = casa.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", ["Serie hecha", "Empezar ya"])).firstMatch
            guard boton.waitForExistence(timeout: 4) else { NSLog("SIN BOTON en %d", vez); if vez == 0 { print(casa.debugDescription) }; break }
            let f = boton.frame, p = casa.frame
            // El botón de verdad mide 58 y está a 14 de la orilla de la tarjeta; si lo que se lee es más grande, se toca donde se ve.
            let x = f.width < 80 ? f.midX : p.width - 58, y = f.width < 80 ? f.midY : p.height * (vez % 2 == 0 ? 0.77 : 0.74)
            NSLog("BOTON %@ %@ → %.0f,%.0f", boton.label, NSCoder.string(for: f), x, y)
            casa.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)).press(forDuration: 0.06)
            tocados += 1
            NSLog("TOQUE %d", vez)
            usleep(1_600_000)
        }
        XCTAssertGreaterThan(tocados, 6)
    }
}
