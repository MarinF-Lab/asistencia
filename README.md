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
3. Pantalla Importar
4. Lógica de estados + pantalla Control
5. Consulta, Justificaciones, Trabajadores, Panel, Configuración
6. Exportación a Excel/PDF y auditoría
