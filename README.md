# Control de asistencia

Plataforma web para el control de asistencia de trabajadores agrícolas, que reemplaza la
planilla Excel (hojas Datos, Control, Consulta, Justificaciones y Feriados).

**Tecnología:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui, Firebase
(Authentication, Firestore, Storage opcional), Firebase Admin SDK en el servidor, SheetJS.

## Puesta en marcha

```powershell
npm install
copy .env.example .env.local   # luego completa los valores
npm run dev
```

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en http://localhost:3000 |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run typecheck` | Verificación de tipos |
| `npm run semilla` | Precarga feriados de Chile 2026–2027 y tipos de justificación |
| `npm run configurar-admin -- "C:\ruta\clave.json"` | Copia la clave de la cuenta de servicio a `.env.local` |
| `npm run crear-admin -- correo@x.cl "Nombre"` | Crea el primer administrador (o da ese rol a un usuario existente) |
| `npm run desplegar-firestore` | Publica `firestore.rules` y crea los índices usando la cuenta de servicio |

> En Windows, si PowerShell bloquea `npm` por la política de ejecución de scripts, usa `npm.cmd`
> (y `firebase.cmd`) en lugar de `npm` (y `firebase`).

## Importación diaria

En **Importar** (solo administrador) se sube el archivo del control de acceso (.xls, .xlsx o .csv),
con uno o varios días. Cada marcación se identifica por **RUT + fecha** (`RUT_AAAA-MM-DD`), así que
reimportar un período ya cargado o que se solapa no duplica nada:

- **Nuevas**: RUT y día que no estaban guardados.
- **Actualizadas**: completan una marca guardada (p. ej. ayer faltaba la salida y hoy viene).
- **Sin cambios**: ya estaban guardadas igual.
- **Duplicadas**: marcas distintas para el mismo RUT y día; se elige omitir, reemplazar o conservar ambas (`_2`).
- **Con errores**: filas que no se pueden leer (se informa la fila y el motivo; no se importan).

Los trabajadores se crean o actualizan solos (supervisor, área y turno del registro más reciente).

## Modo demostración

Con `NEXT_PUBLIC_MODO_DEMO=true` en `.env.local` la app no usa Firebase Auth: en la pantalla
de ingreso se elige un rol (Administrador, Supervisor o Consulta) para recorrerla. Ponlo en
`false` cuando exista el primer administrador.

## Firebase CLI (reglas e índices)

```powershell
npm install -g firebase-tools
firebase login
firebase use --add                       # elige tu proyecto
firebase deploy --only firestore         # reglas + índices de Firestore
firebase deploy --only storage           # solo si activaste Storage
```

## Estructura

```
firestore.rules          reglas de seguridad de Firestore
firestore.indexes.json   índices compuestos
storage.rules            reglas de Storage (opcional)
docs/modelo-datos.md     modelo de datos, roles e índices
scripts/semilla.ts       precarga de catálogos
src/lib/modelo/          tipos y utilidades puras (RUT, fechas, limpieza de texto)
src/lib/firebase/        inicialización de Firebase (cliente y Admin SDK)
src/app/                 páginas (Next.js App Router)
```

## Fases

1. ✅ Modelo de datos, reglas, índices y estructura
2. ✅ Autenticación, roles y layout base
3. ✅ Pantalla Importar
4. ✅ Lógica de estados + pantalla Control
5. ✅ Consulta, Justificaciones, Trabajadores, Panel, Configuración
6. ✅ Exportación a Excel/PDF y auditoría
