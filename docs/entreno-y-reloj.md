# El entreno y el reloj: el contrato

**Para quién es:** quien construya la app descargable (App Store, Google Play) o la del Apple Watch / Garmin. La web ya trae el *modo entreno* (pantalla completa, paso por paso). Este documento dice qué datos lo sostienen para que cualquier otro dispositivo —un reloj, una app nativa, la computadora— lea y escriba **lo mismo**, sin tocar la lógica.

> Decisión de Andrés (9 oct 2026): *no* se hace cardio con GPS en la web a medias; se deja todo listo para cuando exista la app descargable y el reloj. Lo que sigue es ese «todo listo».

## 1. La idea en una frase

El entreno es **un dato, no una pantalla**: una lista de pasos (lo que manda el coach) y un avance (lo que hizo el atleta). El paso que «toca» no se guarda: se calcula. Por eso el teléfono, el reloj y la computadora pueden marcar pasos distintos a la vez sin pisarse.

| Pieza | Dónde vive | Qué es |
|---|---|---|
| Pasos | `src/lib/entreno.js` → `pasosDeLaSesion(día)` | La sesión de un día, ya en pasos: ejercicio, descanso, reloj de formato, nota. Se calcula del plan; no se guarda. |
| Avance | `sessionsData[sesionId].entreno` (en `user_app_state.data`) | Lo hecho: marcas con hora. Sí se guarda. |
| Idioma de relojes | `src/lib/entrenoCanonico.js` → `aEntrenoCanonico(plan)` | Los pasos sin nada de pantalla, con palabras neutrales, listos para un adaptador. |

## 2. El avance (lo que se guarda)

```json
{
  "v": 1,
  "nombre": "Lower Strength",
  "inicio": 1791560000000,
  "fin": 1791563600000,
  "oculto": true,
  "hechos":   { "0.1.0": { "t": 1791560060000, "n": "Back Squat", "reps": "6", "kg": "107.5" },
                "d.0.1.0": { "t": 1791560220000, "p": 150 } },
  "saltados": { "3.1.0": { "t": 1791560500000, "n": "Hip Thrust" } },
  "extra":    { "d.0.1.0": 30 },
  "empezados":{ "1.2.0": 1791560900000 },
  "enPausaDesde": 1791561500000,
  "msEnPausa": 240000,
  "senal": 1791561500000
}
```

- **Horas en milisegundos de época** (`Date.now()`). Todo lo que se ve (cuánto queda de un descanso, el tiempo total) se calcula con la hora de ahora: nunca con un contador. Así aguanta una llamada, la pantalla bloqueada o que el sistema mate la app.
- **`nombre`** (10 oct 2026): el nombre de la sesión (sin la duración estimada) cuando se arrancó. Sirve para que el coach reconozca la sesión en sus métricas sin reconstruir el plan.
- **`hechos[clave]`**: el paso se hizo en `t`. `n` es el nombre del ejercicio en ese momento: si el coach cambió ese lugar por otro ejercicio, la marca vieja ya no cuenta. `reps`/`kg`/`seg` solo viajan si el atleta **cambió** lo planeado (`kg` siempre en kilos). `tecnica` queda reservada: el id del video que el atleta grabó de esa vuelta (ver `src/lib/funciones.js`).
- **`oculto`**: ya NO se escribe (23 oct 2026: se quitó la ✕ junto al botón del entreno). Los registros viejos que lo traen se ignoran: la sesión vuelve a ofrecer «Continuar». Un reloj puede ignorarlo.
- **`registro.ruta`** (fuera de `entreno`, en la sesión): `{ lat: [], lon: [] }`, el recorrido del entreno guiado (máximo ~300 puntos) si la persona dijo que sí a «¿Guardamos tu recorrido?» (se pregunta una vez por teléfono, `tl:recorrido`). Se escribe al salir o al terminar; la activity card lo ofrece como el sello «Con tu recorrido». Completo, sin recortar (decisión de Andrés, 23 oct 2026). Ver `lib/recorrido.js` y `features/training/useRecorrido.js`.
- **Paso con GPS**: un ejercicio que termina por distancia de 200 m o más se corre con mapa (`PasoConGps`); al llegar a la meta se marca hecho con `reps` = lo medido (en la unidad del paso) y `seg` = lo que tardó. «Sin GPS» se recuerda por ejercicio en el teléfono (`tl:sin-gps`).
- **La pantalla del paso con GPS** (`PasoConGps`, 23 oct 2026) es la captura «Cardio» de la reestructura visual, NO la oscura del registro libre (esa es de quien entra gratis a registrar): tarjeta del COLOR del tipo de sesión con «Vuelta 3 de 10 · 400 m a 4:30 min/km» y «Te faltan N m», medidor del ritmo contra el que pidió el coach (`ritmoObjetivo`/`estadoDeRitmo` de `lib/recorrido.js`; sin ritmo pedido, solo el número), mapita, distancia/tiempo (y pulso si hay reloj), «Siguiente: …», «Pausar» (congela tiempo y medición) y «Próxima vuelta». Ocupa el lugar del paso (con la barra «Workout» arriba); en un lapso del reloj va en una capa propia.
- **Que la app guíe** (23 oct 2026): la app avanza sola cuando PUEDE saber que algo terminó; la persona toca solo lo que únicamente ella sabe.
  - Sprint (`PasoConGps`): si se llegó avanzando (`llegando`), sale solo con el 3, 2, 1 en cuanto el GPS está listo (`arrancaSolo`); al llegar a la meta se ve el resultado 4 s y pasa solo al descanso (`sigueSolo`; «Seguir» lo adelanta, «Cambiar el resultado» lo detiene).
  - Lapsos por distancia de 200 m o más (`tramo.metros`, de `metrosDeLapso`): el reloj abre el mismo mapa encima (`gpsDelLapso` en `RelojDelBloque`), sin 3, 2, 1 propio (`sinCuenta`: ya lo dio el descanso o el reloj) y pasa al instante al llegar (`segResultado={0}`: quien corre kilómetros seguidos no puede esperar). El tiempo del lapso es el del GPS (`listoConTiempo`). Sin permiso o sin señal: «Seguir sin mapa» / «Lapso listo» a mano. «Sin GPS» se comparte con el sprint por nombre de ejercicio.
  - Al acabar un reloj, si ya sabe el resultado entero lo guarda y cierra solo a los 1.6 s: formato que anota `nada` (intervalos, personalizado) y lapsos completados (`cumplido` con `motivo === 'completo'`). Lo que solo la persona sabe (rondas de un AMRAP, cuántos intervalos de un EMOM salieron, lapsos parados a mano) sigue preguntando.
- **`inicio`** (16 dic 2026, commit 3ae312c y el rediseño de «Entrenar») se sella al ENTRAR al primer paso de la guía (`alEntrarAlPrimerPaso`) o con el primer ✓ de la ficha del ejercicio (`marcaDesdeLaFicha`). Abrir la ficha o el día no lo pone. Salir de la guía sin avance lo quita (`salidaDelEntreno`): la sesión queda «sin empezar». Cada sesión del día (mañana y tarde, o las de un equipo) tiene su propio avance.
- **La pausa del entreno completo** (16 dic 2026, `pausaEntreno` / `reanudaEntreno`): **`enPausaDesde`** es la hora en que se pausó (sin pausa, no está) y **`msEnPausa`** lo que sumaron las pausas ya terminadas. Al reanudar se suma a `msEnPausa` y `enPausaDesde` se borra con `{"__borrar": true}`. El tiempo del entreno es `(fin ?? enPausaDesde ?? ahora) − inicio − msEnPausa` (`transcurrido` en `vistaDelEntreno`); lo que dura una sesión hecha también resta la pausa (`duracionDelTramoS` en `lib/metricas/porSerie.js`, la ficha de stickers y la página del entreno). Al pausar se pausan también el descanso y las cuentas de los pasos que corren (con `pausas`, como `pausaDescanso` y `pausaPaso`); al reanudar siguen. Marcar, saltar o arrancar un cronómetro en pausa la quita. Finalizar en pausa la cierra primero. En pausa el recorrido no graba puntos, y el reloj y la tarjeta de la pantalla bloqueada se quedan quietos en ámbar con «En pausa» (`tipo: 'pausa'` con `fijoS`); corriendo, cuentan desde `inicio + msEnPausa`. Un reloj que solo lee: puede ignorar las dos llaves y su tiempo saldrá con las pausas dentro.
- **`senal`** (17 dic 2026): la última señal de vida. Se escribe al marcar o saltar un paso, pausar o reanudar, y como mucho cada 5 min con el GPS avanzando, un reloj corriendo o el Apple Watch mandando pulso o metros (`latidoDelEntreno`). La **última actividad** (`ultimaActividad`) es la hora más reciente entre `inicio`, `senal`, las marcas de `hechos` y `saltados`, y `enPausaDesde`. Con 6 h sin actividad la cápsula ya no la enseña y finalizarla a mano la fecha en esa última actividad (`finalizaAMano`); con 12 h se cierra sola al abrir la app (`cierreSolo`, solo la app del atleta): con avance queda hecha con `fin` y `completedAt` en su última actividad (cuenta para la semana de esa fecha), con **`cerradaSola: true`** y la línea que haya en el teléfono, sin celebración ni página; sin avance solo se le quita `inicio`. El coach la ve «Hecha · 7 de 18 · se cerró sola».
- **Los botones de la sesión** (29 oct 2026, prototipo de caminos, grupo «La sesión del día»; `features/training/BotonDelEntreno.jsx`, `useBotonesDeLaSesion`): un botón grande por estado, arriba de la lista de ejercicios. Sin empezar, «Iniciar entreno»; en curso, «Seguir con la guía · 14:32» (16 dic 2026; antes «Continuar · 14:32 · 3 de 16»; el mismo azul); hecha, la pastilla «✓ Hecha · 8:55 a. m.» y «Ver tu entreno» (abre la página del entreno). «Marcar como hecha» va gris debajo de la lista, solo sin empezar, para quien entrena sin la app (`terminaSesion`): no abre la página ni celebra. Ya no hay a la vista «Sesión terminada», «Stickers», «Deshacer» ni «Marcar sesión como terminada»: nada que se pueda tocar por error.
- **El «···» de la sesión** (en el encabezado de la tarjeta, o junto a la pastilla si no hay tarjeta; solo en curso o hecha) lleva lo que borra o reinicia y solo pregunta lo que borra. En curso: «Finalizar y guardar», «Descartar entreno» (lo mismo que la bandera de la cápsula, sin pregunta) y la nota (17 dic 2026: vuelven al «···» porque la cápsula no sale con una sesión de más de 6 h ni con una segunda a medias). Hecha: «Ver tu entreno», «Hacerla otra vez» (sin preguntar; lo hecho pasa a `anteriores` y abre el entreno guiado de una vez) y «Marcar como no hecha» (pregunta; lo hecho pasa a `anteriores` y sigue en «Tus entrenos»). **Dejar una sesión EN BLANCO** (`sesionEnBlanco`, antes «Deshacer», 23 oct 2026): el entreno, lo anotado de cada ejercicio (`exercises`), los resultados de los relojes (`formatos`) y el recorrido (`ruta`) pasan a `anteriores` (ver `archivaLoHecho`) y se quitan de la sesión; las notas se quedan. Así, al volver a hacerla, cada reloj corre otra vez.
- **El final del entreno guiado** (29 oct 2026): ya no hay pantalla «Entrenamiento terminado» con «Terminar sesión». En el ÚLTIMO paso que queda (`esElUltimoPaso`: el único sin marca, contando los opcionales; un descanso nunca lo es) «Listo» se vuelve «Mantén para terminar» (`BotonDeMantener`: una barra azul se llena en 900 ms; soltar antes no hace nada y un toque corto avisa «Mantén presionado para terminar.»). Al llenarse marca ese paso y termina (`terminarSesion`): guarda, cierra y abre la página del workout con `recien`. «Tu entreno» trae su barra flotante para cerrar con pasos pendientes (16 dic 2026: «Desliza para finalizar»; antes «Terminar ahora» al fondo). «Finalizar», no «Terminar», en todo lo del entreno: el último paso dice «Último ejercicio · mantén la bandera para finalizar». Si ya no queda ningún paso y la sesión no está terminada (datos viejos, o lo último fue «Saltar» el último paso, «Anotar resultados» o el resultado de un reloj), se termina sola. La carrera y el cronómetro del registro libre también terminan manteniendo el botón.
- **Un descanso** (`d.<clave>`) guarda `t` (cuándo terminó) y, si tenía cuenta, `p` (lo que se planeó, en segundos): junto con el `t` del paso anterior dice cuánto descansó de verdad. Un descanso que se cerró solo porque el atleta hizo un paso de adelante no lleva `p` (no se tomó).
- **`saltados`**: igual, pero el paso se saltó. Sigue pendiente en la lista.
- **`extra[clave]`**: segundos que se le sumaron a un descanso («+30 s»). **`empezados[clave]`**: cuándo se arrancó el cronómetro *opcional* de un paso con tiempo.
- **El paso actual = el primer paso de la lista sin marca.** No se guarda. Un descanso empieza cuando se marcó el paso anterior. Nada avanza solo.
- **Son objetos por llave, nunca listas**, a propósito: la base mezcla los objetos llave por llave a cualquier profundidad y *reemplaza* las listas enteras (ver `src/lib/estadoPorPartes.js`).

### Lo que deja un Set con reloj (`sesión.formatos[<idx>]`, 10 oct 2026)

Además del resultado de siempre (`anota`, `valor`, `extra`, `seg`, `tramos`, `de`, `en`), el reloj de un Set deja la **huella de cada tramo hecho**, en el mismo orden que `tramos`:

