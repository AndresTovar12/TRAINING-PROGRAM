// swift-tools-version: 5.9
// EL MOTOR DE LA CARRERA EN SWIFT (Entrega 2, 10 dic 2026). Es la copia en Swift de lo puro de la carrera con GPS (`src/lib/ubicacion.js`,
// `entrenoLibre.js`, `sensorDeMovimiento.js`, `pasoDeCarrera.js`, `trazaGps.js` y lo que usan de `metricas/calculos.js`).
// · La app del iPhone compila estos mismos archivos dentro de su objetivo (`ios/ci/agrega_extensiones.rb`): la carrera corre en Swift aunque la página duerma.
// · `compara-motor` reproduce las trazas con este motor; `scripts/prueba-motor-swift.mjs` lo compara con el de JS en cada `npm run pruebas` (y en la nube).
// Solo Foundation: compila en la Mac, en el iPhone y en Linux.
import PackageDescription

let package = Package(
    name: "MotorDeCarrera",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [
        .library(name: "MotorDeCarrera", targets: ["MotorDeCarrera"]),
        .executable(name: "compara-motor", targets: ["compara-motor"])
    ],
    targets: [
        .target(name: "MotorDeCarrera", path: "Sources/MotorDeCarrera"),
        .executableTarget(name: "compara-motor", dependencies: ["MotorDeCarrera"], path: "Sources/compara-motor")
    ]
)
