# Latin Love

Aplicación de matchmaking social. Monorepo con backend (API + tiempo real) y frontend (SPA).

## Stack

- **Backend** (`backend/`): Express + TypeScript, Prisma (PostgreSQL), Redis, Socket.io para chat en tiempo real, JWT (access + refresh token en cookie httpOnly), OAuth de Google, subida de fotos a S3 (opcional, con fallback a disco local).
- **Frontend** (`frontend/`): React + Vite + TypeScript, Tailwind, Zustand, React Router, socket.io-client.

## Requisitos

- Node.js 20+
- Docker (para Postgres y Redis locales) o instancias propias de Postgres 16 y Redis 7

## Poner el entorno a correr localmente

1. Levantar Postgres y Redis:
   ```
   docker compose up -d
   ```
2. Backend:
   ```
   cd backend
   cp .env.example .env   # y completar los valores reales
   npm install
   npx prisma migrate dev
   npm run prisma:generate
   npm run dev             # http://localhost:4000
   ```
3. Frontend (en otra terminal):
   ```
   cd frontend
   cp .env.example .env
   npm install
   npm run dev             # http://localhost:5173
   ```

### Variables de entorno

Cada carpeta tiene su `.env.example` con la lista completa y comentarios sobre qué es opcional (S3 para fotos, Resend para los códigos de verificación de 6 dígitos — si se omiten, el backend usa fallbacks locales/de consola). Nunca commitear un `.env` real.

## Tests

```
cd backend
npm test
```

Cobertura actual: middleware (`requireRole`, `errorHandler`), utilidades de JWT y validación de esquemas de auth (Zod). Son tests unitarios — no hay todavía tests de integración HTTP end-to-end (requeriría antes extraer la construcción de la app Express de `src/index.ts` a una función `createApp()` separada).

El frontend no tiene test runner instalado aún; sí tiene lint (`npm run lint`, con `oxlint`) y type-check (`npm run build`, que corre `tsc -b` antes de `vite build`).

## CI

Cada push/PR corre `.github/workflows/ci.yml`: build + test del backend, y lint + build del frontend.

## Producción

- **Frontend**: desplegado en Vercel (dominio propio configurado), build de `frontend/` vía `frontend/vercel.json`.
- **Backend**: corre en una instancia de AWS (Node vía `pm2`, Postgres y Redis en la misma instancia, `nginx` como proxy). El frontend apunta a él a través de `VITE_API_URL`.

## Estructura del repo

```
backend/
  src/
    modules/       # auth, profile, discovery, chat, safety, admin, interests
    middleware/     # requireAuth, requireRole, errorHandler
    lib/            # jwt, prisma, asyncHandler, mailer
    realtime/       # Socket.io
  prisma/           # schema y migraciones
frontend/
  src/
    pages/          # una página por ruta
    stores/         # estado global (Zustand)
    lib/             # cliente HTTP (axios)
```