- **`ventanas`**: `[[empezó, terminó], …]` en milisegundos de época. Cada «Listo» cierra una y abre la siguiente; con la pantalla dormida cada ventana termina donde empieza la siguiente (no donde llegó el aviso). Una pausa dentro de un tramo no mueve su hora de arranque. El tramo que cortó el tope o el «Terminar» no tiene ventana (no se completó).
- **`lapsos`**: `[{ tipo: 'trabajo'|'descanso', plan, etiqueta, texto, vuelta }]`: qué era cada tramo (`plan` = segundos planeados o `null` si espera «Listo»; `texto` = lo que pedía, como «400 m»).

Con eso, y con el pulso del reloj de pulsera para esas horas, el coach ve «Por lapso» (`lib/metricas/porSerie.js`). Un reloj guardado antes de este cambio no trae ventanas: se acepta y simplemente no se corta por lapso. Pruebas: `scripts/prueba-formatos.mjs` y `scripts/prueba-entreno.mjs`.

### Cómo se escribe

La app no manda el estado entero: manda un **parche** con solo lo que cambió, a la función `mezclar_mi_estado` (`supabase.rpc('mezclar_mi_estado', { p_usuario, p_cambios })`). Borrar una llave se dice con `{"__borrar": true}`, no con `null`. Un «Listo» desde un reloj es, por ejemplo:

```json
{ "wr:sessions": { "<sesionId>": { "entreno": { "hechos": { "0.2.0": { "t": 1791560120000, "n": "Back Squat" } } } } } }
```

La llave de arriba es `wr:sessions` (con `@<programa>` detrás si el atleta tiene equipo: ver `claveDe` en `PlanContext`) y `sesionId` es `<fase>-w<semana>-d<día>` (ver `sessionId` en `training-utils.js` y `useIdDeSesion`). Dos dispositivos que marquen pasos distintos se juntan solos; si marcan el mismo, gana la última escritura de esa llave.

Para que el progreso de siempre (peso, repeticiones, récords, la IA) siga funcionando, la web además escribe en `exercises[idx]` al dar «Listo» (ver `exDataTrasListo` en `src/lib/entrenoDatos.js`). Una app nativa que quiera lo mismo debe hacer lo mismo; si solo marca pasos, el entreno avanza pero el historial de pesos no.

## 3. Las claves de los pasos

| Paso | Clave | Ejemplo |
|---|---|---|
| Ejercicio | `<idx>.<vuelta>.<lapso>` | `0.3.0` = ejercicio en la posición 0 de la lista del día, vuelta 3 (el lapso es siempre 0: un ejercicio con varios lapsos es un Set con reloj) |
| Set con reloj (AMRAP, EMOM… o varios lapsos) | `r.<idx>` | `r.2` |
| Nota (día de puras notas) | `n.<idx>` | `n.1` |
| Descanso | `d.<clave del paso anterior>` | `d.0.1.0` |

`idx` es la posición del ejercicio en `day.exercises`: la misma con la que la app ya guarda lo que anota el atleta. Insertar un ejercicio a media lista corre las posiciones; la marca lleva `n` para no confundirse, pero el progreso de lo recorrido se pierde. Es una limitación heredada de cómo se guarda desde siempre.

## 4. El entreno en el idioma de los relojes

`aEntrenoCanonico(plan, { nombre })` devuelve `{ v, nombre, deporte, pasos, grupos }`. Ejemplo (Back Squat ×5 al 78 % con 150 s de descanso, y una plancha ×2):

```json
{
  "v": 1, "nombre": "Lower Strength", "deporte": "fuerza",
  "pasos": [
    { "clave": "0.1.0",   "tipo": "trabajo",      "nombre": "Back Squat", "termina": { "por": "reps",   "valor": 5   },
      "meta": { "tipo": "porcentaje1RM", "min": 78, "max": 78 }, "opcional": false, "serie": 1, "vuelta": 1, "vueltas": 5 },
    { "clave": "d.0.1.0", "tipo": "recuperacion", "nombre": "Descanso",   "termina": { "por": "tiempo", "valor": 150 }, "meta": null, "opcional": false },
    "…",
    { "clave": "1.2.0",   "tipo": "trabajo",      "nombre": "Plancha lateral", "termina": { "por": "tiempo", "valor": 30 }, "meta": null,
      "opcional": false, "porLado": true, "serie": 2, "vuelta": 2, "vueltas": 2 }
  ],
  "grupos": [ { "serie": 1, "repeticiones": 5, "opcionales": 0, "desde": 0, "hasta": 8 }, { "serie": 2, "repeticiones": 2, "opcionales": 0, "desde": 10, "hasta": 11 } ]
}
```

- **`termina.por`**: `reps` · `tiempo` (segundos) · `distancia` (metros; km y yardas ya convertidos) · `calorias` · `boton` (termina cuando el atleta lo dice).
- **`meta.tipo`**: `porcentaje1RM` · `peso` (kg) · `intensidad` (%) · `rpe` · `rir` · `ritmoPorKm` (segundos por km) · `zonaFC` · `potencia` (W) · `ritmoNadoPor100m` (segundos) · `texto` (lo que no encaja, tal cual lo escribió el coach). Los kilos que salen de «78 %» dependen del 1RM del atleta y **no** viajan aquí.
- **`tipo`**: `trabajo` · `recuperacion` · `nota`. Reservados: `calentamiento` y `enfriamiento` (hoy el editor no los marca).
- **Un reloj de formato** (AMRAP, EMOM, Tabata, intervalos…) sale ya **expandido en sus tramos con tiempo** (`clave` = `r.2#0`, `r.2#1`…, y `desde` = `r.2`); un reloj solo entiende pasos con tiempo.
- **Un Set en lapsos personalizados** con más de un tramo de trabajo (varios lapsos o varias rondas) es, para el atleta, UN paso con reloj (`r.<idx>`: una sola puerta de inicio), pero para un reloj de pulsera es la sucesión de sus lapsos: sale **abierto en sus pasos de trabajo y descanso, con su distancia, su ritmo y su zona** (`clave` = `r.0#0.1.0`, `r.0#d.0.1.1`…, y `desde` = `r.0`). Con un solo lapso y una sola ronda no lleva reloj: es un ejercicio más.
- **`grupos`**: pista para plegar repeticiones. El Set de la `serie` 1 se repite 5 veces y ocupa los pasos 0 a 8 (incluidos los descansos *entre* vueltas); el descanso de *después* del Set (índice 9) queda fuera. Con vueltas opcionales («5-6 veces») `opcionales` las cuenta y van al final. Un adaptador que no pliega usa la lista plana.
- **`deporte`**: `fuerza`, `velocidad`, `correr`, `bici`, `natacion`, `yoga`, `movilidad`, `recuperacion`, `futbol`, `pruebas`, `equipo`, `terapia`, `clase`, o `null` en un tipo propio del coach (habría que preguntar una vez «¿qué mide el reloj?»).

La lista plana es el **mapa de regreso**: el paso *i* que ejecutó el reloj es `pasos[i]`, y su `clave` (o `desde`) es lo que se marca en `hechos`.

## 5. Mapeo a cada plataforma (de la investigación del 9 oct 2026; verificar al integrar)

**Apple Watch.** Necesita una app **nativa** de iOS (con Capacitor sería un plugin en Swift). WorkoutKit (iOS 17 / watchOS 10): un `CustomWorkout` con calentamiento, `IntervalBlock`s (con iteraciones fijas) y enfriamiento; cada `IntervalStep` es `.work` o `.recovery` con una meta (`.time`, `.distance`, `.energy` o `.open`) y **una** alerta (ritmo, velocidad, zona o rango de pulso, potencia, cadencia). `trabajo` → `.work`, `recuperacion` → `.recovery`; `grupos` → `IntervalBlock`; `ritmoPorKm`/`zonaFC`/`potencia` → la alerta del paso. WorkoutKit **no tiene metas por repeticiones**: un paso `termina.por = reps` se manda como `.open` y su nombre dice «5 reps». El entreno se agenda en la app Entrenamiento del reloj (ventana de ±7 días) y los resultados vuelven por HealthKit (pulso, distancia, ritmo; no los segmentos de intervalo).

**Garmin.** La vía oficial es la *Training API* del Connect Developer Program, pero **las solicitudes nuevas están pausadas** (2026). Alternativa: una app Connect IQ propia, que baja el entreno de nuestro servidor y guía con pulso/ritmo en vivo. El formato es un archivo FIT: cada paso es un `workout_step` con `duration_type` (`time`, `distance`, `calories`, `open`, `repeat_until_steps_cmplt`), `target_type` (`speed`, `heart_rate`, `power`, `open`) e `intensity` (`warmup`, `active`, `rest`, `cooldown`). `grupos` → pasos de repetición. Garmin limita los pasos de un entreno (verificar el tope vigente): ahí conviene plegar con `grupos`.

**COROS, Polar, Suunto, Wahoo.** Entran por sus programas de socios o por TrainingPeaks como puente (de pago); con este formato cada uno es un adaptador chico más una solicitud.

## 6. Cómo arranca un reloj (para quien guíe desde otro dispositivo)

**Un solo «empezar» por intención.** Andrés (9 oct 2026): «si ya le piqué a iniciar entrenamiento y se supone que tú me guías, ¿por qué no inicias el reloj?». La regla, que cualquier app o reloj que guíe debe repetir:

- Cuando la persona **avanza** (iniciar o continuar el entreno, «Listo», «Seguir», «Saltar») y el paso al que llega es un **reloj**, el reloj corre solo, con una cuenta de 3 segundos que se puede cancelar. Nadie empieza a correr en el mismo instante en que toca un botón.
- Cuando la persona **vuelve** a un paso (atrás, «Ver todo») o **cancela** la cuenta, nada arranca; tampoco al recargar la app (el entreno guiado solo se abre con su botón): ve el Set con su botón «Empezar» (o «Seguir», si el reloj iba a medias).
- Un reloj que ya tiene resultado no arranca solo.
- **Un descanso que llega a cero termina solo**: avisa y se pasa al paso que sigue (un instante después, para que se oiga el aviso). «Seguir» lo adelanta y «+30 s» lo alarga antes de que acabe; ya no cuenta hacia arriba («+0:09»). Andrés (9 oct 2026): eso «podría perder el punto de que la app guíe en el entrenamiento y podría ser redundante con el botón de +30 s». Un descanso escrito con palabras («Recuperación total») no tiene cuenta y espera «Seguir». Un ejercicio, en cambio, siempre espera el «Listo» de la persona.
- **En el descanso se ve el video del ejercicio que sigue**, dentro de la tarjeta «Sigue» (la misma tarjeta de video de la pantalla del ejercicio). Andrés (10 oct 2026): «que mientras está el atleta en descanso pueda ver el video del ejercicio que sigue». Sin video (o si el paso que sigue es un Set con reloj), «Sigue» es la tarjeta de siempre, abajo junto a los botones.

## 7. Lo que NO está (a propósito)

- (Actualizado 27 oct 2026) La app de iPhone YA existe (TestFlight, ver `docs/app-iphone.md`) y trae el GPS del teléfono con pantalla bloqueada (`lib/nativo.js`) y el mapa de Apple (`MapaNativo.jsx`). Este documento y `entrenoCanonico.js` siguen siendo la base de los pasos; el adaptador del reloj es la app TrainingLabWatch.
- **El GPS en la web** solo mide con la pantalla encendida (el navegador no da ubicación en segundo plano); la carrera con pantalla bloqueada es de la app. Desde el 27 oct 2026: un punto por segundo, el temblor de alguien parado no suma metros, y en una pausa el GPS sigue encendido (se ignoran los puntos) para no perder segundos al reanudar.
- **El ritmo en vivo sale de los PUNTOS, igual que la distancia** (6 nov 2026, `docs/superpowers/specs/2026-11-06-ritmo-en-vivo.md`). Antes salía de la mediana de la velocidad que da el iPhone (`vel`), que en una carrera salió baja: marcaba 5:58, 6:17 y 6:25 /km a quien iba a 5:00. Ahora, en `enVivo(muestras, ahora?)` (`lib/ubicacion.js`): la distancia de la ruta (`dist` de las muestras, que ya excluye los puntos parados) en los últimos `VENTANA_RITMO_S` = 20 s entre esos segundos; el punto de partida es el más cercano a 20 s atrás sin pasar de 30 s, y si la ruta avanzó menos de `MINIMO_RITMO_M` = 15 m es `null` (parado). Lo que se ve es la mediana de los últimos 3 cálculos (uno por punto; se necesitan 2 de 3 con ritmo). Reglas de borde: (1) la ventana **no cruza una pausa** (a mano o automática): el primer punto tras reanudar queda marcado `sp: 1` (`agregaPunto(..., { trasPausa })`, lo pone `pasoDeCarrera` y `PasoConGps`) y no se mira antes de él, porque en la pausa no llegan puntos ni corre el tiempo pero la persona se pudo mover (80 m caminados en pausa daban 3:30 /km falso); tras reanudar no hay ritmo hasta tener 20 s nuevos; (2) **hueco del GPS**: sin ningún punto entre 20 y 30 s atrás (un túnel) no hay ritmo, no se inventa; (3) con `ahora` (el segundo del entreno; la pantalla de la carrera y `PasoConGps` lo pasan) y más de 10 s sin puntos nuevos tampoco hay ritmo: si no, el último se quedaba pegado (el GPS con error de más de 20 m ya no mete puntos); (4) quien se detiene y no se pausa (pausa automática apagada, o nadar) ve el ritmo pasar a `null` unos 16 s después, y al volver a moverse sale lento (el rato parado cuenta dentro de la ventana de 20 s) y se corrige solo en ~20 s. `vel` se queda para la pausa automática y la ruta, no para el ritmo. El mismo `vivo.ritmoSKm` llega a la pantalla, a la tarjeta de la pantalla bloqueada (`EntrenoLiveActivity`) y al Apple Watch (el texto lo arma `PantallaDeCarrera` y se manda tal cual); la bici lo enseña como velocidad (3600 / ritmo) y Nadar como ritmo por 100 m (ritmo / 10). El reloj sin iPhone mide por su cuenta (`MedidorDelReloj.swift`) y enseña el ritmo PROMEDIO (tiempo ÷ distancia, `VistasDelReloj.swift`), no el de ahora.
- **Parado no suma metros (30 oct 2026, `agregaPunto` en `lib/ubicacion.js`).** Bajo techo el GPS deriva despacio y salta varios metros al cambiar de satélite; antes un solo punto que se alejaba más que su error sumaba el salto entero (simulado: 200 m en 10 minutos quieto en un cuarto). Ahora moverse se decide con una ventana:
  - El **ancla** es el último lugar firme. Parado, cada punto entra en el lugar del ancla (`q: 1`, cero metros) con su lugar real en `r`.
  - **Señales de moverse**: con la velocidad del iPhone, que la dé (≥ 0.5 m/s) y que el punto de verdad se haya desplazado eso desde el anterior (la velocidad con ruido de alguien quieto no basta, ni un salto de un segundo); sin ella, la distancia de los últimos 5 s (≥ 1 m/s) y ese mismo paso.
  - **Saliendo de parado**, un punto es candidato (`c: 1`) si hay señales de moverse y se salió del radio del ancla (`max(su error, error del ancla)`) o el iPhone dice que va a más de 1 m/s. Se acepta con 3 candidatos seguidos (3 s); con 2 si ya está fuera del radio y va a más de 1 m/s (correr no espera 3 s). Al aceptar, los candidatos vuelven a su lugar real (no se pierde el arranque) y el punto nuevo es el ancla.
  - **Ya en movimiento**, cada punto con señales de moverse cuenta, segundo a segundo (la cámara y el punto del mapa no avanzan a saltos); el primero sin ellas lo deja parado.
  - La ruta que se guarda solo lleva `t`, `lat` y `lon` (`q`, `r`, `c` y `vq` viven solo mientras corre). Prueba: `scripts/prueba-ruta.mjs` (quieto 10 min con deriva, sin velocidad / con 0 / con ruido de 0.3 a 1.4 m/s: menos de 10 m en cinco sorteos; caminando, la distancia arranca en 3 s con el iPhone y 8 s en la web).
