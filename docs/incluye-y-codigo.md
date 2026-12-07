# Lo que incluye cada atleta y el código = usuario (7 dic 2026)

## La base (aplicada: migración `incluye_y_codigo`, archivo `docs/sql/2026-12-07-incluye-y-codigo.sql`)

- `vinculo_incluye` (atleta, profesional, chat, técnica, origen `invitacion` | `codigo` | null, creado_en). Llave: (atleta, profesional). Sin fila, todo activo.
- `vinculo_escribible` / `vinculo_tecnica`: para el coach principal y el equipo con origen `equipo`, si hay fila manda; si no, true. Compras sin cambio.
- `profiles.codigo_chat` / `codigo_tecnica` (por defecto true): lo que incluye unirse con el código. Técnica necesita chat (checks).
- Unirse con código guarda la fila con los ajustes del coach EN ESE MOMENTO (`anota_union_por_codigo`): `agregar_a_mi_equipo`, `completar_mi_perfil` (Google) y `signup`.
- `cambia_lo_que_incluye`: solo el coach principal; el atleta no puede (sin permisos de escritura en la tabla).
- Código = usuario para los 6 coaches; los nuevos nacen así (`pon_codigo_coach`). `cuida_codigo_y_usuario`: formato, único sin mayúsculas contra códigos y usuarios de otros, y el código sigue al usuario si era igual. `proteger_columnas_de_perfil`: el código no se cambia directo; solo con `cambia_mi_codigo`. `codigo_libre`, `nombre_libre`. Se borró `codigo_coach_libre`.
- Servidor desplegado: `invitar-atleta` v15 (recibe chat y técnica), `signup` v31 (guarda la fila; usuario ≠ código ajeno), `activar-invitacion` v21 (usuario ≠ código ajeno; al reclamar con Apple/Google la fila pasa a la cuenta nueva).

## Pantallas

- «+» / «Agregar atleta» → hoja con «Invitar a una persona» y «Compartir mi código». El código salió del encabezado de la lista.
- «Invitar a una persona» (`AgregarAtleta`): Incluye, Plan asignado (`SelectorDeMisPlanes` solo programas y rutinas, con «Sin plan por ahora» y palomita), aviso sin cobros. El plan se asigna después de crear al atleta; si falla, se avisa y el atleta queda.
- «Tu código» (`TuCodigo`): tarjeta azul, Editar (hoja con pistas y «Usar mi nombre de usuario»), Copiar, Mostrar QR, qué incluye y Guardar.
- «Mis atletas»: línea de origen y pastillas Chat/Técnica (en compras, las del plan de la vitrina).
- Perfil del atleta → «Administrar cuenta»: Incluye, solo el coach principal y nunca en compras.

## Pruebas

- `scripts/prueba-incluye-y-codigo.sql`: 22 casos, corridos en una transacción que se deshizo (todos pasan).
- `scripts/prueba-incluye.mjs` (en `npm run pruebas`).
- En el arnés: «Tu código», la hoja Editar e «Invitar a una persona» con su selector. Sin probar en pantalla: la lista «Mis atletas» y el perfil (piden datos de un coach real).
