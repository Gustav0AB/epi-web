# Arquitectura del sistema

## Vista general

EPI SGE administra instrumentos, envíos, cursos, resultados y reportes. El repositorio npm workspaces contiene `apps/web` (React, Vite, TypeScript), `apps/api` (Express, TypeScript, Prisma), `packages/shared` (esquemas Zod, tipos y lógica compartida), `epi-ui` (componentes genéricos) y `epi-login` (interfaz reutilizable de acceso). PostgreSQL es la fuente de persistencia; Jotform suministra formularios y respuestas.

```mermaid
flowchart LR
 U[Usuario] --> W[Web React]
 W -->|JSON y sesión| A[API Express]
 J[Jotform] -->|webhook| A
 A -->|consulta formularios y envíos| J
 A --> P[(PostgreSQL / Prisma)]
 W -. tipos y esquemas .-> S[packages/shared]
 A -. tipos y esquemas .-> S
 A --> B[Worker de importación]
```

## Límites

`epi-ui` y `epi-login` son reutilizables; las reglas específicas EPI pertenecen a las aplicaciones o a `packages/shared`. El frontend construye experiencias y verifica permisos para navegación, pero la API es la autoridad de autenticación, permisos, validación y alcance. Las definiciones son versionadas: un curso puede seguir referenciando una versión anterior mientras otra está activa.

## Persistencia y publicación

La definición, preguntas, configuración, envíos, membresías de curso, instructores y auditoría se almacenan en PostgreSQL. El borrador del reporte se guarda en el curso; la publicación guarda una instantánea versionada. El PDF del reporte de curso captura la vista de documento; la vista inmersiva usa la misma plantilla con presentación adaptable. Las fotos de borrador admiten JPG/PNG de hasta 5 MB; también se aceptan URLs HTTP(S) validadas. Los data URL pueden guardarse en el borrador: no asumir almacenamiento externo.

## Fuentes

- Entradas y componentes: `apps/web/src/App.tsx`, `apps/web/src/features`.
- Montaje HTTP y ciclo de vida: `apps/api/src/app.ts`, `apps/api/src/server.ts`.
- Relaciones y migraciones: `apps/api/prisma/schema.prisma` y `apps/api/prisma/migrations`.
- Contratos y plantillas: `packages/shared/src`.
