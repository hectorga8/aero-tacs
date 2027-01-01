# CLAUDE.md — Contexto Maestro del Proyecto AERO-TACS (v3)

Este archivo define la arquitectura, el stack, el modelo de datos, el modelo de fatiga, el plan de infraestructura y las convenciones de desarrollo del TFG **AERO-TACS**. Sustituye a `GEMINI.md`, al PDF original y a la v2 de este archivo. Cualquier agente de IA o asistente de código debe respetarlo estrictamente. Si algo entra en conflicto con otro documento, **manda este archivo**.

> **Regla de oro:** coste **0 €** (dentro de los créditos del plan gratuito de AWS; ver el aviso del Free Tier en §2). Antes de añadir cualquier servicio, librería o recurso, comprueba que es gratuito u open source. Si no lo es, no se usa.

> **Regla de simplicidad:** el proyecto debe ser **simple en el dominio** (pocas piezas, pocas pantallas) y **sólido en la ingeniería** (tests, CI/CD, infraestructura como código). No añadir funcionalidades de dominio que no estén en este archivo.

## Leyenda de prioridad

- **[NÚCLEO]**: obligatorio; el TFG no está completo sin ello.
- **[DESEABLE]**: se construye si el núcleo está estable.
- **[FUTURO]**: NO se construye; solo se menciona como línea futura en la memoria.

## Enfoque del proyecto: portfolio profesional

El objetivo del autor es **un proyecto sólido para presentar a empresas** (perfil DevOps / arquitecto cloud), además de cumplir como TFG. Por tanto:

- El dominio (aviación) es el **gancho**; el protagonista es la **ingeniería de plataforma**: CI/CD, IaC, seguridad, backups, observabilidad y decisiones documentadas.
- Si el tiempo aprieta, recortar **detalle de dominio** (más piezas 3D, pulido visual) **antes** que infraestructura o documentación.
- La arquitectura es **agnóstica al dominio**: la flota, los componentes y los coeficientes son datos (seed), no código. Cambiar de aviones militares a comerciales es cambiar seed, modelos y textos de la UI.
- Entregables de portfolio obligatorios: ver §12.

Plazo: **16 semanas a ritmo tranquilo**, una sola persona. Perfil objetivo del autor: **DevOps / arquitecto cloud**, por lo que la infraestructura, el CI/CD y la IaC son parte central del valor del proyecto.

---

## 1. Descripción y objetivo

**AERO-TACS** (_Tactical Fleet & Telemetry Diagnostic System_) es una aplicación web full-stack para registrar telemetría de misión de una flota de 4 cazas, calcular el **desgaste acumulado por componente** con un modelo documentado y mostrarlo como **mapa de calor sobre un modelo 3D** en el navegador.

- **Alcance honesto:** es un modelo de desgaste acumulado con estimación lineal de horas restantes hasta el umbral de mantenimiento. **No** se presenta como mantenimiento predictivo ni ML.
- **Datos simulados:** toda la información (flota, matrículas, misiones, telemetría) es ficticia y de demostración. No representa datos reales de ninguna fuerza armada ni institución. Debe constar en el pie de página de la UI y en la memoria.

### Flota (4 aeronaves) [NÚCLEO] — ficticia y configurable

La flota **no es la de ningún ejército real**. Se eligen **4 aeronaves según los modelos 3D realmente disponibles** (licencia CC0/CC-BY, texturas, buena calidad; ver §9). Los **nombres de modelo pueden ser reales** (F-16, Eurofighter, F/A-18…), pero **matrículas, unidades, escuadrones y bases son inventados**.

Criterios para elegir la flota (se rellena tras revisar modelos):

- **Variedad de comportamiento:** p. ej. un caza ligero, uno pesado, uno naval y, si aparece, uno V/STOL. Así los resultados de fatiga se diferencian entre aeronaves.
- Cada modelo debe pasar el **protocolo de viabilidad de §9.1**.
- Si un modelo no es viable, ese slot usa el **fallback paramétrico** hasta encontrar otro.

| Slot | Modelo elegido  | Matrícula ficticia | Unidad ficticia | Estado del modelo 3D |
| ---- | --------------- | ------------------ | --------------- | -------------------- |
| 1    | _(por decidir)_ | `FLT-001`          | 1.er Escuadrón  | pendiente            |
| 2    | _(por decidir)_ | `FLT-002`          | 1.er Escuadrón  | pendiente            |
| 3    | _(por decidir)_ | `FLT-003`          | 2.º Escuadrón   | pendiente            |
| 4    | _(por decidir)_ | `FLT-004`          | 2.º Escuadrón   | pendiente            |

> Esta tabla se actualiza con la flota definitiva. Hasta entonces, el seed usa estos datos genéricos y el fallback 3D.

### Roles (RBAC) [NÚCLEO]

- `PILOT`: consulta la flota **de su unidad**, consulta la meteorología de la base y registra telemetría (formulario o fichero JSON/CSV).
- `MECHANIC`: consulta toda la flota, inspecciona el modelo 3D, ve el detalle de fatiga y certifica reparaciones.

---

## 2. Stack tecnológico (todo gratuito / open source)