- **La pausa automática: a pie con el rebote del cuerpo, sobre ruedas con el GPS (3 nov 2026; spec `docs/superpowers/specs/2026-11-03-pausa-automatica-rebote.md`).** Historia: el 2 nov, parado en la calle entre edificios, la carrera sumó 50 m en 87 s (el iPhone daba ~0.9 m/s quieto y la posición brincaba con esa velocidad) y se agregó el sensor de movimiento. El 3 nov (builds 79-80) el podómetro y la actividad decidían y daban pausas en falso (el podómetro avisa cuando quiere) o tardaban hasta 17 s (con error alto se descartaban las lecturas). Ahora:
  - **Las familias** (`desplazamiento`, `desplazamientoDe` en `lib/actividades.js`): toda actividad con mapa es `pie` (correr, caminar, senderismo, trail) o `ruedas` (bici, patines, surf, remo, kayak). Una propia lo dice al crearla («¿Cómo te mueves?»); una vieja, al iniciarla la primera vez (`HojaComoTeMueves`); se cambia en «Creadas por ti». El cronómetro guarda la familia (`desplazamiento`; uno viejo, la de su deporte, `familiaDelDeporte`). Sin mapa no hay pausa automática.
  - **El sensor.** `MovimientoPlugin.swift` (registrado en `MainViewController.swift` y en `ios/ci/agrega_extensiones.rb`) enciende `CMMotionActivityManager`, `CMPedometer` y, desde el 3 nov, `CMMotionManager.deviceMotion` a 20 Hz. Cada segundo manda un aviso `rebote` con la desviación estándar de la magnitud de `userAcceleration` (g, sin la gravedad) de ese segundo; el rebote no pide permiso. `estado()`/`inicia()` dicen `hayRebote`. Swift no decide nada. El permiso de movimiento (`NSMotionUsageDescription`: «Para saber cuándo te detienes y no sumar metros de más») lo pide iOS en la primera carrera.
  - **Las señales** (`senales`, `lib/sensorDeMovimiento.js`): `rebota` (el último aviso ≥ `REBOTE_MINIMO` y de hace menos de 2 s), `sinRebote` (segundos seguidos por debajo; cada aviso cuenta el segundo de antes), `reboteVivo` (llegó un aviso en los últimos 2.5 s; si no, como sin acelerómetro) y `enBici` (la actividad dice «en bici»). **`REBOTE_MINIMO` = 0.12 g**, un punto de partida: se ajusta con las trazas reales. El podómetro y la cadencia ya no deciden (se siguen guardando en la traza).
  - **A pie, con acelerómetro** (`decideMarcha` en `lib/entrenoLibre.js`): pausa con 1.5 s seguidos sin rebote (el GPS no participa). Reanuda con rebote ≥ 1 s Y avance real del GPS (la mediana de los pasos de cada segundo de los puntos con error ≤ 20 m de los últimos 5 s ≥ 0.6 m/s, `AVANCE_A_PIE`; hasta el 5 nov era 1.2 y caminar lento no se reanudaba): mover el teléfono con las manos da rebote pero no avance. Sin GPS bueno (ningún punto con error ≤ 20 m en 10 s, un túnel): reanuda con 3 s seguidos de rebote. Perder la señal nunca pausa. **Los metros:** sin rebote el punto entra parado (`agregaPunto` con `quieto`) aunque todavía no se haya pausado; con rebote y avance, `mueve`; si no, las reglas del GPS. Ojo (5 nov, medido con trazas sintéticas): parado entre edificios con error de 15-20 m y el GPS «caminando» a ~0.9 m/s, mover el teléfono con las manos reanuda en falso al segundo de rebote (la barra de 0.6 deja pasar ese avance falso) y suma metros mientras dura; con error de 25 m reanuda a los 3 s de rebote por la regla sin GPS bueno, sin sumar metros.
  - **Sobre ruedas o en el agua** (y a pie sin acelerómetro, la web): velocidad = desplazamiento de los últimos 5 s entre el tiempo, con los puntos de error ≤ 30 m (con mucho error también cuentan). Ruedas: pausa con < 1.0 m/s 3 s seguidos si la actividad no dice «en bici»; reanuda con > 2.0 m/s 2 s seguidos. A pie sin acelerómetro: < 0.6 y > 1.0. Sin puntos en 5 s no decide nada. El rebote no se usa. **Bici y patines (5 nov 2026)**: con lectura buena (error ≤ 20 m) cuenta la velocidad del iPhone: pausa con < 1.5 m/s (`VELOCIDAD_PARA_PAUSAR_SOBRE_RUEDAS`) 2 s seguidos si la actividad no dice «en bici» (parado, el iPhone inventa ~0.9 m/s y queda abajo); reanuda con > 2.0 m/s 2 s seguidos, con la velocidad del iPhone o con el desplazamiento de 5 s. Con error > 20 m, el desplazamiento de 5 s y 3 s, como antes. Surf, remo, kayak y las propias sobre ruedas o en el agua, igual que antes (`pausaConVelocidad` decide por el id de la actividad; la traza lo guarda en `actividad`). «N s seguidos» (`racha`): de la primera a la última lectura que cumplen, sin huecos de más de 2 s, pasan N s o más; con una lectura por segundo, 2 s son tres lecturas seguidas. El veto «en bici» retrasa la pausa lo que el sensor tarde en dejar de decirlo: si lo dice 5 s después de parar, pausa a los 5.4 s; 10 s, a los 10.4 s.
  - **Para las dos** (`decidePausaAutomatica(estado, marcha, ahora, { reanudadoEnS, pausadoEnS })`): después de reanudar (sola o a mano), 8 s sin poder pausar; después de una pausa automática, 3 s sin poder reanudar. La pausa cuenta desde que se detuvo (nunca antes de arrancar o reanudar). El interruptor «Pausa automática» manda: apagado no corre nada de esto (tampoco «sin rebote no suma»; la ruta queda con las reglas del GPS).
  - **En la ruta** (`agregaPunto(muestras, punto, t, sensor)`): `quieto` → el punto entra parado (`q: 1`) diga lo que diga el GPS. Saliendo de parado con `mueve` basta una señal del GPS (señales de moverse o fuera del radio); con `null`, la ventana de 3 candidatos de siempre. Parado guarda `vel: 0` (la del iPhone en `vq`); el ritmo de ahora ya no usa `vel`, sale de la distancia de la ruta (ver arriba).
  - **Reglas del GPS más estrictas** (la ruta, siempre): con error de más de 12 m la velocidad del iPhone no cuenta (se usa la distancia de los últimos 5 s, ≥ 1 m/s) y salir de parado sin sensor pide además alejarse 5 m más allá del radio del ancla.
  - **Un solo camino** (`lib/pasoDeCarrera.js`): lo que hace la carrera con cada punto (pausa automática y luego la ruta) y con cada aviso de rebote (solo la pausa, sin esperar al GPS). Lo usan `useCronometroLibre` y la prueba que reproduce trazas, así que hacen exactamente lo mismo.
  - **La traza del GPS** (`lib/trazaGps.js`, formato `traza-gps/3`). Solo cuentas de prueba (las de `cuentas_de_prueba`, `soy_cuenta_de_prueba`) y el dueño: «Guardar traza del GPS» en Ajustes de la carrera. Se anota cada punto, cada aviso del sensor tal como llegó (también `rebote`, con `valor`) y cada cambio de marcha (`marcha`, `{ a: 'quieto' | 'en-marcha', motivo: 'sin-rebote' | 'rebote+avance' | 'sin-gps' | 'gps-lento' | 'gps-rapido' }`), con la familia de la carrera; en el teléfono (`localStorage`, solo la última, hasta 3 h; nunca se sube). Las `/1` y `/2` se siguen leyendo (sin rebote: reglas del GPS). «Exportar la última traza» la entrega con `entregaArchivo`. Se pone en `scripts/trazas/`; `prueba-ruta.mjs` reproduce todas y dice, parada por parada, los segundos para pausar y reanudar, las pausas en falso y el rebote parado y en marcha (p10/p50/p90, para ajustar `REBOTE_MINIMO`). Las paradas de verdad salen de `paradas` (se pueden escribir a mano en el archivo: `[[desde, hasta], …]` en segundos) o, sin ellas, del GPS mirando hacia adelante (`paradasDe`). Exige: `quieto-*.json` menos de 5 m y la pausa en menos de 10 s; `corriendo-*.json` ninguna pausa; y lo que diga su `esperado`. Las sintéticas las escribe `scripts/trazas-sinteticas.mjs`.
  - **Prueba** (`scripts/prueba-ruta.mjs`, las 8 trazas de B6 en `scripts/trazas/`, contra el código de 6aae0a0). 1, corriendo con el podómetro callado 9 s y una lectura a 0.3 m/s: antes pausaba en falso a los 45.4 s; ahora no. 2, girar el teléfono 5 veces corriendo: ni antes ni ahora pausa. 3, parar de golpe con el GPS a 25 m inventando 0.9 m/s: antes pausaba a los 15.4 s; ahora a los 2 s. 4, parado moviendo el teléfono: antes se reanudaba (a los 24.4 s) y volvía a pausar; ahora sigue en pausa. 5, volver a correr: antes reanudaba a los 3.4 s; ahora a los 1.4 s. 6, túnel corriendo 15 s: ni antes ni ahora pausa. 7, bici en el semáforo entre edificios: antes nunca pausaba; ahora pausa a los 7.4 s (el contrato pide ≤ 4 s: con un promedio de 5 s y 3 s seguidos no se alcanza; queda `pendiente` en la traza) y reanuda a los 2.4 s. 8, bici con una lectura mala: ni antes ni ahora pausa. Bici con la velocidad del iPhone (5 nov, contra 9f65c30): para de golpe a 6 m/s con el iPhone en 0.9 m/s, antes 7.4 s, ahora 2.4 s; una lectura a 0.5 m/s, no pausa; dos lecturas a 1.2 m/s (1 s), no pausa; parada con el iPhone brincando entre 0.5 y 1.4 m/s, antes 7.4 s, ahora 2.4 s y no se reanuda. El 7 sigue en 7.4 s porque, parada, todas sus lecturas traen error de 25 m. Quieto 3 min en la calle (cinco sorteos): 0 m y la pausa a los 2 s; sin acelerómetro (la web) 0-66 m, porque la pausa a pie espera < 0.6 m/s de desplazamiento y el GPS «camina» a ~0.9. Caminar después de 20 s quieto: la distancia arranca a los 2.4 s y da 203 m. Correr parejo: lo mismo con y sin sensor, sin pausas. Caminar lento (5 nov): a 1.0 m/s después de una parada, antes nunca reanudaba; ahora a los 2.4 s.
- **El mapa gira con una sola mano (30 oct 2026).** La brújula del iPhone gira el mapa (`setHeadingFollow`, parche del plugin). Con cada punto la página mandaba también su rumbo atrasado (`followCamera({ heading })`) y en el carro el mapa regresaba 2-3° y volvía a avanzar. Ahora, si la brújula sigue al mapa, el parche ignora el `heading` de la página y la página ya no lo manda (`giraConBrujula` en `MapaNativo.jsx`); solo lo manda con «norte arriba», en los mapas sin brújula y en el respaldo sin parche. Yendo a más de 2 m/s gira el rumbo del GPS (`course`) y la brújula se calla, como Apple Maps al manejar; el cambio entre los dos se suaviza con el mismo 0.4 por lectura de la brújula. Si iOS marca la brújula como no confiable (`headingAccuracy < 0`), sus lecturas se siguen descartando; en el carro el rumbo del GPS cubre ese hueco.
- Lo que el sensor mide de vuelta (pulso, ruta, ritmo por vuelta) no tiene dónde guardarse todavía. Cuando haya app nativa: probablemente `entreno.sensor` por paso, con la misma regla de objetos por llave.
- «Grabar técnica para el coach» está apagado (`src/lib/funciones.js`); hoy solo existe su botón con «Pronto» y el campo `tecnica`.

