# GUÍA_TFG — Conceptos explicados y por dónde empezar

Esta guía es para ti (no para la IA). Explica con palabras sencillas lo que aparece en `CLAUDE.md` y te dice en qué orden trabajar. Si algo del `CLAUDE.md` no lo entiendes, búscalo aquí.

---

## PARTE 1 — Qué es cada cosa

### 1. El esquema Prisma (`schema.prisma`)
Tu base de datos PostgreSQL guarda datos en **tablas** (como hojas de Excel: `users`, `aircrafts`…). Hay que decirle a la base de datos qué tablas existen y qué columnas tienen.

**Prisma** es una herramienta que te permite hacerlo escribiendo un único archivo, `schema.prisma`, donde describes tus tablas de forma legible. Por ejemplo:

```prisma
model Aircraft {
  id          Int      @id @default(autoincrement())
  tailNumber  String   @unique
  modelName   String
  status      String   @default("OPERATIONAL")
  components  AircraftComponent[]
}
```

Eso significa: "existe una tabla de aeronaves con una matrícula única, un nombre de modelo y un estado". A partir de ese archivo, Prisma:
* **crea las tablas** en PostgreSQL por ti, y
* te genera código TypeScript con **autocompletado y tipos** para consultar la BD sin escribir SQL a mano (`prisma.aircraft.findMany()`).

### 2. Migraciones (Prisma Migrate)
Una **migración** es un archivo que registra **un cambio** en la estructura de la BD ("añadí la tabla `fatigue_events`"). Se guardan en Git. Así, cualquier máquina (tu portátil, la EC2) puede reconstruir la BD exactamente igual ejecutando las migraciones en orden. Es como el historial de Git, pero para tu base de datos. Es mejor que un `init.sql` porque, cuando cambias la estructura a mitad de proyecto, no tienes que borrar todo.

### 3. El seed
El **seed** (semilla) es un script (`seed.ts`) que **rellena la BD con datos iniciales**: las 4 aeronaves, sus componentes, las bases aéreas, los coeficientes de fatiga y dos usuarios de prueba (un piloto y un mecánico). Sin seed, al arrancar la app tendrías una base de datos vacía y nada que mostrar. Con seed, arrancas de cero con `docker compose up` y ya tienes una flota lista para probar.

### 4. El fallback 3D
**Fallback** = "plan B". Es un avión **dibujado por código** (con cajas y cilindros de Three.js: un cilindro de fuselaje, dos cajas planas de alas, etc.) en lugar de cargarlo de un archivo `.glb`. Cada pieza tiene el mismo nombre que tendrá la pieza del modelo real (`left_wing`, `engines`…).

¿Para qué sirve?
* Puedes **desarrollar todo el visor y el mapa de calor sin tener aún ningún modelo real**.
* Si en la defensa el archivo `.glb` no carga (internet, S3 caído), la app **no se rompe**: muestra el avión de cajas.
* Desacopla el riesgo: aunque Blender te diera problemas, el proyecto sigue funcionando.

### 5. Modelo 3D, `.glb`, malla y nodo
* **`.glb`**: un archivo que contiene un modelo 3D (formas, colores, texturas) listo para navegador.
* **Malla (mesh)**: una pieza con forma propia dentro del modelo (un ala, un motor). Un `.glb` puede tener desde 1 hasta miles.
* **Nodo / `mesh_node_name`**: el **nombre** de esa pieza dentro del archivo. Tu app busca la pieza llamada `left_wing` y la colorea según el porcentaje de fatiga de la fila `left_wing` en la BD. Ese nombre es el "pegamento" entre la base de datos y el 3D.

### 6. Heatmap (mapa de calor)
Colorear cada pieza según su fatiga: verde (bien), ámbar (atención), rojo (≥ 75 %, hay que revisar).

### 7. Modelo de fatiga
Una **fórmula** que, con los datos de una misión (fuerzas G, temperatura, horas, aterrizajes, clima), calcula cuánto "se gasta" cada pieza. Cada tipo de pieza reacciona distinto: el ala sufre por G, el motor por temperatura, el tren por aterrizajes. Es el **corazón** de tu proyecto: lo que lo convierte en ingeniería y no solo en una web con un avión.

### 8. Función pura
Una función que, con las mismas entradas, devuelve siempre la misma salida y no toca ni la BD ni la red. La fórmula de fatiga debe ser así, porque se puede **testear** con facilidad: "con 8 g y 1 hora, el ala sube X %".

### 9. Transacción y `FOR UPDATE`
Una **transacción** agrupa varias operaciones de BD para que ocurran **todas o ninguna** (si falla la mitad, se deshace todo). `FOR UPDATE` bloquea las filas mientras trabajas con ellas, de modo que si dos pilotos suben telemetría a la vez no se pisan los cálculos.