- **Frontend [NÚCLEO]:** React 18 + TypeScript + Vite + Tailwind CSS (estética táctica oscura). 3D con `three`, `@react-three/fiber`, `@react-three/drei`. `axios` con `withCredentials: true`. `papaparse` para CSV.
- **Backend [NÚCLEO]:** Node.js LTS + **Express 5** + TypeScript. Gestor de paquetes **pnpm con versión fijada** en el campo `packageManager` de cada `package.json` (CI, Docker y desarrollo deben usar la misma). **Prisma ORM + Prisma Migrate** (decisión cerrada; no usar `pg` directo). **Zod** para validación. `jsonwebtoken` + `bcrypt`. `helmet`, `express-rate-limit`, `cookie-parser`, `cors`. `pino` para logs. `swagger-ui-express`.
- **Tests [NÚCLEO]:** Vitest + Supertest (backend); Vitest + Testing Library (solo componentes clave del frontend).
- **Base de datos [NÚCLEO]:** PostgreSQL 16 (imagen oficial Docker).
- **API externa [NÚCLEO]:** OpenWeatherMap (plan gratuito) con timeout, caché y fallback.
- **Contenedores [NÚCLEO]:** Docker + Docker Compose.
- **CI/CD [NÚCLEO]:** GitHub Actions → imágenes a **GHCR** (GitHub Container Registry) → despliegue en EC2 por `pull`. Autenticación contra AWS mediante **OIDC** (sin claves de acceso largas guardadas como secretos).
- **Infraestructura como código [NÚCLEO]:** **Terraform** (gratuito) para definir EC2, security group, Elastic IP, bucket S3, CloudFront, parámetros SSM, roles IAM/OIDC y la alarma de Budgets.
- **Proxy y HTTPS [NÚCLEO]:** **Caddy** (HTTPS automático con Let's Encrypt) + dominio gratuito **DuckDNS** + Elastic IP.
- **Almacenamiento [NÚCLEO]:** S3 (modelos `.glb` y backups). **CloudFront** con OAC delante del bucket de modelos [DESEABLE; contingencia: servir los `.glb` desde Caddy cambiando `MODEL_BASE_URL`].
- **Secretos [NÚCLEO]:** AWS SSM Parameter Store (tier estándar, gratuito). Nunca secretos en el repositorio.
- **Observabilidad [DESEABLE]:** `/health`, logs estructurados, alarmas básicas de CloudWatch (dentro del Free Tier) y monitor externo gratuito (UptimeRobot). **No** Prometheus/Grafana en la EC2: 1 GB de RAM no lo permite (decisión a justificar en la memoria).
- **Mapas / tiempo real [FUTURO]:** Leaflet y Server-Sent Events. No construir.

> **Free Tier (verificado en diciembre de 2026):** las cuentas de AWS creadas después del 15 de julio de 2025 **ya no tienen los 12 meses de `t2/t3.micro` gratis**. Reciben 100 $ en créditos al registrarse y pueden ganar hasta 100 $ más completando actividades (lanzar una EC2, crear un presupuesto…). El **plan gratuito** termina a los **6 meses** o cuando se agotan los créditos, lo que ocurra antes; después hay que pasar al plan de pago o la cuenta se cierra. Las cuentas anteriores a esa fecha conservan las condiciones antiguas.
> **Consecuencia para el proyecto:** «coste 0 €» significa «dentro de los créditos del plan gratuito y mientras dure». Toda la infraestructura debe poder **destruirse y recrearse con Terraform** (`terraform destroy` / `apply`), y la demostración permanente es un **vídeo grabado**, no una instancia encendida. Vigilar el consumo de créditos en la consola de facturación cada semana y no dejar recursos sin uso.
> **Seguridad de la cuenta:** configurar un presupuesto con alarma, activar **MFA en la cuenta root** y trabajar con un **usuario IAM de permisos mínimos**, nunca con root. Una cuenta del plan gratuito es para evaluación: solo datos simulados.

---

## 3. Arquitectura

**Monolito modular** (Node + Postgres + SPA) en Docker Compose sobre una única EC2. **Prohibido** introducir microservicios, Kubernetes, colas o cachés externas (Redis, Kafka…). La memoria incluirá un apartado "Decisiones descartadas y por qué".

```text
Navegador ──HTTPS──► [ EC2 Ubuntu ]
                      ├─ caddy    (80/443, TLS, proxy inverso, sirve la SPA estática)
                      ├─ backend  (Node/Express, red interna)
                      └─ db       (PostgreSQL 16, red interna, volumen persistente)
Navegador ──────────► CloudFront ──► S3 privado (.glb)
cron en EC2 ────────► pg_dump ─────► S3 (backups)
GitHub Actions ─────► GHCR (imágenes) ──OIDC/SSH──► EC2 (docker compose pull)
Terraform ──────────► crea y destruye toda la infraestructura AWS
```

- Solo `caddy` expone puertos. `backend` y `db` van en red Docker interna.
- Frontend y API comparten **origen** (`/api/v1` proxificado por Caddy), lo que simplifica cookies y CORS.
- **Capas del backend:** `routes → controllers → services → Prisma`. La lógica de fatiga vive en `services/fatigue/` como **funciones puras** sin dependencias de Express ni Prisma.

### Estructura del repositorio

```text
aero-tacs/
├── CLAUDE.md
├── GUIA_TFG.md                 # Guía de conceptos y orden de trabajo (para el autor)
├── CREDITS.md                  # Atribución de modelos 3D
├── docker-compose.yml          # Desarrollo local
├── docker-compose.prod.yml     # Producción (imágenes de GHCR + caddy)
├── Caddyfile
├── .env.example
├── .github/workflows/          # ci.yml, deploy.yml
├── infra/terraform/            # main.tf, variables.tf, outputs.tf, iam.tf, s3.tf ...
├── scripts/                    # setup-ec2.sh, backup-db.sh, restore-db.sh
├── docs/                       # memoria, diagramas, mesh-contract.md, telemetry-log-example.json
├── backend/
│   ├── Dockerfile
│   ├── prisma/ (schema.prisma, migrations/, seed.ts)
│   └── src/
│       ├── index.ts, app.ts
│       ├── config/             # env validado con Zod, swagger, logger
│       ├── middlewares/        # auth (cookie JWT), roles, validate, errorHandler
│       ├── routes/ controllers/ schemas/
│       └── services/
│           ├── fatigue/        # fatigueModel.ts (puro), estimates.ts, fatigueService.ts
│           ├── weather.service.ts
│           └── telemetry.service.ts
└── frontend/
    ├── Dockerfile
    └── src/
        ├── api/ context/ types/ hooks/ pages/
        └── components/
            ├── viewer3d/       # AircraftCanvas, ModelLoader, FallbackJet, heatmap
            ├── dashboard/      # flota, métricas, TelemetryUpload
            └── layout/
```

---

## 4. Modelo de datos [NÚCLEO] (Prisma Migrate + seed)

Se define en `backend/prisma/schema.prisma`; los datos iniciales en `backend/prisma/seed.ts`. **No** usar `init.sql`. Todas las FK con índice, `NOT NULL` donde proceda y `CHECK` en rangos (añadidos en SQL dentro de la migración).

1. **`users`**: `id`, `service_number` (UNIQUE), `full_name`, `password_hash`, `role` (`PILOT`|`MECHANIC`), `unit` (NULL para mecánicos), `created_at`.
2. **`air_bases`**: `id`, `name`, `icao_code` (UNIQUE), `latitude`, `longitude`. Seed: 4–6 bases **ficticias** (nombre inventado) con **coordenadas reales de aeródromos civiles/públicos** para que OpenWeatherMap devuelva clima real. **No se acepta ciudad en texto libre.**
3. **`aircrafts`**: `id`, `tail_number` (UNIQUE), `model_name`, `unit`, `home_base_id` (FK), `model_file` (p. ej. `fighter_01.glb`), `total_flight_hours` NUMERIC(10,2) DEFAULT 0, `status` (`OPERATIONAL`|`MAINTENANCE`|`GROUNDED`), `updated_at`. La URL del modelo = `MODEL_BASE_URL + model_file` (no se guarda URL fija).
4. **`fatigue_profiles`**: `id`, `component_type` (UNIQUE), `k`, `w_g`, `w_temp`, `w_base`, `m_g`, `p_temp`, `driver_landings` BOOLEAN. Coeficientes del modelo de fatiga (§5); nunca hardcodeados.
5. **`aircraft_components`**: `id`, `aircraft_id` (FK, CASCADE), `profile_id` (FK), `mesh_node_name`, `component_name`, `fatigue_percentage` NUMERIC(5,2) DEFAULT 0 CHECK 0–100, `last_inspection_date`. UNIQUE (`aircraft_id`, `mesh_node_name`).
6. **`mission_logs`**: `id`, `aircraft_id` (FK), `pilot_id` (FK, **NOT NULL**), `base_id` (FK), `max_g_force` NUMERIC(4,2), `max_engine_temp` NUMERIC(6,2), `flight_hours` NUMERIC(5,2), `landings` INTEGER DEFAULT 1, `weather_severity_index` NUMERIC(4,2) DEFAULT 1.0, `weather_available` BOOLEAN, `weather_snapshot` JSONB, `mission_date`.
7. **`fatigue_events`**: `id`, `mission_id` (FK), `component_id` (FK), `delta` NUMERIC(6,3), `fatigue_after` NUMERIC(5,2), `created_at`. Explica por qué una pieza está al X %.
8. **`maintenance_actions`**: `id`, `component_id` (FK), `mechanic_id` (FK), `fatigue_before`, `notes` TEXT NULL, `performed_at`.

> **Terminología unificada:** se habla siempre de **fatiga** (0 % = pieza perfecta; 100 % = límite). "Salud" = `100 − fatiga`. No mezclar ambos conceptos en UI ni memoria.

### Componentes por aeronave (SIMPLIFICADO) [NÚCLEO]

**Cada aeronave tiene exactamente 6 componentes comunes + 1 componente específico opcional (máx. 7).** No crear más piezas: cada pieza extra son filas en BD, mallas que separar en Blender y colores que probar.

| `mesh_node_name` | `component_name`   | Tipo (`fatigue_profiles`) |
| ---------------- | ------------------ | ------------------------- |
| `fuselage`       | Fuselaje           | `FUSELAGE`                |
| `left_wing`      | Ala izquierda      | `WING`                    |
| `right_wing`     | Ala derecha        | `WING`                    |
| `engines`        | Motores            | `ENGINE`                  |
| `landing_gear`   | Tren de aterrizaje | `LANDING_GEAR`            |
| `avionics_nose`  | Aviónica / morro   | `AVIONICS`                |

**Excepción: el tren de aterrizaje es opcional por aeronave.** Muchos modelos gratuitos de aviones en vuelo traen el tren recogido o ausente. Si un modelo no tiene tren visible, esa aeronave **no incluye** `landing_gear` (queda con 5 piezas + la específica opcional); **no** se modela el tren a mano en Blender. Preferir, aun así, modelos con tren visible, y asegurar que **al menos 2 de las 4 aeronaves** lo tengan para que el perfil `LANDING_GEAR` y el campo `landings` sigan teniendo sentido en la demo.

Componente específico (opcional, **solo si el modelo lo trae ya separado o es fácil de aislar**), según el avión elegido:

- Con canards o planos delanteros → `canards` (tipo `CONTROL_SURFACE`)
- Con derivas verticales dobles → `vertical_stabilizers` (tipo `CONTROL_SURFACE`)
- Con cola formada por derivas **y** estabilizadores horizontales → `tail_surfaces` (tipo `CONTROL_SURFACE`): **un único objeto** con toda la cola, sin separar izquierda/derecha ni vertical/horizontal
- Con toberas orientables (V/STOL) → `nozzles` (tipo `NOZZLE`)
- Si no aplica → ninguno (se queda en 6)

Total en BD: **≈ 27 componentes** para toda la flota.

---

## 5. Modelo de fatiga [NÚCLEO]

Implementado en `backend/src/services/fatigue/fatigueModel.ts` como **funciones puras** con tests unitarios obligatorios.

```
estrés_i = w_g · (G / G_ref)^m_i  +  w_temp · (T / T_ref)^p_i  +  w_base
Δ_i      = k_i · horas      · estrés_i · factor_clima     (si driver_landings = false)
Δ_i      = k_i · aterrizajes · estrés_i · factor_clima    (si driver_landings = true)
fatiga_i = min(100, fatiga_i + Δ_i)
```

- `G_ref` = 5 g, `T_ref` = 600 °C (configuración, no en el código del modelo). Se documenta como **simplificación didáctica de una curva S-N con regla de Miner lineal**, no un modelo certificable.
- Coeficientes iniciales (ajustables en el seed; justificar en la memoria):

| Tipo              | k    | w_g  | w_temp | w_base | m   | p   | Impulsor    |
| ----------------- | ---- | ---- | ------ | ------ | --- | --- | ----------- |
| `WING`            | 0.30 | 0.80 | 0.05   | 0.15   | 3.0 | 1.0 | G           |
| `CONTROL_SURFACE` | 0.28 | 0.70 | 0.05   | 0.25   | 2.5 | 1.0 | G           |
| `ENGINE`          | 0.35 | 0.15 | 0.70   | 0.15   | 1.5 | 2.5 | Temperatura |
| `NOZZLE`          | 0.40 | 0.10 | 0.80   | 0.10   | 1.5 | 3.0 | Temperatura |
| `LANDING_GEAR`    | 0.60 | 0.30 | 0.00   | 0.70   | 1.5 | 1.0 | Aterrizajes |
| `FUSELAGE`        | 0.20 | 0.50 | 0.20   | 0.30   | 2.0 | 1.0 | Mixto       |
| `AVIONICS`        | 0.15 | 0.10 | 0.30   | 0.60   | 1.0 | 1.5 | Horas       |

- **Factor clima** (`weather_severity_index`) acotado a `[1.0, 1.5]`: `1 + 0.02·max(0, racha_m/s − 10) + 0.01·max(0, |T_aire − 15| − 15)`. Sin clima disponible → `1.0`.
- **Estado de aeronave** (`computeAircraftStatus`, función pura reutilizada tras telemetría y reparación): algún componente ≥ 90 % → `GROUNDED`; si no, algún componente ≥ 75 % → `MAINTENANCE`; si no → `OPERATIONAL`.
- **Horas restantes estimadas** hasta el 75 %: tasa media de fatiga/hora de las últimas 10 misiones (de `fatigue_events`); `(75 − fatiga_actual) / tasa`. Sin datos suficientes → `null`. Es extrapolación lineal y así se describe.

---

## 6. Contrato de API REST (`/api/v1`) [NÚCLEO]

Entradas validadas con Zod. Error único `{ error: { code, message, details? } }`. Códigos `200, 201, 400, 401, 403, 404, 409, 429, 500`. Sin `any`.

| Método | Endpoint                       | Rol                  | Descripción                                                                              |
| ------ | ------------------------------ | -------------------- | ---------------------------------------------------------------------------------------- |
| POST   | `/auth/login`                  | público (rate limit) | `{ service_number, password }` → cookie `httpOnly` con JWT; devuelve `{ user }`.         |
| POST   | `/auth/logout`                 | autenticado          | Borra la cookie.                                                                         |
| GET    | `/auth/me`                     | autenticado          | Usuario actual.                                                                          |
| GET    | `/aircraft`                    | autenticado          | Aeronaves visibles (pilotos: solo su unidad) con estado y fatiga máxima.                 |
| GET    | `/aircraft/:id/diagnostics`    | autenticado          | Aeronave + componentes (con `estimated_hours_to_threshold`) + últimas misiones.          |
| GET    | `/air-bases`                   | autenticado          | Catálogo de bases.                                                                       |
| GET    | `/air-bases/:id/weather`       | autenticado          | Clima actual (caché + fallback).                                                         |
| POST   | `/missions/telemetry`          | `PILOT`              | `{ aircraft_id, base_id, max_g_force, max_engine_temp, flight_hours, landings }`.        |
| GET    | `/missions?aircraft_id=`       | autenticado          | Historial paginado.                                                                      |
| GET    | `/missions/:id/fatigue-events` | autenticado          | Desglose de fatiga por componente.                                                       |
| PATCH  | `/components/:id/repair`       | `MECHANIC`           | Fatiga a 0, registra `maintenance_actions`, recalcula estado. Body opcional `{ notes }`. |
| GET    | `/health`                      | público              | Estado del servicio y de la BD.                                                          |

**Reglas de `POST /missions/telemetry`:**

1. Rangos: `max_g_force` ∈ [−3, 12], `max_engine_temp` ∈ [200, 1200], `flight_hours` ∈ (0, 12], `landings` ∈ [0, 10].
2. El piloto debe pertenecer a la unidad de la aeronave (si no, `403`).
3. Obtener el clima (timeout 3 s, caché 10 min, 1 reintento) **antes** de abrir la transacción. Si falla: índice `1.0`, `weather_available = false`; la misión se registra igualmente.
4. **Una única transacción** Prisma: `SELECT … FOR UPDATE` sobre los componentes, calcular deltas con el modelo puro, insertar `mission_logs` y `fatigue_events`, actualizar componentes, sumar horas y recalcular `status`.
5. Responder `201` con la misión y los deltas.

`PATCH /components/:id/repair` también en transacción con bloqueo.

**Subida de logs JSON/CSV:** el frontend lee el fichero (JSON nativo o CSV con `papaparse`), valida con el mismo esquema y envía JSON al endpoint; el backend **siempre revalida**. Ejemplo en `docs/telemetry-log-example.json`.

**Actualización de la vista del mecánico:** _polling_ cada 15 s. Se llama "casi en tiempo real".

---

## 7. Seguridad y resiliencia

1. **Auth [NÚCLEO]:** JWT en cookie `httpOnly`, `Secure` en producción, `SameSite=Strict`, expiración 8 h. Nada de `localStorage`.
2. **Autorización [NÚCLEO]:** middleware de rol + pertenencia a unidad para pilotos.
3. **Hardening [NÚCLEO]:** `helmet`, rate limit en login (5 intentos/15 min/IP), límite de body `100kb`, solo consultas vía Prisma, `bcrypt` con coste ≥ 10.
4. **Secretos [NÚCLEO]:** SSM Parameter Store en producción; `.env.example` solo con claves vacías; variables validadas con Zod al arrancar (abortar si faltan).
5. **Concurrencia [NÚCLEO]:** transacciones + `FOR UPDATE`; test que lanza dos telemetrías simultáneas y verifica la suma correcta.
6. **Auditoría [NÚCLEO]:** `fatigue_events` y `maintenance_actions` son _append-only_ (sin endpoints de edición o borrado).
7. **AWS [NÚCLEO]:** MFA en root, usuario IAM de mínimos privilegios, OIDC para GitHub Actions, security group con solo 80/443 abiertos y 22 restringido a la IP del autor.

---

## 8. Infraestructura, CI/CD y despliegue

### Docker Compose [NÚCLEO]

3 servicios (`caddy`, `backend`, `db`), `restart: always`, **healthchecks** (`pg_isready`, `GET /health`), `depends_on: condition: service_healthy`, volúmenes persistentes para Postgres y datos de Caddy. Imágenes multi-stage, usuario no root, `.dockerignore`.

### Recursos limitados (1 GB RAM) [NÚCLEO]

Swap de 1–2 GB (`scripts/setup-ec2.sh`); Postgres con `shared_buffers=128MB`, `work_mem=4MB`, `max_connections=20`; `NODE_OPTIONS=--max-old-space-size=256`. **Nunca** `docker build` en la EC2.

### CI [NÚCLEO] (`ci.yml`, desde la semana 3)

En cada push/PR: instalar, lint, typecheck, tests (con servicio Postgres en el job), build de imágenes y **escaneo de seguridad gratuito**: `gitleaks` (secretos en el código/historial), `npm audit` (dependencias) y **Trivy** (vulnerabilidades en las imágenes Docker). Activar también Dependabot.

### CD [NÚCLEO] (`deploy.yml`)

En push a `main`: construir y publicar imágenes en GHCR; desplegar en la EC2 (`docker compose -f docker-compose.prod.yml pull && up -d`). Migraciones con `prisma migrate deploy` al arrancar el backend. Autenticación con AWS por **OIDC**.

### Terraform [NÚCLEO] (`infra/terraform/`)

Define EC2, security group, Elastic IP, S3 (modelos y backups), CloudFront+OAC [DESEABLE], parámetros SSM, rol IAM para OIDC y AWS Budgets. Debe poder ejecutarse `terraform destroy` y `terraform apply` para recrear todo. Estado local o en un bucket S3 propio (sin DynamoDB de pago).

### Backups [NÚCLEO]

`scripts/backup-db.sh`: `pg_dump | gzip` → S3 con `cron` diario; retención de 7 días con regla de ciclo de vida. **Documentar y probar** la restauración (`scripts/restore-db.sh`).

### Modelos 3D en S3

Bucket privado; CORS restringido al dominio (no a la IP); cada `.glb` < 10 MB (ideal < 5 MB).

### Variables de entorno (`.env.example`)

`DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `OPENWEATHER_API_KEY`, `NODE_ENV`, `COOKIE_DOMAIN`, `MODEL_BASE_URL`, `VITE_API_URL` (por defecto `/api/v1`), `BACKUP_S3_BUCKET`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`.

---

## 9. Modelos 3D y visor

**Estrategia en tres niveles:**

1. **Fallback paramétrico [NÚCLEO, se hace primero]:** `FallbackJet.tsx` genera con código un caza esquemático (cajas/cilindros) con mallas nombradas con el **mismo contrato de nombres** (§4). `ModelLoader` lo usa automáticamente si el `.glb` falla (`ErrorBoundary` + `Suspense`). Con esto la app es demostrable y testeable sin ningún archivo externo.
2. **Modelos `.glb` reales [NÚCLEO, semanas 9–10]:** modelos gratuitos con licencia permisiva (p. ej. Sketchfab CC-BY). Anotar autor, URL y licencia en `CREDITS.md` y mostrar atribución en la UI.
   - **Licencias:** solo **CC0 o CC-BY** (CC-BY exige atribución en `CREDITS.md` y en la UI). **Rechazar** modelos con cláusula NonCommercial (NC) o ShareAlike (SA): el repositorio es público y sirve de portfolio, y un `.glb` modificado en Blender es una obra derivada. "Free" en el título de Sketchfab significa descarga gratuita, **no** licencia libre: comprobar siempre el campo _License_.
   - **Representatividad:** la flota es ficticia y se adapta a los modelos disponibles; no hace falta que el modelo coincida con ninguna variante real concreta. Indicar siempre en `CREDITS.md` el modelo exacto usado.
   - **Solo se aceptan modelos ya texturizados** (materiales PBR: color base, normales, metálico/rugosidad), "game-ready". **No** se texturiza, ni se hace _bake_, ni se usa Substance Painter: ese trabajo ya viene hecho en el modelo descargado.
   - Las texturas viajan **dentro del `.glb`**; Three.js (`useGLTF`) las aplica automáticamente. No hay que programar nada para "poner las texturas".
   - **Presupuesto orientativo:** hasta ~200k triángulos por modelo es asumible en escritorio; el verdadero límite es el **peso del archivo (< 10 MB, ideal < 5 MB)**, dominado por las texturas. Preferir texturas de 2K (máx. 4K), comprimidas (WebP/KTX2). Herramienta gratuita de optimización: `gltf-transform` (CLI).
   - **Iluminación:** los materiales PBR metálicos se ven negros sin entorno. El visor debe incluir `<Environment>` de `@react-three/drei` (preferiblemente con un `.hdr` local o servido desde la propia app, no depender de un CDN externo) más luz direccional.
3. **Si un modelo da problemas:** esa aeronave sigue con el fallback; no se bloquea el proyecto.

**Flujo mínimo en Blender por modelo (≈ 2–3 h):** importar → _Decimate_ si pasa de ~100k triángulos → separar **solo las 6–7 piezas del contrato** (`P` → _By Selection_) → renombrar objetos → aplicar transformaciones (`Ctrl+A`) → **no tocar materiales ni UVs** (la separación los conserva; el código clona el material por malla) → exportar `.glb` (Draco) → comprobar peso. Detalle en `GUIA_TFG.md`.

**Contrato `mesh_node_name`:** `snake_case`, minúsculas, sin acentos; solo los nombres de §4. Documentar en `docs/mesh-contract.md`.

**Heatmap:** `fatigue_percentage` → color (verde 0–40, ámbar 40–75, rojo ≥ 75) aplicado a **clones** del material de cada malla: al cargar el modelo, cada malla del contrato hace `mesh.material = mesh.material.clone()` (así funciona aunque el modelo use un único material/atlas de texturas compartido). El color se aplica como **tinte emisivo** (`emissive` + `emissiveIntensity` proporcional a la fatiga) y no reemplazando `color`, para **conservar las texturas** del modelo. Nunca mutar materiales compartidos. Siempre **leyenda y tooltip** con porcentaje y horas restantes (accesibilidad: no depender solo del color).

---

### 9.1 Protocolo de viabilidad de modelos 3D

Cuando el autor aporte un modelo (enlace de Sketchfab u otro), el asistente lo evalúa con esta lista y responde con un **veredicto: VIABLE / VIABLE CON AJUSTES / NO VIABLE**, indicando qué ha podido verificar y qué debe comprobar el autor.

| Criterio                | Requisito                                                                       | Se puede verificar en la ficha  | Lo comprueba el autor en el visor |
| ----------------------- | ------------------------------------------------------------------------------- | ------------------------------- | --------------------------------- |
| Licencia                | CC0 o CC-BY. **Rechazar NC y SA**                                               | Sí                              | —                                 |
| Descargable en glTF/GLB | Sí                                                                              | Sí                              | —                                 |
| Triángulos              | Ideal ≤ 100k; máx. 250k                                                         | Sí                              | —                                 |
| Solo el avión           | Sin escenario, piloto ni accesorios innecesarios (armas/depósitos desmontables) | Parcial (descripción, imágenes) | Sí                                |
| Texturas PBR            | Color base + normales (+ metal/rugosidad)                                       | No                              | Sí (_Model Inspector → Textures_) |
| Peso de texturas        | ≤ 2K por mapa (4K aceptable si se reduce)                                       | No                              | Sí                                |
| Tren de aterrizaje      | Deseable: visible/desplegado o separable. Si falta, se omite esa pieza (ver §4) | Parcial (comentarios)           | Sí                                |
| Piezas separables       | Alas, motores, morro y tren aislables sin esfuerzo                              | No                              | Sí (_Scene Graph_)                |
| Nº de objetos           | ≤ ~100 tras limpiar (cientos de tornillos = rechazo)                            | No                              | Sí (_Scene Graph_)                |
| Animaciones/rig         | No necesarias; se eliminan                                                      | Parcial                         | Sí                                |
| Orientación y escala    | Corregibles con `Ctrl+A`                                                        | No                              | Sí                                |

Toda evaluación debe ir acompañada de la **atribución lista para `CREDITS.md`** (título, autor, enlace, licencia).

### 9.2 Presupuesto de rendimiento del visor (la página no debe ir pesada)

- **Carga bajo demanda:** se descarga **solo el modelo de la aeronave seleccionada**, nunca los 4 a la vez. `Suspense` con indicador de carga; el resto se descarga al seleccionarlos.
- **Peso:** `.glb` ideal < 5 MB, máximo 10 MB. Geometría comprimida con Draco/Meshopt; texturas en WebP (o KTX2). Optimizar con `gltf-transform` antes de subir a S3.
- **Geometría:** ≤ 150k triángulos en pantalla (máx. 250k) y ≤ ~100 objetos por modelo (cada malla es una llamada de dibujo).
- **Texturas:** ≤ 2K, pocos materiales (≤ 8 aprox.).
- **Render:** `frameloop="demand"` en React Three Fiber (solo se redibuja cuando algo cambia), `dpr` limitado a `[1, 2]`, **sin sombras dinámicas ni postprocesado**, `Environment` con HDR de baja resolución (≈ 1K).
- **Caché:** los `.glb` se sirven con cabeceras de caché largas (CloudFront/Caddy).
- **Verificación:** medir en desarrollo con `<Stats />` o `r3f-perf`; objetivo ≥ 30 fps en un portátil con gráfica integrada. Documentar la medición en la memoria/README.
- **Degradación:** si el modelo tarda en cargar o falla, `FallbackJet`.

---

### 9.3 Prueba de punta a punta con un solo modelo (_vertical slice_)

Antes de preparar los 4 modelos, se valida el flujo completo con **uno solo**:

1. Exportar el `.glb` desde Blender con los nombres del contrato.
2. Cargarlo en el visor (`useGLTF`) con `Suspense` y `ErrorBoundary`.
3. Localizar cada malla por `mesh_node_name`, clonar su material y aplicar el tinte emisivo según un `fatigue_percentage` simulado (sliders de prueba, sin backend).
4. Comprobar: nombres correctos, texturas conservadas, orientación y escala, `Environment` y luces, peso del archivo y fps (§9.2), y que `FallbackJet` toma el relevo si el archivo falla.
5. Anotar los **problemas y ajustes** descubiertos y aplicarlos como checklist a los otros 3 modelos.

Solo cuando el _slice_ funcione se prepara el resto de la flota.

---

## 10. Reglas de generación de código

1. **TypeScript estricto** (`strict: true`). **Prohibido `any`**; usar `unknown` + validación Zod.
2. **Dominio puro y testeado:** `fatigueModel.ts`, `computeAircraftStatus` y `estimates.ts` sin efectos secundarios; tests de casos normales, límites, tope 100 % y clima ausente.
3. **Tests de integración (Supertest):** login y roles (`401/403`), pertenencia a unidad, telemetría completa (estado `MAINTENANCE`/`GROUNDED`), reparación, concurrencia, fallback de clima (con mock).
4. **Errores y logs:** middleware de errores centralizado; `pino` sin datos sensibles.
5. **Configuración:** URLs y secretos siempre por variables de entorno.
6. **UI:** estética táctica oscura con Tailwind; sin librerías de componentes pesadas; estados de carga, vacío y error en todas las vistas; texto en español.
7. **Git:** Conventional Commits; sin secretos ni binarios grandes en el repo.
8. **Documentación:** Swagger actualizado con cada endpoint; README con puesta en marcha local en ≤ 5 comandos.
9. **Uso de IA:** el código generado con asistentes debe ser revisado y comprendido por el autor; declarar su uso en la memoria según la normativa del centro.
10. **No ampliar el dominio:** no añadir más componentes, aeronaves, roles ni pantallas que los definidos aquí.

---

## 11. Roadmap (16 semanas, ritmo tranquilo)

| Semanas | Contenido                                                                                                                                                                                                                                                                      | Hito verificable                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| 1–2     | Repo, Docker Compose local, `schema.prisma` + seed, **fallback 3D**, cuenta AWS segura (MFA, IAM, Budgets). **Prueba de punta a punta con 1 solo modelo** (Blender → `.glb` → visor con heatmap): validar el _pipeline_ completo antes de preparar los otros 3 modelos (§9.3). | `docker compose up` levanta la BD con datos |
| 3–4     | `fatigueModel` + tests unitarios. **CI desde ya** (lint + tests en cada push).                                                                                                                                                                                                 | CI en verde con tests de fatiga             |
| 5–6     | API completa: auth, roles, telemetría transaccional, reparaciones, clima con fallback, Swagger.                                                                                                                                                                                | Tests de integración en verde               |
| 7–8     | Frontend: login, dashboard de flota, subida de logs.                                                                                                                                                                                                                           | Flujo piloto completo en local              |
| 9–10    | Visor 3D: los 4 `.glb` en Blender, heatmap, tooltips, vista del mecánico.                                                                                                                                                                                                      | Flujo mecánico completo en local            |
| 11–12   | Terraform, CD con GHCR + OIDC, primer despliegue en EC2.                                                                                                                                                                                                                       | App accesible por IP pública                |
| 13–14   | HTTPS con Caddy + DuckDNS, CloudFront, SSM, backups con restauración probada.                                                                                                                                                                                                  | HTTPS + restauración demostrada             |
| 15      | Observabilidad (CloudWatch, UptimeRobot), escaneo de seguridad en CI, endurecimiento, pruebas E2E, runbook y ADRs.                                                                                                                                                             | Checklist de seguridad completado           |
| 16      | README en inglés, vídeo de demo, colchón y memoria final.                                                                                                                                                                                                                      | Memoria y portfolio entregables             |

**Prioridad si algo se retrasa:** (1) modelo de fatiga + tests, (2) transacciones + trazabilidad, (3) fallback 3D, (4) CI/CD + Terraform, (5) HTTPS + cookie httpOnly, (6) backups, (7) `.glb` reales, (8) CloudFront. Recortar antes: CloudFront, observabilidad avanzada.

---

## 12. Entregables de portfolio [NÚCLEO]

Además del código, el repositorio **público** debe incluir:

1. **README profesional en inglés** (con versión en español en `README.es.md`): descripción, diagrama de arquitectura, GIF/capturas del visor 3D, enlace a la demo, puesta en marcha local en ≤ 5 comandos, stack y decisiones clave.
2. **ADRs** (_Architecture Decision Records_) en `docs/adr/`, uno por decisión: monolito vs microservicios, Compose vs Kubernetes, Prisma, Caddy vs Nginx, cookie httpOnly vs localStorage, EC2 vs ECS, por qué no Grafana en una `t2.micro`, etc. Formato corto: contexto, decisión, alternativas, consecuencias.
3. **Runbook** en `docs/runbook.md`: cómo desplegar, hacer **rollback** a una versión anterior, restaurar la BD desde backup, rotar secretos, qué hacer si cae un contenedor.
4. **Demo siempre disponible:** vídeo de 2–3 minutos (el Free Tier puede caducar y un enlace muerto da mala imagen) y capacidad de recrear todo con `terraform apply` en directo.
5. **Repositorio limpio:** Conventional Commits, sin secretos en el historial (`gitleaks` en CI), licencia (MIT) y `CREDITS.md` con atribuciones de los modelos 3D.
6. **Aviso visible** en la UI y el README: los datos son ficticios y el proyecto **no tiene relación oficial** con ninguna fuerza armada, fabricante ni institución. No usar escudos, logos ni información real de unidades. Los nombres de modelo de aeronave son públicos; matrículas, unidades y bases son inventados.

---

## 13. Telemetría simulada [NÚCLEO]

**La telemetría es sintética.** Los sensores y registradores de vuelo de aeronaves militares son información restringida y no es posible ni legítimo usarlos. El sistema modela solo la **ingesta de un resumen post-misión** (lo que un técnico descargaría tras el vuelo), no un flujo continuo de sensores.

- **Formulario manual** para la demo en directo.
- **Ficheros de ejemplo** en `docs/telemetry-samples/` (5–6 JSON/CSV con misiones de distinta dureza).
- **Generador** `scripts/generate-telemetry.ts`: crea misiones aleatorias pero plausibles según perfil y según el tipo de avión, y las envía a la API para poblar el historial.

| Perfil                 | G máx. | Temp. motor (°C) | Horas | Aterrizajes |
| ---------------------- | ------ | ---------------- | ----- | ----------- |
| Entrenamiento básico   | 3–5    | 600–700          | 1–1,5 | 1–3         |
| Combate aéreo simulado | 6–9    | 750–900          | 1–1,5 | 1           |
| Patrulla larga         | 2–4    | 650–750          | 3–5   | 1           |
| Vuelo extremo (estrés) | 8–10   | 900–1000         | 0,5–1 | 1           |

Cada aeronave tiene un **techo de G** propio en el generador (p. ej. el caza ligero con un techo menor que el pesado) para que las diferencias se noten en los resultados. Debe existir un perfil que lleve una pieza al 75 % de forma predecible para las demos.

**Redacción para la memoria/README:** _"Los datos de telemetría son sintéticos y se generan con perfiles de misión parametrizados. El sistema está diseñado para aceptar datos de otras fuentes con el mismo formato."_

**"Tiempo real" en este proyecto** significa únicamente que la interfaz se actualiza por _polling_ cada 15 s. No hay ingesta de sensores en directo.

---

## 14. Líneas futuras [FUTURO] — NO construir

Solo se mencionan en la memoria/README como trabajo futuro:

- **Adaptador de ingesta de datos externos** (`adapters/`): convertir otras fuentes al formato de `POST /missions/telemetry`. Candidatas públicas: dataset **NASA C-MAPSS** (degradación de motores turbofán, no es en vivo), logs de vuelo de drones (ArduPilot/PX4) o exportaciones de un simulador (X-Plane). Si se hiciera, un único adaptador como demostración.
- **Posiciones ADS-B en directo** (p. ej. OpenSky Network) para un mapa Leaflet: dan posición, altitud y velocidad, **no** G ni temperatura de motor, así que no alimentan el modelo de fatiga. Revisar sus condiciones de uso (uso no comercial/investigación, autenticación OAuth2, límites diarios) antes de integrarlo.
- **Laboratorio aparte con Kubernetes** (`kind`/`k3d`, gratuito) desplegando este mismo backend, enlazado desde el README como "siguiente paso".
- Server-Sent Events y Leaflet (ya listados en §2).

---

## 15. Correcciones respecto al PDF/GEMINI.md original (para la memoria)

- Se elimina "imposible de replicar mediante IA"; el valor se justifica con criterios técnicos.
- "Mantenimiento predictivo" → **"seguimiento de desgaste acumulado con estimación lineal de horas restantes"**.
- "Tiempo real" → **"casi en tiempo real (polling)"**.
- "Restablecer salud al 100 %" → **"restablecer fatiga a 0 %"**.
- 4 → **8 tablas**; `init.sql` → **Prisma Migrate**; `base_city` libre → **catálogo `air_bases`**.
- Componentes: de piezas no definidas a **6 comunes + 1 específico opcional** por aeronave.
- Nginx → **Caddy** con HTTPS automático; JWT en `localStorage` → **cookie httpOnly**.
- Despliegue manual → **Terraform + GitHub Actions + GHCR + OIDC**; build fuera de la EC2; **backups** a S3; swap y ajuste de Postgres.
- S3 público con CORS por IP → **S3 privado + CloudFront** y CORS por dominio.
- Flota **ficticia y configurable** según los modelos 3D disponibles (en lugar de la flota real del Ejército del Aire y del Espacio); `unit_wing` → `unit`.
- Aviso explícito de que los datos son **simulados**.
- Enfoque de **portfolio profesional**: escaneo de seguridad en CI, ADRs, runbook, README en inglés y vídeo de demo (§12).