## 8. Cómo probarlo

```
node scripts/prueba-entreno.mjs            # los pasos y el avance, con horas inventadas
node scripts/prueba-entreno-datos.mjs      # lo que se dice de un paso y el registro de siempre
node scripts/prueba-entreno-canonico.mjs   # el idioma de los relojes
```

## 9. Conectar Salud y el Apple Watch al crear la cuenta (1 nov 2026; antes, 30 oct)

Son **dos pasos** del inicio (`src/features/inicio/Inicio.jsx`), en la app del iPhone, para todos los atletas, tengan o no Apple Watch. Detalle y textos en `docs/inicio.md`.

- **`reloj` = «Conecta Apple Salud»** (`CuerpoDeSalud`): igual para todos, solo habla de Salud (qué entra y qué sale). «Conectar Apple Salud» abre `ConectaReloj` con `empezar="pedir"` y `enInicio`; «Ahora no» pasa al siguiente paso sin pedir nada. Fuera del inicio (Home, Mi perfil → Dispositivos, `ConectaRelojGlobal`; «Empieza aquí» se quitó el 2 nov 2026) se sigue usando `CuerpoDeConectar` («Conecta tu Apple Watch» / «Conecta Apple Salud» con su tarjeta oscura) y sus pantallas «Listo» y «Falta un paso».
- **«Conectando Apple Salud…»** (`ConectandoSalud.jsx`): barra y cuatro renglones. Regla: **nada avanza por tiempo**, cada renglón se marca cuando termina su llamada real (`pideSalud`; `revisaPermiso` + `conectaEnLaCuenta`; `traeLoDeAntes` con su `alAvance({ fase, hechos, total })`; la recuperación + `guardaPrevias`). Las únicas esperas: 8 s para «Continuar» y 1.5 s de la pantalla verde. `traeLoDeAntes` devuelve `{ estado: 'ya' | 'nada' | 'listo' | 'fallo', entrenos, dias }`, nunca rechaza, y solo hay una lectura a la vez (si `SincronizaReloj` ya la arrancó, quien llegue después se cuelga de esa). Lo de antes sigue siendo solo para las cuentas: va a `actividades_previas` y `recuperacion_previa` y ninguna pantalla lo enseña.
- **Fuera del inicio** «Conectando» ya no dibuja un reloj cuando no hay reloj emparejado: sin reloj sale el corazón de Salud (`RelojDibujado modo="sync"` solo con reloj).
- **`tu-reloj` = «Tu Apple Watch»** (`TuReloj.jsx`, solo en la app del iPhone): a) sin reloj, b) con reloj sin conectar Salud (desde aquí se puede conectar), c) con reloj y la app, Salud conectada, d) con reloj sin la app: pasos para instalarla. El modo de prueba de los administradores cuenta como app instalada, así que da b y c; el caso d solo sale con un reloj emparejado de verdad sin la app (o en la página de prueba con `reloj=sinapp`).
- **Bienvenida:** pastilla «Apple Salud conectada» si conectó, y «Apple Watch listo» solo si además hay reloj con la app. Ya no existe «Apple Watch conectado».
- **En la web:** `AvisoDelReloj`, solo cuenta, con «Continuar»; `tu-reloj` no existe.

Prueba en el navegador: `qa-reloj.html?vista=inicio&reloj=no|si|sinapp` (ver `docs/inicio.md`, «Cómo probarlo»), o `qa-reloj.html?vista=puerta&reloj=si` con la App real y una sesión falsa.

### ¿Quedó conectada? (26 nov 2026)

Una atleta tenía **todo encendido** en Salud → Training Lab y le salía «No pudimos leer nada». La revisión pedía permiso de escribir entrenos **y** al menos un paso de los últimos 60 días; sin pasos se bloqueaba, y los errores se tragaban.

- **Se conecta con lo que iOS confirma:** el permiso de **escribir** entrenos (`ok`). Que no haya datos ya no bloquea. Vive en `src/lib/saludPermiso.js` (`revisaPermisoCon`, puro); `revisaPermiso` de `saludDelTelefono.js` solo le pasa el plugin.
- **Se busca más que pasos:** pasos, pulso, sueño y entrenos (60 días), en ese orden; para en el primero que trae algo (`primero`).
- **Qué ve la persona** (`ConectaReloj.jsx`, en `revisa` y `revisaEnInicio`, y en «Ya lo encendí, revisar otra vez»):
  - escribe y leyó algo: como siempre;
  - escribe y no leyó nada (`sinDatos`): se conecta y dice «Conectado. Tus datos van llegando conforme los registre tu iPhone o tu reloj.» (en el inicio, los renglones 3 y 4 dicen «No hay»);
  - no dio permiso de escribir: «No pudimos leer nada», con los pasos de Salud;
  - `checkAuthorization` falló con error (`noSePudoRevisar`): «No se pudo revisar Salud. Inténtalo otra vez.» con «Intentar otra vez».
  - se cayó otra llamada con error: también «No se pudo revisar Salud» (antes caía en «No pudimos leer nada», que no era lo que pasó). Si fue al guardar la conexión (`conectaEnLaCuenta`, ya había permiso; casi siempre sin internet), la línea de abajo dice «No se pudo guardar tu conexión. Revisa tu internet e inténtalo otra vez.». Si fue la hoja del iPhone (`pideSalud`), «Intentar otra vez» la vuelve a pedir; si fue guardar, solo repite la revisión y el guardado. Si ya se había conectado y lo que falló fue leer lo de antes (solo en el inicio), no bloquea: los renglones 3 y 4 dicen «Se intenta después».
- **El permiso de escribir, en positivo:** dado solo si `workouts` viene en `writeAuthorized`; negado si viene en `writeDenied`; en ninguna de las dos (o sin listas) es «no se pudo revisar», con el error «checkAuthorization: respuesta sin workouts».
- **Diagnóstico de cada intento:** una fila por intento, al final (conectó, no dio permiso, o se cayó). Tabla `diagnosticos_salud` (`docs/sql/2026-11-26-diagnosticos-salud.sql` y `…-topes.sql`; RLS: cada quien inserta lo suyo, el administrador o el dueño lo leen). Guarda dónde (inicio / conectar / otra vez), versión de iOS, versión de la app con su build (`app`, de `App.getInfo()`), si hay reloj emparejado, el permiso de escribir (dado / no / no se pudo revisar), el primer dato leído (pasos / pulso / sueño / entrenos / ninguno), los errores y lo que contestó `checkAuthorization`. Lo anota `src/lib/diagnosticoSalud.js` sin demorar la conexión. En el conector, `ver_atleta` trae `diagnostico_salud` (solo para el administrador).
  - Si se cayó una llamada, la fila dice `escribe` «no se pudo revisar», `primero` «ninguno» y en `errores` la etapa y el texto («pideSalud: …», «conectaEnLaCuenta: …»). Si ya se tenía la revisión, se conserva tal cual y solo se le agrega ese error (`conFallo` en `saludPermiso.js`).
  - **La versión de iOS sale del lado nativo** (`UIDevice.current.systemVersion`, en la respuesta `estado` del plugin EntrenoWatch): desde iOS 26 el navegador deja fija la versión en 18.x (Safari 26 congela el sistema en el user agent). El `userAgent` queda solo de respaldo.
  - **Topes:** `errores` hasta 2000 letras, `detalle` hasta 8 KB (la app guarda `{ recortado: true }` si crece), `app` hasta 40. Solo se conservan las **20 filas más recientes** por persona: un disparador después de insertar borra las más viejas (`diagnosticos_salud_deja_20`, security definer, solo filas del mismo usuario).
- **Prueba:** `scripts/prueba-salud-permiso.mjs` (plugin falso; va en `npm run pruebas`).

## 10. El Apple Watch sin el iPhone (1 nov 2026, parte 3 del encargo «inicio, sin conexión y reloj»)

**La meta:** la persona deja el iPhone en el carro, entrena con el reloj y nada se pierde ni llega dos veces. Maqueta aprobada: https://claude.ai/artifact/WRoxF49VXm14MC7i8HgC86. La cola del teléfono que esto usa está en `docs/sin-conexion.md`, sección 10.

El reloj ya no es solo un control remoto. Tiene dos maneras de entrenar:

- **El iPhone guía y el reloj acompaña** (como antes): el iPhone manda lo que toca, el reloj mide el pulso, lo devuelve en vivo y deja tocar «Listo». Nuevo: al terminar, el reloj manda su pulso con `transferUserInfo` (modo `acompana`) y le llega al entreno del iPhone en segundos, sin esperar a Salud.
- **El reloj solo**: con el plan que le llegó, entrena una sesión del plan o un entreno libre. Toda la lógica corre en el reloj.

### 10.1 Del iPhone al reloj, antes de salir

- **Qué viaja** (`planParaElReloj` en `src/lib/relojSinTelefono.js` → `PlanDelReloj` en `PlanDelReloj.swift`): las sesiones de hoy y de los 2 días siguientes de TODOS sus programas (coach, fisio, comprado; con `entradasDeHoy`), cada una con su nombre, de quién es (`de`, `rol`), el color de su programa, sus minutos (solo si el nombre los trae) y sus pasos; cuáles ya se hicieron; «Tus actividades» (`tusActividades`, máximo 6); el catálogo para «Ver todas» (las propias primero, en «Tuyas»); la unidad de peso; el id de la cuenta; y si dijo que sí a «¿Guardamos tu recorrido?».
- **Los pasos son los mismos de `pasosDeLaSesion`**, con sus claves (`0.1.0`, `d.0.1.0`, `r.2`, `n.1`), en llaves cortas: serie y vuelta, reps planeadas (texto y número), kilos del plan (de su 1RM o fijos, con la misma regla que `kilosDe` de `EntrenoDelDia`; en libras se ven en libras redondeadas a 5 y se guardan en kilos), si lleva peso, «por lado», segundos de cada descanso, metros de un paso por distancia. Una sesión con más de 150 pasos (o sin pasos: una clase) viaja sin pasos y el reloj la corre como cronómetro.
- **Cuándo se manda** (`PlanAlReloj` en `src/features/reloj/RelojSinTelefono.jsx`, dentro de la app del atleta): al abrir la app y al volver a ella (aunque no haya cambiado: así el reloj sabe a qué hora llegó), y cada vez que cambia el plan, una sesión se termina o hay un entreno libre nuevo. Se arma un momento (1.5 s) después del último cambio, no en cada «Listo». Nunca el plan de un atleta que su coach está mirando, ni un demo workout.
- **Cómo:** por el contexto de WatchConnectivity (`updateApplicationContext`), que llega aunque el reloj esté dormido. El contexto del iPhone lleva el plan Y lo que toca en el entreno que guía el iPhone (`guiado`): `ReceptorDelReloj` los junta para que mandar uno no borre el otro.
- **El reloj lo guarda en disco** (`plan.json`). Como trae 3 días, si el iPhone no se abrió esta mañana, el plan de hoy ya llegó ayer. Debajo de cada sesión: «Llegó a las 7:02».
- **Tope:** el plan se queda bajo 48 KB (el contexto no promete más de ~64 KB): si no cabe, los días de después pierden sus pasos.

### 10.2 Las pantallas del reloj (`VistasDelReloj.swift`)

- **Inicio:** arriba las sesiones de hoy, cada una con su rayita de color, de quién es y sus minutos; las hechas apagadas con ✓. Una sola sesión: tarjeta con «Empezar». Cuatro o más: se ven 3 y «Ver todas». Abajo «Entreno libre»; sin plan o en día de descanso, en azul y grande.
- **Si el plan de hoy no está en el reloj:** «Tu plan de hoy no está en el reloj. Ábrelo en tu iPhone y vuelve aquí.» y «Entreno libre» debajo. Sin plan (o una cuenta de coach): solo «Entreno libre», sin ese aviso.
- **Detalle:** nombre, de quién, minutos, los ejercicios («4×8 por lado»), «Llegó a las…», «Atrás» y «Empezar» (u «Otra vez» si ya se hizo).
- **Una serie:** «2/3 · 5:12», la rayita de series, el ejercicio, «Serie 3 de 4», reps y peso (se tocan para cambiarlos con + y − o con la corona; «Hecho» los guarda), el pulso y «Listo». Un paso por distancia enseña los metros que lleva («320 de 800 m») y vibra al llegar.
- **Los controles** (deslizando a la derecha desde la serie): Pausa, Saltar ejercicio, Terminar y Volver. «Terminar» pregunta: «¿Terminar ahora? Hiciste N de M series. Se guarda lo que hiciste y {quien} lo ve así.» o, sin ninguna serie, «Aún no marcas ninguna serie, así que no se guarda nada.»
- **El descanso:** cuenta solo y vibra al acabar; «+15 s», «Saltar» y «Deshacer el último «Listo»». Un descanso escrito con palabras espera «Seguir».
- **Al terminar:** tiempo, series y pulso medio. «Guardado en tu reloj. Pasa a tu iPhone y a {quien} cuando estén cerca.» hasta que WatchConnectivity dice que llegó; entonces «Ya está en tu iPhone.»; y «{quien} ya lo ve.» solo cuando el iPhone avisa que ya subió. Nada de eso cambia por tiempo.
- **Entreno libre:** «Tus actividades» (4 sin scroll, con su color; «tuya» y «mapa») y «Ver todas» (el catálogo por grupos, con la corona). Las dos con «‹». Las actividades se crean solo en el iPhone. Con mapa: distancia, tiempo, ritmo y pulso con el GPS del reloj. Sin mapa: tiempo y pulso. Pausa y Terminar.
- **Nadar** (6 nov 2026, `docs/superpowers/specs/2026-11-06-nadar-en-el-reloj.md`): una actividad «Nadar» o una sesión del plan de natación primero pregunta **«¿Dónde nadas?»** (`DondeNadas`). **Alberca:** «¿De qué largo?», 25 m, 50 m u «Otro» (corona o + y −, de 10 a 100 m); sale marcado el último (`nadar.largo` en `UserDefaults`; la primera vez, 25) y al elegirlo empieza. Se ven los largos, el tiempo y los metros; sin GPS, sin ubicación en silencio y sin mapa. **Aguas abiertas:** empieza de una vez, con GPS y ruta como correr. En los dos, el reloj bloquea la pantalla contra el agua solo (`enableWaterLock`; no la primera vez que pregunta el permiso de ubicación, para que se pueda contestar). Cuando el iPhone guía, el reloj no pregunta: acompaña como aguas abiertas, sin suponer una alberca.

