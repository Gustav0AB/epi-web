# Instalación y despliegue

## Requisitos y arranque local

Se necesita Node.js compatible con el repositorio, npm, PostgreSQL y acceso a Jotform si se van a sincronizar formularios. Trabaja sobre una base local/de pruebas identificada. Desde la raíz:

```sh
npm install
npm run db:generate
npm run db:migrate
npm run dev
```

La API de desarrollo ejecuta `tsx watch --env-file=.env` desde `apps/api`; prepara `apps/api/.env` a partir de `.env.example`. La web utiliza Vite. `npm run dev` compila primero paquetes reutilizables y shared. La API usa el puerto 3001 por defecto; Vite presenta su URL al arrancar. No se necesita ejecutar el seed para iniciar: si se usa, revisa `apps/api/src/db/seed.ts` y el indicador `SEED_DEMO` antes de introducir datos de demostración.

## Variables relevantes

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión PostgreSQL. |
| `JWT_SECRET` | Secreto de sesión, mínimo 32 caracteres. |
| `INITIAL_ADMIN_PASSWORD` | Contraseña inicial de al menos 12 caracteres cuando aún no existe `SYSTEM_ADMIN`; se solicita cambiarla. No reemplaza la de un administrador existente. |
| `PORT`, `NODE_ENV`, `CORS_ORIGIN` | Puerto, modo y origen permitido. |
| `JOTFORM_WEBHOOK_SECRET` | Secreto del webhook; obligatorio en producción y mínimo ocho caracteres. |
| `JOTFORM_API_BASE` | URL base de Jotform. |
| `CATALOG_DATA` | Etiquetas de origen tratadas como catálogo/filtro. |
| `VITE_API_URL` | Base opcional usada por el cliente web para API. |

Consulta `.env.example` y las validaciones en `apps/api/src/config/env.ts`; algunas funciones opcionales pueden necesitar variables adicionales. Nunca incluyas valores reales en archivos versionados.

## Producción y Railway

Compila con `npm run build` y aplica migraciones con `npm run db:migrate:prod -w apps/api` durante el despliegue controlado. Configura variables seguras y verifica salud `/health`, acceso al frontend, conexión a PostgreSQL y funcionamiento del worker. En producción la API puede servir `apps/web/dist`; consulta `railway.json` y la configuración efectiva del servicio antes de desplegar. Las migraciones de Prisma son cambios persistentes: revisa respaldo y destino.

## Webhook y reconciliación

Configura en Jotform la URL pública `/api/webhooks/jotform` con el secreto requerido por el entorno. El webhook y la sincronización programada cada seis horas son independientes; comprobar ambos. La primera activación de una definición nueva programa un trabajo de importación; el worker se inicia con la API. Para instalaciones anteriores revisa si la sincronización está activa en los datos de importación.