### 10. Zod
Librería que **valida** que los datos que llegan a tu API tienen la forma correcta (que `max_g_force` es un número entre −3 y 12, por ejemplo). Nunca te fíes de lo que envía el cliente.

### 11. JWT y cookie `httpOnly`
* **JWT**: un "pase" firmado que el servidor da al hacer login y que demuestra quién eres y tu rol.
* **Cookie `httpOnly`**: forma de guardar ese pase en el navegador **sin que el JavaScript de la página pueda leerlo**. Así, si alguien inyectara código malicioso en tu web, no podría robarlo. En `localStorage` sí podría.

### 12. Docker y Docker Compose
* **Docker**: empaqueta una aplicación con todo lo que necesita en un **contenedor**, para que funcione igual en tu PC y en el servidor.
* **Docker Compose**: un archivo (`docker-compose.yml`) que arranca **varios contenedores juntos** (backend, base de datos, caddy) con un solo comando.
* **Healthcheck**: una comprobación para saber si un contenedor está realmente listo (la BD acepta conexiones, la API responde en `/health`).

### 13. CI/CD y GitHub Actions
* **CI (integración continua)**: cada vez que haces `git push`, un robot ejecuta automáticamente los tests y comprueba que todo compila. Si algo falla, te avisa.
* **CD (despliegue continuo)**: si todo va bien, el mismo robot **publica la nueva versión** en tu servidor automáticamente.
* **GitHub Actions**: el servicio gratuito de GitHub que ejecuta esos robots (definidos en archivos `.yml`).
* **GHCR**: el "almacén" gratuito de GitHub donde se guardan tus imágenes Docker ya construidas. La EC2 solo las **descarga**; no las construye (porque tiene poca RAM).

### 14. Terraform (infraestructura como código)
En vez de crear a mano en la consola de AWS el servidor, el bucket, el firewall… los **describes en archivos de texto** y Terraform los crea por ti. Ventajas: es **reproducible** (puedes destruirlo todo y recrearlo con un comando), queda versionado en Git y es exactamente lo que se hace en trabajos de DevOps/cloud.

### 15. OIDC (GitHub ↔ AWS)
Forma moderna de que GitHub Actions entre en tu AWS **sin guardar contraseñas ni claves permanentes**: AWS confía en GitHub y le da permisos temporales solo durante el despliegue. Es más seguro y es buena práctica actual.

### 16. IAM, MFA y "mínimo privilegio"
* **IAM**: el sistema de usuarios y permisos de AWS.
* **MFA**: segundo factor (app en el móvil) para entrar.
* **Mínimo privilegio**: cada usuario o robot tiene **solo** los permisos que necesita. Nunca trabajes con la cuenta *root*.