### 10.3 El entreno en el reloj (`EntrenoDelReloj.swift`, `MedidorDelReloj.swift`)

- **Las mismas reglas que `lib/entreno.js`:** el paso que toca es el primero sin marca; «Listo» da por hecho lo planeado y solo viaja lo que cambió (`reps`, `kg` en kilos); un descanso empieza con la marca anterior y termina a SU hora (aunque la pantalla estuviera apagada), con `p`; «+15 s» va a `extra`; «Deshacer» le quita la marca al último paso y a sus descansos (como `vuelveAtras`); «Saltar ejercicio» salta lo que falta de ese ejercicio (en una bi-serie, solo ese); la pausa congela el tiempo y alarga el descanso lo que duró.
- **En disco con cada serie** (`entreno.json`, entero, cada vez que cambia algo; el pulso cada 12 lecturas y la ruta cada 30 puntos). Si el reloj se apaga a mitad del entreno, no se pierde nada de lo ya marcado.
- **Volver al entreno:** mientras hay uno en curso, la app abre en él, no en el inicio (al bajar la muñeca o abrir otra app y volver). Si el reloj se reinició, watchOS abre la app (`handleActiveWorkoutRecovery`), se recupera el entreno de Salud (`recoverActiveWorkoutSession`) y sigue donde iba.
- **Salud:** `HKWorkoutSession` y `HKLiveWorkoutBuilder` (los de antes). Cada entreno que guarda lleva en sus metadatos la marca `TrainingLab` (`reloj` o `acompana`). El reloj pide además permiso de la ruta y la distancia la primera vez que lo necesita.
- **Nadar en Salud:** `swimmingLocationType` `.pool` con `lapLength` (el largo elegido) o `.openWater`, en la configuración (`configuracionDeApple`) y en los metadatos (`HKMetadataKeySwimmingLocationType`, `HKMetadataKeyLapLength`). Los largos son los eventos `.lap` del entreno; si Salud no dio eventos pero sí metros, los metros entre el largo (`largosDeAlberca`).
- **Con mapa:** GPS del reloj en precisión alta; la ruta va a Salud con `HKWorkoutRouteBuilder` (puntos con error de 50 m o menos) y al iPhone.
- **Sin mapa, la ubicación en silencio** (`docs/stickers.md`, 8b): precisión baja (~100 m) hasta que hay movimiento de verdad (se alejó más de 80 m, o va a 1.2 m/s o más); entonces alta; tras 3 min quieto, baja. Solo entran a la línea los puntos de 30 m de error o menos. Nunca se vuelve distancia ni ritmo (`sinNumerosDeLaRuta`) y no se guarda en Salud. Solo si dijo que sí a «¿Guardamos tu recorrido?»; nunca con menos de 30 % de batería ni en bajo consumo: ahí no se guarda y no hay línea.
- **La batería:** cada entreno del reloj mide la batería al empezar y al terminar y con qué ubicación iba, y eso se guarda con el entreno (`actividades.metricas.bateria_reloj = { inicio, fin, minutos, ubicacion }`). Para sacar cuánto gasta la ubicación en silencio: `select metricas->'bateria_reloj' from actividades where metricas ? 'bateria_reloj'` (entrenos con `silencio` contra entrenos con `no`, por hora).

### 10.4 Del reloj al iPhone

- **Cada entreno terminado se manda con `transferUserInfo`** (`{ id, resultado }`, el resultado en JSON: `ResultadoDelReloj`). Antes se guarda en disco del reloj (`por-mandar/`) y se borra cuando WatchConnectivity dice que llegó; si la app del reloj se cerró en medio, se manda otra vez al abrirse.
- **En el iPhone, `ReceptorDelReloj` lo guarda en disco al recibirlo**, aunque la web no corra (se activa en `AppDelegate`). Al abrir la app pasa a la cola de la parte 2 con su id y solo entonces se borra (ver `docs/sin-conexion.md`, sección 10).
- **Nadar** agrega al resultado `natacion`: `{ lugar: 'alberca', largo, largos }` (sin ruta) o `{ lugar: 'aguas-abiertas' }` (con `ruta`, `actividad.gps = true`). `v` sigue en 1: es un campo opcional, y un resultado sin él (un reloj sin actualizar, o lo que ya estaba en el disco o en la cola) se lee como siempre. El iPhone (`natacionDe`) saca la distancia de **largos × largo**, ignora cualquier ruta que venga con una alberca y guarda `metricas.natacion` con el entreno. La página y los stickers enseñan mapa solo si hay ruta: en alberca, la franja del tipo y sin los stickers de ruta. Los «largos» de los stickers salen de ahí (`ficha`); en aguas abiertas o con ruta no hay largos; un entreno de antes, sin el dato, supone 25 m.
- **Se ve igual que si se hubiera hecho en el iPhone** (`aplicaSesionDelReloj`, `preparaLibreDelReloj`): las series marcadas en su sesión del plan (`entreno`, `exercises[idx]` con `exDataTrasListo`, la ruta, `completed`), el entreno libre en «Tus entrenos» (aunque no haya señal), y el sticker. En Home, la marca **«Llegó de tu Apple Watch»** en «Tus entrenos» (`registro.delReloj` en una sesión; `metricas.llego_del_reloj` en una fila de `actividades`).
- **El pulso y la ruta de una sesión del plan** se guardan como la fila que Salud habría traído (`crudoDelReloj` → `guardaImportacion`, `origen = 'healthkit'`, con el id del reloj): así «Tu pulso», «Por serie» del coach y los stickers lo ven igual que antes.

### 10.5 Que nada llegue dos veces

- **La regla:** el reloj manda el UUID de su `HKWorkout` con el resultado, y es el id de todo lo que se guarda (cola, `actividades`, `delReloj`). Al traer de Salud (`leeSalud` y `leeLoDeAntes`) se salta todo entreno cuyo UUID ya llegó del reloj (`tl:reloj:llegados`) y todo el que guardó la app del reloj con su marca (`saltaLosDelReloj`: fuente `com.traininglabapp.app…` y metadato `TrainingLab`). Los de antes de esta versión no traen la marca y entran como siempre (el reloj de antes no mandaba nada).
- **Lo que ya hacía `guardaImportacion`** (revisado el 1 nov 2026): SÍ quitaba duplicados, pero por HORA, no por UUID. Busca lo que ya hay en `actividades` dos días antes y después y descarta un entreno que se encima en 70 % o más con uno guardado (`esElMismo`/`separaRepetidos`); a uno del iPhone sin pulso le pone el pulso del reloj (`pulso_de = 'apple_watch'`). Y la base no deja dos con la misma hora al segundo y la misma duración (`unique (atleta_id, origen_clave)`). Eso no bastaba: si Salud traía el entreno del reloj ANTES de que llegara su resultado, se guardaba como `healthkit` y luego el del reloj (otra hora de inicio al segundo, otra duración) entraba como otro. Por eso la marca y el UUID.
- `guardaImportacion` ahora acepta el id de la fila (`idDeLaBase`): repetir el mismo entreno del reloj no hace otro.

### 10.6 Reloj e iPhone al mismo tiempo

- **Empezó en el iPhone:** como antes, el reloj acompaña. Si el reloj ya tiene un entreno suyo, ignora el arranque del iPhone.
- **Empezó en el reloj y se acerca el iPhone:** el reloj sigue mandando. Publica en su contexto «tengo un entreno en curso»; el iPhone dice **«Entreno en curso en tu reloj»** (Home y el botón de la sesión, `EntrenoEnElReloj`) y no deja empezar otro (ni el entreno guiado ni uno libre). Se quita cuando el reloj termina (o si es de hace más de 8 horas: el reloj se apagó).
- **El plan cambia durante un entreno:** el reloj termina con la versión que tenía (los pasos viajan dentro del entreno); el plan nuevo se aplica a lo siguiente.
- **✓ en los dos sentidos:** lo hecho en el iPhone cambia el plan (`hecha`) y se le manda al reloj; lo hecho en el reloj sale con ✓ ahí de una vez y en el iPhone en cuanto llega.

### 10.7 Archivos

| Dónde | Qué |
|---|---|
| `ios/App/TrainingLabWatch/PlanDelReloj.swift` | Lo que viaja (plan y resultado) y el disco del reloj |
| `ios/App/TrainingLabWatch/EntrenoDelReloj.swift` | El entreno sin pantalla: pasos, marcas, descanso, deshacer, pausa |
| `ios/App/TrainingLabWatch/MedidorDelReloj.swift` | Salud, pulso, ubicación (GPS y en silencio) |
| `ios/App/TrainingLabWatch/ModeloDelEntreno.swift` | Todo junto: WatchConnectivity, el plan, empezar, terminar, mandar |
| `ios/App/TrainingLabWatch/VistasDelReloj.swift` | Las pantallas de la maqueta (`VistaDelEntreno.swift`: la de cuando guía el iPhone) |
| `ios/App/App/EntrenoWatchPlugin.swift` | `ReceptorDelReloj` (disco, contexto) y el plugin |
| `src/lib/relojSinTelefono.js` | Lo puro: el plan, leer el resultado, aplicarlo, que nada llegue dos veces |
| `src/lib/relojSinTelefonoApi.js` | A la cola y a la base |
| `src/features/reloj/RelojSinTelefono.jsx` | `RecibeDelReloj`, `PlanAlReloj` (y `SinPlanAlReloj` para una cuenta de coach: su reloj sabe de quién es y que no hay plan), `EntrenoEnElReloj` |

`ios/ci/agrega_extensiones.rb` agrega los archivos nuevos al objetivo del reloj; el Info.plist del reloj trae el permiso de ubicación.

### 10.8 Cómo se probó y qué falta

- `npm run pruebas` corre `scripts/prueba-reloj-sin-iphone.mjs` (30 pruebas): los pasos del reloj son los del iPhone, kilos y libras, el plan y su tope, leer el resultado, la sesión en su lugar (y una sola vez, y «Otra vez», y a medias), el pulso como fila de Salud, la carrera y el pádel, menos de 30 s, el modo «acompana», saltar lo de Salud, la marca, «en curso», y la cola sin señal y al volver (sin duplicar).
- `node scripts/prueba-reloj-webkit.mjs` (9 pasos, no está en `npm run check`): WebKit con perfil de iPhone y el plugin falso (`scripts/qa/reloj-sin-iphone.*`): lo que llegó con la app cerrada pasa a la cola y solo entonces se borra del plugin, sin duplicar, los UUID anotados, «Llegó de tu Apple Watch», «Entreno en curso en tu reloj», el plan como texto y lo que llega con la app abierta.
- El Swift (reloj y plugin) se revisó con el compilador de esta Mac contra el SDK de macOS, con imitaciones de WatchKit y WatchConnectivity (no hay SDK de watchOS aquí); se compila de verdad en la nube (`ios-testflight.yml`).
- **Solo con un Apple Watch de verdad** (los 6 pasos de la parte 3.7): el reloj sin el iPhone, las pantallas, la corona, la vibración, el GPS del reloj, la ruta, la ubicación en silencio y su batería, «volver al entreno», `transferUserInfo` con el iPhone lejos y la app cerrada, y nadar (alberca de 25 y 50 m, «Otro» con la corona, que los eventos `.lap` lleguen en vivo y al final, aguas abiertas con su ruta, y las pantallas en un reloj de 40 mm).

### 10.9 Lo nuevo del entreno, sin el iPhone (23 nov 2026)

Andrés aprobó los dibujos («reloj sin el teléfono, todo junto y revisado») con jerarquía y psicología del usuario: cada pantalla responde primero lo que el atleta mira en un vistazo, y cada palabra dice qué hacer. Lo mismo que el teléfono, con las mismas reglas.

