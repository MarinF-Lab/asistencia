# Modelo de datos (Firestore)

Tipos TypeScript: [`src/lib/modelo/tipos.ts`](../src/lib/modelo/tipos.ts).
Reglas: [`firestore.rules`](../firestore.rules). Índices: [`firestore.indexes.json`](../firestore.indexes.json).

## Convenciones

| Dato | Formato | Ejemplo |
|---|---|---|
| RUT | sin puntos, con guion, DV en mayúscula | `17717808-K` |
| Fecha de calendario | string `AAAA-MM-DD` (hora de Chile) | `2026-11-02` |
| Hora | string `HH:mm:ss` | `06:14:04` |
| Momento (creado/cargado) | `Timestamp` de Firestore (`serverTimestamp()`) | — |

Las fechas se guardan como texto para poder consultar por rango (`where("fecha", ">=", "2026-11-01")`)
sin problemas de zona horaria. En pantalla se muestran como `dd/mm/aaaa`.

## Colecciones

### `trabajadores/{rut}`
Se crean o actualizan automáticamente al importar. Supervisor, área y turno se toman
de la marcación **más reciente** (`ultimaMarcacion`), así reimportar un archivo antiguo no
pisa datos nuevos.

`rut, codigo, nombre, especialidad, area, supervisor, turno, contrato, rutEmpleador, activo,
fechaIngreso` (por defecto la primera marcación), `fechaBaja` (desde cuándo está inactivo),
`ultimaMarcacion, actualizadoEn`.

`horario` (opcional): horario semanal que define el administrador en Trabajadores → Horarios o en la ficha.
Son 7 posiciones (0 = domingo) con `{ entrada, salida }` o `null` si es libre. Importar
marcaciones no lo cambia. Solo se usa para sugerir horas extras en días **sin nada anotado**:
las horas de la plantilla o registradas a mano siempre mandan y reemplazan a una sugerencia
aprobada del mismo día (ID `sug_{rut}_{AAAA-MM-DD}` en `horasExtras`).

Al importar una plantilla, los registros importados antes que no vienen en el archivo **se
conservan**, salvo que quien importa elija eliminarlos. Si conservarlos podría pagar dos veces
lo mismo, hay que decidir antes de confirmar. Los datos de lo eliminado quedan en `auditoria`
(`horasExtras.eliminar`), para poder volver a anotarlo.

### `tarifas/{rut}`
`rut, nombre, ficha, valor50, valor100, ordinaria, actualizadoEn`. Solo las leen administrador y
consulta. El pago es **horas al 50% × `valor50` + horas al 100% × `valor100`**, con los valores de
las columnas F y G de la hoja VALOR HORA. `ordinaria` es solo de referencia (la exigen las
reglas). Las tarifas antiguas que solo tienen `ordinaria` se leen como × 1,5 y × 2.

Al importar una plantilla de horas extras también se lee VALOR HORA: se actualizan las **fichas** y
se agregan las tarifas que faltan, pero **no se cambian los valores guardados** (cambiarían los
montos de meses anteriores). Los valores se cambian solo en Trabajadores.

### `marcaciones/{rut}_{AAAA-MM-DD}[_n]`
Una fila del archivo del control de acceso. **Clave única = RUT + fecha de entrada**, que
es también el ID del documento: reimportar el mismo período no duplica nada. Si se elige
"conservar ambos" (doble turno real), la segunda queda con sufijo `_2`, la tercera `_3`.
Si la fila no trae entrada, se usa la fecha de salida.

`rut, nombre, codigo, especialidad, area, supervisor, contrato` (desnormalizados al momento
de la marca), `fecha, horaEntrada|null, fechaSalida|null, horaSalida|null, turno|null,
rutEmpleador, dentroRecintoEntrada, dentroRecintoSalida, archivoOrigen, importacionId,
cargadoPor, cargadoEn`.

### `justificaciones/{autoId}`
Un documento por trabajador (justificar a 5 trabajadores crea 5 documentos en un lote).
`hasta` siempre existe (igual a `desde` si es un día), lo que permite buscar las vigentes
en un período con `where("hasta", ">=", inicio)` y filtrar `desde <= fin`.

`rut, nombre, supervisor, desde, hasta, tipo, observacion, adjuntoUrl|null, adjuntoRuta|null,
creadoPor, creadoPorNombre, creadoEn, actualizadoPor, actualizadoEn`.

### `tiposJustificacion/{slug}` y `feriados/{AAAA-MM-DD}`
Catálogos editables desde Configuración. Se precargan con `npm run semilla`
(feriados legales de Chile 2026–2027 y los 8 tipos de justificación).

### `usuarios/{uid}`
Perfil del usuario: `uid, nombre, email, rol, supervisor|null, activo, creadoEn`.
Solo lo escribe el servidor (rutas de Next.js con Admin SDK).

### `auditoria/{autoId}`
`accion, uid, usuarioNombre, fecha, detalle, datos?`. Solo se agrega; nadie puede editar ni
borrar registros. Solo el administrador puede leerla.

## Roles y permisos

Los roles van en **custom claims** de Firebase Auth (`rol` y, para supervisores, `supervisor`),
asignados desde el servidor. Las reglas de Firestore los verifican en cada lectura/escritura,
así que los permisos se cumplen aunque alguien salte la interfaz.

| Colección | Administrador | Supervisor | Consulta |
|---|---|---|---|
| trabajadores | leer / escribir | leer **sus** trabajadores | leer |
| marcaciones | leer / escribir (importar) | leer las de **sus** trabajadores | leer |
| justificaciones | todo | crear / editar / borrar de **sus** trabajadores | leer |
| feriados, tipos | leer / escribir | leer | leer |
| usuarios | leer (escribe el servidor) | leer su propio perfil | leer su propio perfil |
| auditoria | leer | solo agregar | solo agregar |

El vínculo supervisor ↔ datos es el **nombre exacto** del supervisor tal como viene en el archivo
(ej. `CONSTANZA ANDREA MEZA ARAYA`). Las consultas de un supervisor deben incluir siempre
`where("supervisor", "==", <su nombre>)`.

## Índices compuestos

| Colección | Campos | Para |
|---|---|---|
| marcaciones | supervisor ↑, fecha ↑ | Control/Consulta de un supervisor por rango |
| marcaciones | rut ↑, fecha ↑ | Ficha e historial de un trabajador |
| marcaciones | area ↑, fecha ↑ | Filtro por área |
| justificaciones | supervisor ↑, hasta ↑ | Justificaciones vigentes de un supervisor |
| justificaciones | rut ↑, hasta ↑ | Justificaciones de un trabajador |
| justificaciones | supervisor ↑, creadoEn ↓ | Listado reciente de un supervisor |
| trabajadores | supervisor ↑, nombre ↑ | Listado de trabajadores de un supervisor |
| auditoria | accion ↑, fecha ↓ / uid ↑, fecha ↓ | Filtros del registro de auditoría |

Las consultas por un solo campo (ej. marcaciones por rango de `fecha` para el administrador)
usan los índices automáticos de Firestore.

## Volumen estimado

49 trabajadores × ~22 días hábiles ≈ 1.100 marcaciones/mes. Una vista mensual lee del orden de
1.000–1.500 documentos, bien dentro del plan gratuito (50.000 lecturas/día).