### 17. Caddy, HTTPS, DuckDNS, Elastic IP
* **Caddy**: servidor web que además consigue **solo** el certificado HTTPS gratuito (Let's Encrypt). Sustituye a Nginx con mucha menos configuración.
* **DuckDNS**: te da un nombre gratuito (`aerotacs.duckdns.org`) en vez de una IP.
* **Elastic IP**: una IP fija para tu EC2, para que el nombre no deje de funcionar si la máquina se reinicia.

### 18. S3, CloudFront, SSM
* **S3**: "disco en la nube" para archivos (tus `.glb`, tus backups).
* **CloudFront**: red de distribución de AWS delante de S3; entrega los archivos más rápido y permite mantener el bucket **privado**.
* **SSM Parameter Store**: sitio seguro de AWS donde guardar secretos (contraseña de BD, clave de OpenWeatherMap) en lugar de ponerlos en archivos.

### 19. Backup y restauración
Una copia periódica de la BD (`pg_dump`) subida a S3. Importante: **un backup que nunca has restaurado no es un backup**. En tu proyecto, debes probar y documentar la restauración.

### 20. Polling
La web **pregunta al servidor cada X segundos** ("¿hay cambios?"). Es la forma sencilla de tener "casi tiempo real". Es distinto de que el servidor te avise (SSE/WebSockets), que dejamos como futuro.

---

## PARTE 2 — ¿En cuántas piezas separo el avión?

**Respuesta corta: 6 piezas por avión (7 como máximo).**

### Cómo pensar el problema
Un avión real tiene millones de piezas, pero tú **no estás haciendo el mantenimiento de un avión real**; estás demostrando un sistema. Para tu TFG una "pieza" solo tiene que cumplir tres cosas:
1. Que se **vea** como una zona diferenciada en el modelo 3D.
2. Que tenga una **causa de desgaste distinta** a las demás (así tu fórmula tiene sentido).
3. Que sea fácil de **separar en Blender**.

Con eso salen de forma natural estas 6 piezas, comunes a los 4 aviones:

| Pieza (`mesh_node_name`) | Por qué existe | Qué la desgasta |
|---|---|---|
| `fuselage` | Estructura central | Mixto (G + temperatura) |
| `left_wing` | Ala izquierda | Fuerzas G |
| `right_wing` | Ala derecha | Fuerzas G |
| `engines` | Motor(es), zona trasera | Temperatura |
| `landing_gear` | Tren de aterrizaje | Nº de aterrizajes |
| `avionics_nose` | Morro / aviónica | Horas de vuelo |

Y **una pieza opcional** para darle personalidad a cada avión:
* Si el avión tiene planos delanteros (canards) → `canards`
* Si tiene dos derivas verticales → `vertical_stabilizers`
* Si tiene toberas orientables (V/STOL) → `nozzles`
* Si ninguna se separa fácilmente → no añades ninguna (6 piezas)

### Por qué no más
* Cada pieza extra = una fila más en la BD, una malla más que separar en Blender, un color más que probar, un caso más que testear.
* El número de piezas **no hace mejor tu fórmula**; lo que la hace buena es que los **tipos** de desgaste sean distintos, y con 6–7 tipos ya los cubres.
* En la defensa es mucho más fácil explicar 6 piezas con sentido que 40 sin él.

### Dos trucos para que Blender sea fácil
* **Puedes agrupar**: `engines` puede ser una sola malla que contenga los dos motores, y `left_wing` puede incluir alerones y puntos de anclaje. No hace falta ir pieza a pieza.
* **Si una pieza es imposible de separar** (por ejemplo, un modelo "de una sola pieza" sin partes), elige otro modelo o usa más tiempo ahí; **no** pierdas días. El fallback cubre ese avión.

### Un detalle importante con el tren de aterrizaje
Muchos modelos 3D gratuitos de aviones en vuelo traen el **tren recogido** (escondido). Si el modelo no tiene tren visible, no podrás colorearlo. Al buscar modelos, **comprueba que tiene el tren desplegado** o que existe como malla separada.

---

## PARTE 3 — Cómo conseguir y preparar un modelo (en cristiano)

### Dónde buscar
* **Sketchfab** (filtra por *Downloadable* y por licencia **CC-BY** o CC0). Formato de descarga: glTF/GLB.
* Otras: Poly Pizza, CGTrader (sección gratuita), etc.
* **Tu flota es ficticia**: no busques aviones concretos. Busca cazas en general ("fighter jet", "F-16", "Eurofighter", "F-18", "Gripen", "Harrier"…) y **elige los 4 que mejor modelo tengan** (licencia, texturas, tren visible, pocas piezas). Después defines la flota con ellos.
* Antes de abrir Blender, pásale cada candidato al asistente: lo evalúa con el protocolo de viabilidad del `CLAUDE.md` (§9.1).
* **Apunta siempre** autor, enlace y licencia en `CREDITS.md`. Con CC-BY es obligatorio dar atribución.

### Cómo elegir un buen modelo
* Que sea **solo el avión** (sin hangar, piloto, escenario).
* **Ya texturizado** (materiales PBR). Es imprescindible: tú no vas a texturizar ni a hacer *bake*.
* **Polígonos razonables**: hasta ~200.000 triángulos va bien en escritorio. Lo que más pesa en la web son las **texturas**, no los triángulos.
* Que ya venga con **partes separadas** (alas, morro, tren) es una ventaja enorme, aunque los nombres estén mal.
* Que el archivo pese poco (< 10 MB tras exportar).

### Proceso en Blender (por modelo, ≈ 2–3 horas la primera vez)
1. **Importar** el `.glb`/`.fbx`/`.obj` (`File → Import`).
2. **Reducir peso** si hace falta: modificador *Decimate* (ratio 0,3–0,5) sobre las mallas pesadas.
3. **Separar piezas**: en Modo Edición (`Tab`), selecciona las caras de un ala (con `L` seleccionas por "isla" conectada) y pulsa `P → Selection`. Repite para las demás.
4. **Renombrar** cada objeto en el panel *Outliner* (doble clic) con los nombres exactos de la tabla (`left_wing`, `engines`…). **Nombre exacto, minúsculas, sin espacios.**
5. **Aplicar transformaciones**: selecciona todo → `Ctrl+A → All Transforms`.
6. **No toques materiales ni texturas**: al separar piezas se conservan solos. (Corrección respecto a una versión anterior de esta guía: no hace falta un material por pieza, porque el código de la web clona el material de cada malla al cargar el modelo.)
7. **Exportar**: `File → Export → glTF 2.0`, formato **glTF Binary (.glb)**, activando compresión Draco. Comprueba que pesa menos de 10 MB.
8. **Probar** el `.glb` en el visor de tu app o en https://gltf-viewer.donmccurdy.com para ver los nombres de los nodos.

### Cuándo hacerlo
**No es lo primero.** Gracias al fallback, puedes empezar sin modelos. Pero sí conviene hacer **una prueba con un solo modelo en las semanas 1–2** para medir cuánto te cuesta de verdad. Los 4 definitivos, en las semanas 9–10.

---

## PARTE 4 — Por dónde empezar (orden recomendado)

La idea: construir de **dentro hacia fuera**, siempre con algo funcionando, y dejando lo más arriesgado (modelos) acotado en el tiempo.

### Semana 1 — Preparar el terreno
1. Crea el repositorio en GitHub (con `README` y `.gitignore`). Pon `CLAUDE.md` y esta guía en la raíz.
2. Instala: Node LTS, Docker Desktop, Git, VS Code.
3. Crea la cuenta de AWS y, **antes de crear nada más**: activa MFA en root, crea un usuario IAM de trabajo y configura **AWS Budgets** con alarma a 0,01 $.
4. Crea las carpetas `backend/` y `frontend/` con sus proyectos vacíos.

### Semana 2 — Base de datos y fallback
1. `docker-compose.yml` con PostgreSQL funcionando.
2. Escribe `schema.prisma` (8 tablas), genera la primera migración y escribe `seed.ts`.
3. En el frontend, crea `FallbackJet` y un `AircraftCanvas` que lo muestre y lo deje girar con el ratón.
4. **Prueba de Blender** con un solo modelo para medir el tiempo.
*Hito: `docker compose up` y ves datos en la BD y un avión de cajas en el navegador.*

### Semanas 3–4 — El corazón: la fórmula
1. Escribe `fatigueModel.ts` (funciones puras) y sus tests.
2. Escribe `computeAircraftStatus` y `estimates.ts` con tests.
3. Crea ya la **CI** en GitHub Actions: que lance los tests en cada push.
*Hito: CI en verde con tests de la fórmula.*

### Semanas 5–6 — La API
Auth (login con cookie), roles, endpoints de flota, telemetría transaccional, reparación y clima. Tests de integración. Swagger.
*Hito: puedes hacer todo el flujo con Postman/curl o Swagger.*

### Semanas 7–8 — La interfaz
Login, dashboard de flota, formulario y subida de logs (JSON/CSV).
*Hito: un piloto entra, sube una misión y ve cómo cambian los números.*

### Semanas 9–10 — El 3D de verdad
Prepara los 4 `.glb` (con el flujo de la Parte 3), conéctalos al visor, aplica el heatmap con leyenda y tooltips, y construye la vista del mecánico (con reparación).
*Hito: el mecánico ve las piezas rojas y las repara.*

### Semanas 11–12 — A la nube
Terraform para crear la infraestructura, `deploy.yml` con GHCR y OIDC, primer despliegue en la EC2.
*Hito: tu app funciona desde una IP pública.*

### Semanas 13–14 — Producción seria
HTTPS con Caddy + DuckDNS, CloudFront delante de S3, secretos en SSM, backups con cron y **restauración probada**.

### Semana 15 — Pulido
Monitorización básica, revisión de seguridad, pruebas de punta a punta, grabar una demo en vídeo por si falla algo en la defensa.

### Semana 16 — Colchón y memoria
Termina la memoria con diagramas, decisiones descartadas, limitaciones y líneas futuras.

---

## PARTE 5 — Errores típicos (para que los evites)

* **Empezar por el 3D bonito.** Empieza por la fórmula y el flujo de datos; el 3D encaja después gracias al fallback.
* **Crear más piezas "porque queda realista".** Mantén 6–7.
* **Dejar CI/CD y AWS para el final.** Por eso el plan los mete desde la semana 3 y la 11.
* **Hacer cosas a mano en la consola de AWS.** Si lo creas a mano, anótalo y luego pásalo a Terraform.
* **Guardar secretos en Git.** Si un secreto llega a GitHub alguna vez, considéralo comprometido y cámbialo.
* **No probar la restauración del backup.**
* **Copiar código de la IA sin entenderlo.** En la defensa te preguntarán por la fórmula, las transacciones y la seguridad. Si algo no lo entiendes, pídele a la IA que te lo explique antes de seguir.
* **Prometer "0 €" sin revisar el Free Tier actual de tu cuenta.**

---

## PARTE 6 — Qué puedes decir en la defensa (resumen de valor)

1. Un **modelo de fatiga documentado y testeado**, con trazabilidad completa de cada cambio.
2. Una **API segura** (roles, validación, cookie httpOnly, transacciones).
3. Un **visor 3D resiliente** con degradación elegante (fallback).
4. Una **infraestructura reproducible** (Terraform), con **CI/CD** y despliegue sin claves permanentes (OIDC).
5. **Operación real**: HTTPS, backups probados, secretos gestionados, límites de recursos justificados.
6. **Criterio**: qué decidiste *no* hacer (microservicios, Grafana en una `t2.micro`, ML) y por qué.