- **Lo que viaja de más** (`pasoParaElReloj`, llaves cortas; ver su comentario): `en` (en qué vas, de `cuentaDelPaso`: «Serie 1 de 3», «Sprint 2 de 4», «Tramo 3 de 8»), `tx`/`sub` (Deporte y la lista: «10 m» y «en 4 seg»; «Por lado» va en `lado`), `sg` (metros que NO se miden con el GPS: un sprint corto, una máquina, la alberca), `lim` (el límite en segundos), `rit` (ritmo meta en seg/km), `zn` (zona del pulso), `mt` (la meta que no se mide, en texto), `cl` (una clase), `f` y `cf` (el reloj de un Set y su `claveFormato`). Los kilos del Híbrido salen de su meta («con 20 kg»). Lo que va por tiempo cuenta `termina.valor` (la clase decía «0 min»). El plan lleva `zonas` (los pulsos que separan las zonas, `limitesDeZonas`) si se sabe el pulso máximo (`umbralesDe`).
- **El reloj de un Set** (`formatoParaElReloj`): AMRAP, EMOM, Tabata, «Por tiempo»… viajan compactos (`p`, `vs`, `tu`, `tope`, `l`) y el reloj los arma igual que `expande`. Lo que dice debajo es el mismo `textoDeAvance` del teléfono («Intervalo 3 de 10», «Ronda 2 de 8»). Al acabar, lo que el reloj ya sabe se guarda solo (el tiempo de un «Por tiempo», los tramos completados) y lo que no, se pregunta una vez: «Rondas completas» y luego «Reps sueltas» (como `ResultadoDelBloque`), o repeticiones, calorías o distancia. Vuelve en `sesion.formatos` y entra a `formatos` de la sesión (`aplicaSesionDelReloj`), como si se hubiera anotado en el iPhone. Unos lapsos personalizados, o unos intervalos con tramos «hasta Listo» (solo un «Por tiempo» de un paso cuenta hacia arriba y se cierra entero con «Terminé»), no viajan con reloj: se marcan con «Listo», como antes. La respuesta a la pregunta se marca al contestar (el descanso de después no corre mientras contesta). Un Set que acabó por tiempo y se guardó solo arranca lo que sigue (regla 19).
- **Regla 19 en el reloj** (`empezados` en `EntrenoGuardado`, en milisegundos DE ENTRENO: la pausa también lo detiene): lo que cuenta un tiempo (un paso por tiempo, un límite, un Set con reloj) espera «Empezar», salvo después de algo que acabó por tiempo (un descanso con cuenta, un tramo que pasó solo): ahí arranca solo. Con «Empezar» hay 3, 2, 1 vibrando, salvo lo que va por marca (un límite, un «Por tiempo»), que arranca al instante. Un paso por tiempo acaba solo a su hora y vibra.
- **El límite** guarda cuánto tardó (`seg` de su marca; el iPhone lo lee igual) y el reloj dice «✓ Lo lograste · Lo hiciste en 47 seg» o «8 seg de más» encima de todo, 3 segundos.
- **Ritmo y zona**: el ritmo es lo más grande (de los últimos ~20 s del GPS), con «▲ Más rápido», «● Vas bien» o «▼ Más despacio» (color, flecha y palabra: nunca solo el color), «Meta 4:20 a 4:30» y abajo la barra y «Faltan 380 m». La zona: el pulso grande con «Más intenso», «Vas bien» o «Más suave» y «Meta 130 a 145». Al salirse vibra 2 veces (no más de una vez cada 20 s; la zona no avisa en el primer minuto del tramo). Sin las zonas del plan, el paso se ve como una serie.
- **La cabeza de cada paso**: una sola barra, «Serie 1 de 3» con sus rayitas, como el teléfono (antes había dos: el «2/5» de la sesión y la del tramo). El pulso, siempre abajo a la derecha. La tarjeta (lo que se toca para cambiar) solo lleva lo que se cambia: en un sprint de 30 m, los kg.
- **«Saltar ejercicio»** en un paso sin ejercicio del plan (Deporte, la lista, un Set con reloj): salta ese paso y su descanso (antes no hacía nada).
- **Cómo se probó y qué falta**: `node scripts/prueba-reloj-sin-iphone.mjs` (sección 5, con la semana de Ana de `scripts/sesiones-de-prueba.json`). El Swift no se pudo compilar aquí (sin compilador de Swift): lo leyó una revisión aparte (sin errores de compilación encontrados; sus fallas de lógica ya están corregidas). Compilarlo antes de subir (como en 10.8) y en la nube con TestFlight. Falta en un Apple Watch de verdad: el 3, 2, 1 y las vibraciones, que el ritmo del GPS no brinque demasiado, la zona con el pulso de verdad y la pregunta de las rondas con la corona.

### 10.10 El iPhone se apaga a media sesión: el reloj sigue solo (11 dic 2026)

Con «Teléfono y reloj», si el iPhone se apaga o se aleja, el entreno NO se detiene: el reloj sigue en la misma sesión y en el mismo paso, sin botón y sin preguntar.

- **Qué lo dispara.** El iPhone lleva 15 s fuera de alcance con el reloj DESPIERTO (`CuentaSinIphone`; menos es un tirón del Bluetooth; si la app estuvo suspendida más de 3 s, la cuenta empieza de nuevo: el modo guiado no siempre tiene la medición de Salud que la mantiene despierta) y el reloj tiene la sesión de hoy en su plan.
  La página manda en cada estado el id de la sesión (`sesion` = `almacén|llave`, `idDeSesionDelReloj`); el reloj la busca en `plan.json` y se coloca en el paso de `clave`.
- **Lo hecho se queda hecho.** La medición de Salud es la misma (el pulso y el tiempo no se reinician); el reloj solo le suma la ubicación si la sesión la pide.
  Los pasos anteriores quedan como hechos con `iphone: true`: el reloj los da por hechos pero NO los manda en su resultado, para no pisar lo que el iPhone anotó.
- **Cada marca viaja sola.** Mientras el reloj sigue solo, cada serie o descanso que marca se manda al iPhone con su `id` (`entreno:clave`), su `clave`, su hora y lo que se cambió en ella (`reps`, `kg`, `seg`; el iPhone los anota en lugar de los del plan) (`mandaToque`: mensaje si está al alcance, `transferUserInfo` si no).
  Al volver, `aplicaLoDelReloj` la aplica una vez y a su hora; las repetidas y las adelantadas no hacen nada.
- **Al terminar** el reloj manda el resultado completo como siempre; si hay diferencia con las marcas sueltas, gana el resultado (`aplicaSesionDelReloj`: la marca del reloj gana en el mismo paso, lo del iPhone no se borra).
- **Si el iPhone vuelve y ahí se marca una serie, el reloj avanza con ella** (12 dic 2026). Cada estado lleva la última serie marcada y su hora (`marcada`, `marcadaMs`: `ultimaMarcada` en `lib/relojGuiado.js`). `avanceConElIphone` decide si avanza, a qué paso y desde qué hora: solo en la misma sesión, solo hacia adelante, solo con una serie (un descanso que acabó por tiempo no cuenta) y a la hora en que se marcó en el iPhone. Si el descanso que sigue ya venció, pasa al siguiente a su hora. Esas series llevan `iphone: true`: no se mandan otra vez. Vibra una vez, y durante 1.5 s no toma un «Listo» (sería el de la misma serie).
- **Si el iPhone termina primero** (volvió y la persona cerró el entreno ahí), el reloj cierra su medición y manda un resultado «acompaña» sin la sesión: la sesión no se aplica dos veces.
- **Límites.** En pausa no cambia de modo (quitaría la pausa solo). Un Set con reloj o un tramo con distancia que iba a la mitad vuelve a empezar en el reloj. Sin la sesión en el plan del reloj, sigue como antes (la cierra a los 45 min sin noticias).
  «Deshacer» en el reloj también deshace esa serie en el iPhone (toque `deshacer`, 12 dic 2026), si es la última hecha ahí.
- Pruebas: `scripts/prueba-reloj-sin-iphone.mjs`, sección 3, y `scripts/prueba-reloj-sigue-solo.mjs` (compila con Swift `CuentaSinIphone` y `avanceConElIphone`). Lo de Swift (`seguirSinTelefono`, `mandaMarcasNuevas` en `ModeloDelEntreno.swift`) no se puede correr sin un reloj: falta probarlo en uno real.

## 11. La pantalla de carrera (2 nov 2026)

Spec: `docs/superpowers/specs/2026-11-02-pantalla-de-carrera.md`. Maqueta aprobada: artifact WVcKiJ2JhyChJqLwP3bhHD (colores **A**, línea **«Con brillo»**).

### 11.1 Qué se ve

- **Colores (opción A).** Fondo negro puro; tarjeta `#0B0C10`; hoja de abajo `#16171C`; etiquetas `#8A8F9C`. Azul de acción `#2F55F0` («INICIAR», «Pausar», «Reanudar», el corredor, la línea). Acento `#FF4D6A` (el tiempo, el pulso, «Finalizar»). Viven en `features/libre/carrera.js` (`C`).
- **Antes de salir.** El mapa entero. Brújula arriba a la derecha; tipo de mapa, 2D/3D y centrar en columna a la derecha. «GPS listo» encima de la fila de tres botones: la actividad (abre `ElegirActividad`), «INICIAR» (círculo de 96 px) y «AJUSTES» (pausa automática, tipo de mapa y «Empezar sin GPS»; desde el 2 nov 2026, solo cuentas de prueba: «Guardar traza del GPS» y «Exportar la última traza», ver la sección 7). Sin mapa (gimnasio, pádel): la hora en grande y «RELOJ» en lugar de «AJUSTES». La barra de la app se queda: `TrainingApp` la presta por contexto (`features/libre/barraDeLaApp.js`); tocar otra sección cierra la carrera.
- **Corriendo, los números.** Negro. Arriba el tiempo (40 px, acento). Arriba a la derecha, «achicar» → mapa. En medio, el ritmo y la distancia (100 px; se encogen en pantallas angostas) y, con Apple Watch, «♥ 142 lpm». Abajo, la hoja con «Pausar».
- **Corriendo, el mapa.** Abajo una columna con 12 px entre cada cosa: los botones del mapa, la tarjeta (ícono, tiempo, «agrandar»; ritmo y distancia; pulso) y la hoja. Los botones se re-acomodan solos con un `ResizeObserver` sobre `[data-mapa-panel]` (`clavePanel`). La vista se recuerda durante esa carrera (`vistaGuardada`, por la hora de inicio).
- **En pausa** (desde las dos vistas): siempre sobre el mapa, teñido de azul desde arriba (degradado en la página, `TINTE`). «EN PAUSA» en Bricolage Grotesque (la letra de los stickers), 46 px. La tarjeta en gris y «Ritmo promedio (/km)». «Reanudar» (azul) y «Finalizar» (`BotonDeMantener` con `ms={1000}` y `vaciaMs`: fondo `#8A1F33`, borde y relleno `#FF4D6A`). Reanudar regresa a la vista en la que estaba.
- **Finalizar guarda directo.** Ya no hay resumen antes de guardar: al llenarse «Finalizar» se guarda y sigue la celebración y la página con sus stickers. Con menos de `MINIMO_DE_SEGUNDOS` (30 s): aviso «Carrera demasiado corta» («Caminata…», «Rodada…»), con «Descartar» (no guarda) y «Seguir corriendo» (reanuda).
- **Nadar** (6 nov 2026) lleva mapa en el iPhone, como Strava, y no pregunta nada; va en la familia «sobre ruedas o en el agua». Sin pausa automática (`sinPausaAutomatica`): se nada a ~1 m/s, justo en la barra de pausar (< 1.0) y nunca a la de reanudar (> 2.0), así que se pausaría sola y no volvería; por eso en Ajustes no sale el interruptor. La pausa a mano sí. «Empezar sin GPS» lleva al cronómetro, que pregunta los metros. Mientras nada se ve en km y /km; la página y los stickers, en m y /100 m.
- **Sin mapa** (`PantallaDelCronometro`): la misma pantalla de números sin mapa: el nombre arriba, el tiempo enorme en el acento, el pulso, «Pausar»; en pausa «EN PAUSA», «Reanudar» y «Finalizar». Ahora también manda el entreno al Apple Watch (para que mida el pulso) y a la pantalla bloqueada. Una salida de cardio sin GPS sigue preguntando la distancia.

### 11.2 Un solo mapa de principio a fin

El mapa está siempre en el mismo lugar del árbol de `PantallaDeCarrera`: el de «antes de salir» es el mismo que corre y pausa. En la vista de números queda vivo detrás del negro (`oculto`: sin botones), así cambiar de vista o pausar es instantáneo y la cámara sigue al corredor. Al arrancar, mientras no hay puntos, el mapa recibe la última ubicación (`ultimoAqui`) para no regresar a donde abrió.

### 11.2b La hoja «¿Qué vas a hacer?» sobre el mapa (6 nov 2026)

Spec: `docs/superpowers/specs/2026-11-06-registrar-hoja-sobre-el-mapa.md`. Andrés vio en su iPhone (build 92) dos destellos al abrir la hoja (negro y blanco con Home) y, al cerrar, el mapa creado otra vez (girado, sin edificios). La causa: la hoja y la pantalla del mapa compartían el estado `hoja` de `EntrenoLibre.jsx` (`'elegir'` o `'cronometro'`), así que abrir la hoja desmontaba `PantallaDeCarrera` y destruía el mapa de Apple.

