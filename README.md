# AERO-TACS — Tactical Fleet & Telemetry Diagnostic System

Aplicación web full-stack para registrar telemetría de misión de una flota de 4 cazas, calcular el **desgaste acumulado por componente** mediante un modelo documentado (simplificación didáctica de una curva S-N con regla de Miner lineal y estimación lineal de horas restantes) y mostrarlo como **mapa de calor sobre un visor 3D** en el navegador.

> **Aviso:** Toda la información de este proyecto (flota, matrículas, misiones, usuarios y telemetría) es **ficticia y de demostración**. No representa datos reales de las Fuerzas Armadas.

## Stack tecnológico

* **Frontend:** React 18, TypeScript (`strict`), Vite, Tailwind CSS, Three.js (`@react-three/fiber`, `@react-three/drei`), Axios, PapaParse.
* **Backend:** Node.js LTS, Express, TypeScript (`strict`), Prisma ORM + Prisma Migrate, Zod, JWT en cookie `httpOnly`, Pino, Swagger.
* **Base de datos:** PostgreSQL 16.
* **Infraestructura y DevOps:** Docker, Docker Compose, Caddy (HTTPS), GitHub Actions (CI/CD + GHCR + OIDC), Terraform (AWS EC2, S3, CloudFront, SSM, Budgets).

## Puesta en marcha local

*(Se completará en los siguientes pasos conforme se añada Docker Compose, la base de datos y las aplicaciones)*

1. Copiar variables de entorno:
   ```bash
   cp .env.example .env
   ```
2. Levantar servicios con Docker Compose:
   ```bash
   docker compose up -d
   ```

## Ejecutar con Docker

Para arrancar toda la aplicación en contenedores de producción (PostgreSQL + Backend + Caddy en `http://localhost`):

1. Copiar la plantilla de variables de entorno:
   ```bash
   cp .env.example .env
   ```
2. Rellenar los valores necesarios en `.env` (como `JWT_SECRET`, `SEED_PILOT_PASSWORD`, `SEED_MECHANIC_PASSWORD`, `POSTGRES_*` y `SITE_ADDRESS=:80`).
3. Construir y levantar los tres servicios:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. Ejecutar el *seed* **una sola vez** para cargar los datos iniciales:
   ```bash
   docker compose -f docker-compose.prod.yml run --rm backend node dist-seed/seed.js
   ```
5. Abrir **`http://localhost`** en el navegador.

## Documentación del proyecto

* [CLAUDE.md](./CLAUDE.md) — Contexto maestro, arquitectura, modelo de datos y reglas del proyecto.
* [GUIA_TFG.md](./GUIA_TFG.md) — Guía conceptual y orden de trabajo recomendado.
* [docs/mesh-contract.md](./docs/mesh-contract.md) — Contrato de nombres de nodos 3D (`mesh_node_name`).
* [CREDITS.md](./CREDITS.md) — Atribución de modelos 3D.
