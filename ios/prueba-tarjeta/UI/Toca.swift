import XCTest

final class Toca: XCTestCase {
    func testTriserie() throws {
        let app = XCUIApplication()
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
        var tocados = 0
        for vez in 0..<16 {
            let boton = casa.descendants(matching: .any).matching(NSPredicate(format: "label IN %@", ["Serie hecha", "Empezar ya"])).firstMatch
            guard boton.waitForExistence(timeout: 4) else { NSLog("SIN BOTON en %d", vez); if vez == 0 { print(casa.debugDescription) }; break }
            boton.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            tocados += 1
            NSLog("TOQUE %d", vez)
            usleep(1_600_000)
        }
        XCTAssertGreaterThan(tocados, 10)
    }
}