- **Encima, sin quitar el mapa.** Desde el botón de la actividad, la lista ya no cambia `hoja`: sigue en `'cronometro'` y `eligiendo` la pone encima. `PantallaDeCarrera` sigue montada y el mapa vivo (sigue siguiendo al corredor y el GPS sigue prendido). «¿Cómo te mueves?» también va encima de la pantalla (su «volver» abre la lista encima). Elegir otra actividad con mapa deja el mismo mapa; una sin mapa lo quita como antes (pasa a la hora en grande). Desde Entrenar («Todas las actividades») y desde el resumen («Cambiar la actividad»), detrás se ve esa pantalla.
- **Capas y toques.** La hoja es un portal en `<body>` con `zIndex` 3300 (la pantalla, 3200). El velo es hermano de la hoja (no su padre): con fondo al 32 %, el plugin del mapa lo cuenta como zona de la página, así que todo toque en la pantalla va a la página y el velo lo recibe; «INICIAR», «AJUSTES», los botones del mapa y la barra quedan tapados (medido con `elementFromPoint`). Mientras la hoja baja ya no recibe toques (`pointer-events: none`): lo de abajo responde enseguida.
- **Se cierra deslizando** (`lib/useHojaDeslizable.js`). Desde la asita, la cabecera y el buscador, siempre; desde la lista, solo si está hasta arriba y el dedo va hacia abajo (se decide con el primer movimiento: si no se cancela ese, iOS ya empezó a desplazar la lista). Se cierra si bajó más de 1/4 de su alto o si el dedo iba a más de 0.5 px/ms; si no, regresa. El velo se aclara hasta 10 % (no menos: con menos de 5 % el plugin lo ignora y el toque se iría al mapa). Solo lo vertical cuenta. Al soltar, el clic del renglón donde empezó el dedo se ignora. Creando o editando una actividad no se mueve (igual que tocar fuera). La lista lleva `overscroll-behavior: contain`.
- **Se mueve con Web Animations, no con `style.transform`.** El plugin del mapa revisa toda la página (`getComputedStyle` de cada elemento) cada vez que cambia un `style`; con `style.transform` eso pasaría en cada cuadro del dedo. Una animación detenida cuyo `currentTime` sigue al dedo no cambia atributos: 0 revisiones durante el arrastre (medido).
- **Baja con animación** (200 ms, desde donde esté) con la X, tocando fuera, deslizando y al elegir. `alElegir` no se retrasa: el estado cambia al instante y la hoja se queda montada ese rato (`useSigueMontado`). Si se vuelve a abrir mientras baja, sube desde ahí. Con `prefers-reduced-motion` se va de una vez. El buscador pierde el foco al cerrar (el teclado se va con la hoja).
- **Con la hoja abierta, el plugin no barre la página** (spec `docs/superpowers/specs/2026-11-06-scroll-simbolos-repertorio-favoritos.md`, commit 1; Andrés, build 94: la lista se trababa y saltaba encima del mapa). Mientras hay mapa `toBack`, el plugin (`touch-routing.js`) deja un oyente de `scroll` en `window` en captura (también oye el de la lista) y un MutationObserver; cada aviso corre, al siguiente cuadro, un `getComputedStyle` de cada elemento de la página y un `postMessage` al iPhone: 132 en 2 s de scroll (medido). Y el gesto oye `touchmove` sin ser pasivo: el iPhone espera al código en cada cuadro. Arreglo, en `useHojaDeslizable` (sirve a las dos hojas): al abrirse una hoja, solo en iOS y con la clase `native-map-to-back`, se publica una vez (el iPhone se queda con el rectángulo del velo) y se quita el barrido (`uninstallIosTouchRoutingCachePublisher`, import profundo del plugin, fijado a 8.1.2: si el plugin se actualiza, revisar). Al cerrarse o desmontarse la última hoja se vuelve a instalar, solo si la clase sigue puesta y nunca se fue mientras la hoja estaba abierta (un vigía mira solo la clase de `<html>`): si el mapa se destruyó (actividad sin mapa), instalar dejaría el contador del plugin en 1 sin mapa y barrería la app para siempre. Se cuenta por hojas abiertas: la lista y «¿Cómo te mueves?» pueden estar montadas a la vez. Medido con el puente falso y un `nativeMapTouchRouting` que cuenta: 1 `postMessage` al abrir, 0 en 2 s de scroll (88 eventos de scroll), 1 al cerrar (+1 cuando la hoja se desmonta, 240 ms después: el plugin ve que se quitó del DOM). Eligiendo una sin mapa con la hoja abierta: al final 0 oyentes de `scroll` (contador del plugin en 0). Sin mapa (Entrenar → «Todas las actividades»): ni install ni uninstall.
- **Probado** en WebKit con perfil de iPhone y el puente falso del mapa (con un «mapa» pintado detrás de la página mientras existe): abrir y cerrar 3 veces = 0 mapas creados y 0 destruidos (antes, 3 y 3); ningún cuadro negro ni blanco (antes, cuadros con Home en blanco). El gesto, con `TouchEvent` armados con `document.createTouch` (Playwright no trae arrastre de dedo). **Falta en el iPhone:** el gesto con un dedo de verdad (el rebote de la lista, la inercia), el teclado abierto con el mapa vivo detrás, que la lista ya no se trabe (lo medido es que el barrido no corre; la fluidez real solo se ve en el teléfono) y que los toques al mapa vuelvan al cerrar la hoja.

### 11.3 La línea «con brillo»

Tres capas, de abajo hacia arriba (`LINEA_CON_BRILLO` y `capasDeRuta` en `lib/mapaNativo.js`):

| Capa | Mapa de Apple (parche) | Mapa web (MapLibre) |
|---|---|---|
| Halo: azul, 18 px, 45 % | polilínea ancha y translúcida, **sin difuminar** (MapKit no difumina líneas) | `line-blur: 5` |
| Borde `#0B0C12`, 12 px, 90 % | polilínea | capa `line` |
| Línea 7.5 px, `#7FA0FF` → `#2F55F0` | `MKGradientPolylineRenderer` | `line-gradient` con `lineMetrics: true` |
| Punto blanco de la salida | `SalidaDeRuta` (overlay propio, mide lo mismo a cualquier acercamiento) | capa `circle` |

Las tres capas y la salida van en UNA llamada a `addPolylines` y se quitan juntas después (primero las nuevas, luego las viejas): no parpadea. El ritmo de envío no cambió (`adelgazaRuta`, una vez por segundo). Puntas y esquinas redondas. `LineaDeRuta` agranda la caja de cada capa para que lo ancho no se corte en la orilla. La foto del resumen (`Snapshot.swift`) dibuja las capas en el orden del mapa, con el degradado por tramos y la salida. El corredor (`VistaDelCorredor`) pasó al azul de acción.

### 11.4 Pantalla bloqueada

`EntrenoWidget.swift`: si el estado trae `distancia`, se dibuja la tarjeta de la carrera (ícono `simbolo`, el tiempo en `#FF4D6A`, botón redondo; ritmo y distancia con sus etiquetas grises; pulso). En pausa el tiempo va fijo y gris (`transcurridoS`) y la etiqueta es `etiquetaRitmo` («Ritmo promedio (/km)»). El botón redondo es un `LiveActivityIntent` (`AccionDeLaTarjeta`, en `EntrenoLiveActivity.swift`, iOS 17+): iOS lo corre dentro de la app, avisa por `NotificationCenter`, `EntrenoLivePlugin` lo pasa a la página como `accion` y `escuchaPantallaBloqueada` pausa o reanuda. En iOS 16 el botón solo se ve. Los workouts del plan conservan su tarjeta de siempre.

### 11.5 Cómo se probó y qué falta

- `scripts/prueba-mapa-nativo.mjs`: las tres capas en orden, con la misma ruta, y la salida solo en la de arriba.
- WebKit con perfil de iPhone (SE 375×667 y 430×932), página temporal `qa-carrera.html` / `qa-carrera-nativo.html` (excluidas de git; cronómetro, reloj y guardado falsos; servidor en el 5173 con `--mode production` para que el archivo del mapa deje entrar): nada se encima, ningún número se corta, cada botón recibe su toque (`elementFromPoint`), pausa y regreso desde las dos vistas, «Finalizar» manteniendo guarda y soltarlo antes no, el aviso de 12 s, gimnasio con y sin pulso, y con el puente falso: tres capas en una llamada y 12 px entre los botones del mapa y la tarjeta.
- El Swift se revisó con `swiftc -typecheck` contra el SDK de macOS con imitaciones (ActivityKit, Capacitor; `AppIntent` en lugar de `LiveActivityIntent`, que no existe en macOS). El parche se probó aplicándolo sobre el paquete recién bajado.
- **Solo en el iPhone:** la línea de verdad sobre MapKit (halo, borde, degradado, sin parpadeo), la cámara y la brújula con el mapa vivo detrás de los números, el botón de la pantalla bloqueada, el pulso del Apple Watch, y la barra de la app en «antes de salir».

## La tira de días de «Entrenar» se desliza (12 dic 2026)

Igual que la de Home y con la misma pieza (`components/CarruselDeSemanas.jsx`); la de «Entrenar» es `features/training/TiraDeEntrenar.jsx` y sus semanas salen de `lib/tiraDeEntrenar.js`.

- **Semanas:** esta y las que le quedan al plan; con equipo, hasta donde llega el programa más largo. Una rutina que se repite no se desliza. Una semana de antes, elegida en «Ver todo el programa», agrega sus páginas a la izquierda mientras se esté ahí.
- **Cada página usa sus fechas.** La página se cuenta desde donde va el atleta: deslizar, «Ver todo el programa» y el botón «Hoy» solo cambian la semana que se mira (`view`) y la tira va a ella.
- **Al llegar a otra semana** se abre su primer día con sesión. `WeekDetail` y `PlanUnificado` ya no se vuelven a montar al cambiar de semana (la tira tiene que seguir bajo el dedo): el día abierto vale para una `llave` (semana + salto).
- **Con equipo**, cada programa sale en SU semana de esas fechas (`semanaUnificada` con `conAparte`), y lo que se anota de una rutina va a la semana que se mira.
- La nota de la semana va debajo de la tira. Una semana que un plan comprado aún no abre dice «Aún no disponible».

Prueba: `scripts/prueba-tira-de-entrenar.mjs`.

## Las semanas del programa del fisio empiezan a contarse solas (12 dic 2026)

Un programa aparte (el del fisio, uno comprado) se hace desde «Entrenar», junto a lo del coach. Pero su marcador (`wr:cursor@<clave>`) solo se guardaba al abrirlo en «Programas aparte»: sin marcador, la app contaba «desde hoy» cada día y salía siempre la semana 1, ya con palomita si se había hecho.

- **Ahora** se guarda en cuanto el atleta abre la app y ve el programa (`useArranqueDeProgramas` → `programasPorArrancar` en `lib/programas.js`). Igual si el fisio cambia su programa por otro.
- **Quien ya estaba atorado** sigue donde se quedó: la última semana con una sesión hecha o, si la hizo en una semana ya pasada, la que le sigue. Nunca se salta semanas que no ha visto (es un tratamiento que sube poco a poco); el fisio puede moverlo a otra.
- **No arranca:** una rutina que se repite, lo pegado al programa del coach, uno sin sesiones, uno ya de alta. Un plan comprado cuenta desde su compra.
- **Para no pisar un marcador bueno** espera al estado de la base (`confirmado`) y a los programas del servidor (`planDeLaBase`, no la copia del teléfono), y solo escribe si la clave sigue como se vio. Va con motivo `nuevo`, que la base no deja poner encima de uno con fase.

Pruebas: `scripts/prueba-arranque-de-programas.mjs` y el caso 9 de `scripts/prueba-marcador-al-abrir.mjs`.

## El botón flotante «Hoy» (12 dic 2026)

Canvas «Entrenos y métricas · propuesta», pizarra «Estás viendo…», opción C. `features/training/BotonHoy.jsx`, el mismo en Home y en Entrenar (solo y con equipo). Reemplaza la tarjeta «Estás viendo… · Volver a mi día» y el enlace «← Volver a hoy».

- **Sale** solo cuando el día que se ve no es hoy. Si hoy no hay sesión, Entrenar sigue abriendo en el primer día de la semana que sí tiene, así que ahí sale desde el principio.
- **Al tocarlo** regresa a esta semana, en el día de hoy aunque no tenga sesión (`view.aHoy`: «Sin sesión este día»), y la página sube a la tira. La subida espera a que se dibuje hoy: si la página se acorta a medio subir, Safari la cancela.
- **Dónde:** 11 px arriba del punto ●, con la zona segura; en la computadora, a 24 px del borde, centrado en el contenido. Deja abajo su espacio: al final de la página no tapa nada. Con el teclado abierto se quita, como la barra.
- **Escondido** usa `visibility`: sin toques ni foco. Animación en `.tl-hoy` (`index.css`); con «reducir movimiento», solo se funde.
- **Durante una demo**, en el teléfono, no sale: ahí flota «Salir de la demo».
- **La fecha** de arriba del título en Entrenar es lo único que dice qué día se ve (`textoDelDia`). «Semana 4» se cuenta desde el principio del plan, como «vas en la 3» de la hoja del programa. Con equipo, el título ya no repite «Hoy ·».

## El programa base: un atleta sin coach con varios planes (13 dic 2026)

Home y Entrenar abren un programa con lo de los demás adentro. Era siempre el del coach; sin coach, la app abría el primero de la lista sola y los otros comprados no salían en Entrenar ni en «Tu programa».

- **`programaBase`** (`lib/programas.js`): el del coach; sin coach, el primero que sí tiene sesiones (uno vencido no estorba). `TrainingApp` pregunta `enBase`, ya no `esPrincipal`.
- **«Programas aparte»** (`programasAparte`; desde el 14 dic son la lista «Tus programas»): todos los demás, menos el abierto y lo pegado. Orden fijo: coach, equipo, comprados por fecha de compra. Viendo uno aparte, el del coach también sale en la lista.
- **Uno comprado sin nada que abrir** sale y dice «Vencido» o «En preparación», sin flecha.

Prueba: `scripts/prueba-programas-sin-coach.mjs`.

## «Cambiar de día»: un entreno pasa a otro día (14 dic 2026)

Diseño: https://claude.ai/artifact/JAKCM1LML16THWtVD1i5vp. El atleta mueve UN entreno. No mueve el plan ni lo de otros programas.

- **Qué se guarda:** `wr:dias` (o `wr:dias@<clave>`), `{ [llave de la sesión]: { de, a } }`. Lo pegado usa su llave estable. Lo anotado sigue en `wr:sessions` bajo la llave de siempre.
- **Cuándo vale:** solo si `de` sigue siendo el día que le toca según el puntero. Si el plan se mueve, se pausa o se edita (atleta, coach o IA), el cambio deja de contar solo. La app del atleta además lo borra (`diasPorQuitar`), para que no reviva.
- **Límites** (`movimientoDe`): sin empezar y sin hacer; nunca a un día que ya pasó; hasta el final del plan o la última semana abierta de uno comprado; una rutina que se repite, solo dentro de su semana.
- **Quién lo lee:** todo sale de `lib/cambiosDeDia.js`. En la app, por `sesionesDeHoy` y `semanaUnificada` (Home, Entrenar, Tu calendario, el plan que se manda al reloj). En la ficha del coach, por `semanaDelAtleta` y `calendarioDelPlan` (parámetro `cambios`). En el conector, por `ubicarDia`.
- **Home y Entrenar con un solo programa** ya no llevan su propia cuenta: usan las mismas funciones que con equipo.
- **La hoja** es una (`CambiarDeDia.jsx`); el enlace sale en Home, en Entrenar y al tocar un entreno en Tu calendario.
- Pruebas: `prueba-cambiar-de-dia.mjs` y `prueba-mcp-dias.ts`.

## «Tus programas» y «Tu calendario» (14 dic 2026)

Reemplazan a la hoja «Tu programa» con sus «Programas aparte». Viven en `features/training/programa/`; lo puro, en `lib/tuPrograma.js` (`prueba-tu-programa.mjs`).

- **Lista** (`TuPrograma`): con 2 o más programas. Arriba, la semana de todos sumada. Con uno solo entra directo.
- **Dentro de uno:** navegar es solo mirar. Mover, pausar, guardar y cancelar viven en «Ajustar» (`AjustarPlan`), que actúa solo sobre ese programa y su propio puntero.
- **Tu calendario:** cada programa sale solo en las semanas que de verdad tiene (`semanaUnificada` con `calendario: true`). Las que la ventana de uno comprado no abre salen con candado y su fecha (`abreEl`).
- El plan no guarda fechas. El pasado se cuenta hacia atrás desde donde va hoy: si movió el plan, las semanas de antes salen recorridas. Lo hecho no cambia.

## Rediseño de «Entrenar»: ver, anotar y finalizar (16 dic 2026)

Prototipo aprobado: https://claude.ai/artifact/7V3ct5TvP2NbLXWS1ysKGp (lo elegido: https://claude.ai/artifact/J93zDCYFTVFnXQRbrjaAZi). Seis cambios:

1. **La tarjeta azul de Home abre sin empezar** (`HoyTeToca.jsx`): la parte de arriba (nombre + «6 ejercicios · Ver el entreno ›») abre el día en Entrenar y no pone `inicio`. «Empezar» sigue abriendo la guía. Con varias sesiones, cada nombre abre su día; con equipo, el nombre abre el día y el círculo ▶ la guía.
2. **La ficha anota cada serie con ✓** (`FichaEjercicio.jsx`, la lógica en `lib/fichaDeSeries.js`): una fila por serie (o por vuelta en una bi-serie o un circuito) con lo planeado ya lleno. El círculo de la izquierda escribe lo mismo que «Listo» en la guía: `hechos[<idx>.<vuelta>.0]` (con `reps`/`kg` solo si cambió) y `exercises[idx]` (`exDataTrasListo`). Tocarlo otra vez quita la marca. Tocar la fila (17 dic 2026, «como en el iPhone») abre la serie en grande desde abajo (`HojaDeLaSerie`): lo planeado, los + / − de reps y peso (2.5 kg o 5 lb) y «✓ Hecha así». Abajo, «Sigue: …» lleva al siguiente paso pendiente en el orden de la guía. En la lista del día cada ejercicio con avance lleva «1 de 3 vueltas» (azul) o «3 de 3 series» (verde). Los Sets con reloj y los pasos con GPS se quedan como antes.
3. **La cápsula del entreno en curso** (`CapsulaDelEntreno.jsx`, qué sesión en `lib/entrenoEnCurso.js`): con una sesión con `inicio`, sin `fin` y sin `completed` (con dos, la del `inicio` más reciente), flota 12 px arriba de la barra de pestañas (mide la barra). Negra con punto verde («EN CURSO») o ámbar («EN PAUSA»). «Pausar»/«Reanudar» y la bandera. Tocar el tiempo abre la guía. No se dibuja con una pantalla completa encima (la guía, una ficha, una hoja: `lib/pantallasEncima.js`).
4. **«Tu entreno» con la barra flotante** (`HojaDeLista` en `PantallasDelEntreno.jsx`): ⌄ «Salir de la guía», ⏸/▶ y el riel «Desliza para finalizar» (`DeslizaParaFinalizar`: la perilla sigue al dedo; pasando el 85 % finaliza; para VoiceOver es un botón «Finalizar el entreno»). Ya no hay «Seguir», «Terminar ahora» ni «Salir» al fondo.
5. **Finalizar: solo botones** — la bandera de la cápsula abre un cuadro con «Finalizar y guardar» (`terminaSesion` + la página del entreno), «Descartar entreno» (`sesionEnBlanco` sin archivar, sin pregunta) y «Cancelar».
6. **El coach ve lo anotado aunque no finalice** (`avanceSinTerminar` en `lib/entreno.js`): una sesión con avance y sin `completed` es «En curso · 7 de 18 series» hoy y «Sin terminar · 7 de 18 series» si ya pasó; nunca «Saltada», y no cuenta como hecha (`semanaDelAtleta` en `training-utils.js`, `calendarioDelPlan` en `semanasDelPlan.js`, la ficha del atleta y «Entrenos y métricas»).

Pruebas: `scripts/prueba-entreno.mjs` (la pausa), `scripts/prueba-ficha-de-series.mjs` (la ficha, la cápsula, el coach). En la app con la base falsa: `node qa-ficha/rediseno.mjs` (local, no se sube).

---

## «Teléfono y reloj» nunca se traba (24 dic 2026)

La regla: con «Teléfono y reloj», el atleta usa cualquiera de los dos cuando quiera. Ninguno espera al otro, y la app no le pide cambiar la opción.

**El teléfono no depende del reloj**

- Ninguna llamada al reloj detiene un botón: todas tienen tope de 3 s (`alReloj` en `lib/relojApple.js`) y nadie las espera para pintar.
- «Llegué» sale desde el inicio del tramo si el reloj no ha mandado metros (`nadieMide` en `PasoConGps.jsx`). Si el reloj medía y se calla a medio tramo, sale a los 15 s.
- Un entreno que empezó en el teléfono y siguió en el reloj (`acompana: true`) no bloquea nada. Uno que empezó solo en el reloj muestra «Seguirlo aquí»; si el reloj no contesta, se suelta (`sueltaElEntrenoDelReloj`) y se puede entrenar en el teléfono.

**El reloj no depende del teléfono**

- `ModeloDelEntreno.swift`: sin teléfono, el reloj hace él solo listo, siguiente, pausa, seguir y terminar, también en pausa. Cada toque se guarda y el teléfono lo aplica al volver.
- La sesión completa se manda al empezar. Si al reloj le falta, la pide (`faltaSesion`) y el teléfono se la manda.

**Coordinados**

- Cada toque del reloj lleva `id`, `clave` del paso y hora. El teléfono lo confirma, y uno repetido o de un paso que ya pasó no cuenta (`lib/relojGuiado.js`).
- Al despertar, el teléfono aplica lo guardado por su hora antes que cualquier otra cosa. El candado de 0.9 s contra el doble toque cuenta desde la hora del toque en el reloj.
- `escuchaReloj` deja de oír en el instante en que se cierra la pantalla. Antes un toque podía contar también en la pantalla ya cerrada.
- La hoja de pausa se ve solo mientras hay pausa: seguir desde el reloj la quita.
- **▶ en la pantalla bloqueada.** En fuerza, la tarjeta en pausa lleva un botón ▶ (decisión de Andrés: entrenando NO hay botón de pausa). La página duerme, así que manda de antemano `alSeguir` (la tarjeta con las horas de cuando se pausó, `tiemposAlPausar`) y `pausadaEnMs`. `TarjetaNativa.sigue` corre todas las horas lo que duró la pausa, le avisa al reloj y anota `seguir`; la página lo aplica al volver. Si la pausa se hizo en el reloj, la tarjeta también queda en pausa (`pausaConElReloj`). Un tramo o un Set con reloj no llevan ▶: su pausa vive en su pantalla.

**Avisos** (`lib/avisosDelReloj.js`; el nombre sale de `lib/nombreDelDispositivo.js`): no responde al empezar (10 s con la app a la vista, o al instante si iOS dice que no pudo abrirlo), se conecta, se pierde a la mitad (30 s). Solo con «Teléfono y reloj». `scripts/prueba-avisos-del-reloj.mjs` falla si un aviso lleva una marca escrita.

**Fallas de la app**: `lib/fallasDeLaApp.js` guarda en `fallas_de_la_app` los errores y esos avisos, con tope por sesión. `lib/fallaLimpia.js` quita lo que esté entre comillas, correos y números antes de mandar. Solo el dueño lee la tabla (conector: `ver_fallas_de_la_app`).

Pruebas: `prueba-telefono-y-reloj`, `prueba-tarjeta-seguir`, `prueba-reloj-sigue-solo`, `prueba-avisos-del-reloj`, `prueba-fallas-de-la-app` (`.mjs` y `.sql`).

---

## La tarjeta de la pantalla bloqueada: cómo se ve, se mueve y vibra (25 dic 2026)

Diseño aprobado: https://claude.ai/artifact/KrEoTB2rQiAYm1JbdSCRk7 (doce momentos). Movimiento aprobado: https://claude.ai/artifact/SonaUd7pS9yHG6df9aSrVb («Nueva»). No cambian la tarjeta de la carrera ni la isla.

**Datos** (`lib/tarjetaEnVivo.js`). Campos aparte: `circulos`, `sigue`, `alVencer`, `despues`, `ejercicios`, `resumen`, `queEra`, `quietoS`, `quietoDeS`. Los de antes (`queHacer`, `pie`, `siguiente`, `vencido`, `barritas`) los usan el reloj y la isla: no se tocan. En pausa va la misma tarjeta con `estado: 'pausa'` (`tarjetaEnPausa`); el gemelo nativo es `TarjetaNativa.quieta`.

**Dibujo** (`EntrenoWidget.swift`). Una sola vista para todos los momentos: iOS solo mueve lo que reconoce como la misma pieza, así que nada de if/else ni `ViewThatFits` que cambien la tarjeta entera. `Momento` decide qué dice; `Acomodo` mide los textos y da a cada pieza su lugar y su escala (todo baja junto; tope 160; botón de 44 o más). `node scripts/dibuja-tarjeta.mjs` dibuja 26 casos en una Mac con el Swift de verdad.

**El toque.** `Toggle(isOn:intent:)` cambia al instante; lo que se ve al tocar vive en `AlTocar` (botón verde, destello, círculo lleno). El anillo se llena con el tiempo, no el centro: `ProgressView(timerInterval:)` no acepta otro dibujo. En iOS 16 no hay nada de esto.

**`TarjetaNativa.atiende`:** anota, cambia la tarjeta y al final mueve los avisos. Antes de un descanso o del final espera a los 0.3 s del toque; antes de otra serie, no. Un toque dentro de 0.7 s del cambio anterior no cuenta (el botón nuevo sale en el mismo lugar). Si la página manda lo mismo (`dicenLoMismo`, horas con menos de 1 s de diferencia), solo se guarda la cola.

**Biseries, triseries y circuitos** (arreglos del 25 dic, movimiento en https://claude.ai/artifact/NpECbHwNzyRB5dLUaaBLVm). `grupo` y `nombresDelGrupo` dicen a qué set pertenece; `luego` es el renglón de abajo, que ahí sale siempre («Luego: descanso», «Luego: fin del entreno»). La tarjeta mide 160 en todo el grupo. Los círculos cuentan vueltas; con cada ✓ el de la vuelta se llena con un latido y, si faltan ejercicios, regresa a su anillo.

**Lo que cambia de texto** va en `Pasa` (`.id` + `.transition` + `.animation(_:value:)` en la vista): lo viejo se va de golpe y lo nuevo entra desde la derecha. Se probó `.push(from:)`, que también saca lo viejo por la izquierda, y a veces el iPhone no animaba lo que entra: los dos nombres quedaban encimados. Se graba en el iPhone simulado con la pantalla bloqueada; en la Mac no se ve. Lo que enseñó (25 dic):

- **Nada que mueva la tarjeta puede depender de `isLuminanceReduced`.** El iPhone guarda la tarjeta clara y la atenuada, y usaba las transiciones de la atenuada: los nombres se desvanecían encimados. Atenuado, el sistema ya no anima nada.
- **Ninguna transición lleva su propia `.animation`.** Lo que entraba así al volver de un descanso dejaba sin movimiento los cambios siguientes. La animación va en la vista, con `value:`.
- **El alto cambia de golpe** (`.animation(nil, value: momento)` después del `.frame` de la raíz). Si no, iOS lo anima centrado: el contenido brinca y abajo asoma una franja. El contenido va en `geometryGroup` (iOS 17) para quedarse pegado arriba, y si cambia el alto el color cambia de golpe.
- **`activityBackgroundTint` se ve un poco más claro en iOS 26** (el sistema le pone un velo blanco cerca del 7 %). `comoFondoDelSistema` lo compensa.

**Vibración.** En el iPhone no hay: se probó `UIImpactFeedbackGenerator` y con el teléfono bloqueado no se siente. En el reloj, un `.click` al marcar, solo con «Teléfono y reloj» (`conReloj`).

Pruebas: `prueba-tarjeta-en-vivo` (datos) y `prueba-tarjeta-seguir` (el Swift de los botones, de la primera serie al final).
