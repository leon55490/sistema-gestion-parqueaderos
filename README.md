# Sistema de Gestión y Reserva de Parqueaderos

API REST, paneles en tiempo real y arquitectura distribuida de microservicios para gestionar espacios, vehículos, tarifas, reservas, ingresos/salidas con cobro en talanquera y reportes diarios de un parqueadero.

Construido con **Node.js 24**, **Express 5**, **Prisma 7**, **PostgreSQL 16**, **Redis 7**, **Socket.IO** y **Docker Compose**.

- **Documentación interactiva Swagger / OpenAPI 3.0:** `http://localhost:3600/api-docs` *(JSON en `/api-docs.json`)*
- **Documentación publicada en Postman:** [Documentación Servicios REST](https://documenter.getpostman.com/view/10014372/2sBYHNVhYa)
- **Colección local lista para importar (69 peticiones):** [`docs/postman/Sistema_Gestion_Parqueaderos.postman_collection.json`](docs/postman/Sistema_Gestion_Parqueaderos.postman_collection.json)

---

## 🚀 Inicio rápido desde cero con Docker Compose (Prueba del Clon Limpio — Recomendado)

Para levantar todo el sistema en una máquina limpia **solo necesitas tener [Git](https://git-scm.com/) y [Docker Desktop](https://www.docker.com/products/docker-desktop/) abierto**. No necesitas instalar Node.js, PostgreSQL ni Redis en tu computador.

Ejecuta todos estos comandos en **una sola terminal** (PowerShell, Git Bash o Linux/macOS):

### 1. Clonar el repositorio y entrar a la carpeta

```bash
git clone https://github.com/leon55490/sistema-gestion-parqueaderos.git
cd sistema-gestion-parqueaderos
```

### 2. Crear los 4 archivos `.env` a partir de sus plantillas

Cada servicio tiene su propio `.env.example` ya configurado con valores funcionales por defecto (`JWT_SECRET` y el `TOKEN_INTERNO` compartido entre servicios) para que el sistema arranque sin necesidad de editar nada manualmente:

```bash
cp .env.example .env
cp servicios/notificaciones/.env.example servicios/notificaciones/.env
cp servicios/pagos/.env.example servicios/pagos/.env
cp servicios/gateway/.env.example servicios/gateway/.env
```

> **Opcional (vista previa de correos en Ethereal):** Si deseas usar tu propia cuenta en [Ethereal Email](https://ethereal.email/), pon tus credenciales `SMTP_USER` y `SMTP_PASS` en `servicios/notificaciones/.env`. Si lo dejas con los valores de ejemplo, el servicio crea automáticamente una cuenta de prueba en Ethereal e imprime los enlaces de vista previa en `docker compose logs notificaciones` (sin bloquear reservas ni salidas).

### 3. Construir las imágenes y levantar todos los contenedores

```bash
docker compose up --build -d
```

- Se levantan **6 contenedores** en una red interna aislada: `db` (PostgreSQL 16), `cache` (Redis 7), `core` (`:3601`), `notificaciones` (`:3602`), `pagos` (`:3603`) y `gateway` (`:3600`).
- **Únicamente `gateway` expone puertos al computador (`3600:3600`)**.
- Al arrancar, `core` espera a que PostgreSQL esté `healthy` y aplica automáticamente todas las migraciones (`npx prisma migrate deploy`), y `gateway` espera a que `core` responda sano en `/salud`.

### 4. Sembrar los datos iniciales de prueba (Seed)

La primera vez el volumen `datos_pg` nace vacío. Carga los usuarios, espacios, tarifas y vehículos iniciales con:

```bash
docker compose exec core npx prisma db seed
```

### 5. Verificar que todo el sistema esté arriba

```bash
docker compose ps
curl.exe -s http://localhost:3600/salud
```
*(En Linux/macOS usa `curl -s http://localhost:3600/salud`).* Debes recibir `{"gateway":"ok","servicios":{"core":"ok","notificaciones":"ok","pagos":"ok"}}`.

### Accesos públicos y credenciales de prueba

| Recurso | URL / Archivo | Descripción |
| --- | --- | --- |
| **API Gateway (Base URL)** | `http://localhost:3600` | Única puerta pública para REST, archivos y WebSockets |
| **Swagger UI (OpenAPI 3.0)** | `http://localhost:3600/api-docs` | Documentación interactiva ("Try it out") con soporte Bearer JWT |
| **Salud distribuida** | `http://localhost:3600/salud` | Estado en vivo de `gateway`, `core`, `notificaciones` y `pagos` |
| **Panel Cliente en vivo** | `http://localhost:3600/cliente.html` | Consultar/recibir estados de mis reservas y avisar a cabina |
| **Panel Operador / Admin** | `http://localhost:3600/admin.html` | Mapa en tiempo real de celdas, ingresos, salidas y reservas |
| **Colección de Postman** | `docs/postman/Sistema_Gestion_Parqueaderos.postman_collection.json` | Apunta a `http://localhost:3600` sin cambios |

| Rol | Nombre | Correo | Contraseña |
| --- | --- | --- | --- |
| `administrador` | Administrador Principal | `admin@parqueadero.com` | `admin123` |
| `cliente` | Carlos Pérez | `carlos@cliente.com` | `cliente123` |
| `cliente` | María Gómez | `maria@cliente.com` | `cliente123` |

### Comandos útiles de operación con Docker Compose

```bash
docker compose logs -f            # Ver logs en tiempo real de todos los servicios (Ctrl+C para salir)
docker compose logs -f core       # Ver logs solo del core (migraciones, Redis, peticiones)
docker compose down               # Apagar contenedores conservando datos (datos_pg y fotos_placas)
docker compose down -v            # Apagar contenedores y BORRAR volúmenes (base limpia desde cero)
```

---

## 🛠️ Modo desarrollo local sin Docker Compose (Alternativo)

Si prefieres ejecutar los cuatro procesos Node directamente en tu máquina con `nodemon` (asegúrate primero de apagar Compose con `docker compose down` para liberar el puerto `3600`):

1. **Inicia PostgreSQL (`:5433`) y Redis (`:6379`) localmente** (o apunta `DATABASE_URL` en `.env` a Supabase):
   ```bash
   docker run --name parqueaderos-db -e POSTGRES_USER=parqueaderos -e POSTGRES_PASSWORD=secreto123 -e POSTGRES_DB=parqueaderos -p 5433:5432 -d postgres:16
   docker run --name parqueaderos-redis -p 6379:6379 -d redis:7-alpine
   ```
2. **Instala dependencias, aplica migraciones y ejecuta el seed en la raíz**:
   ```bash
   npm install
   npx prisma migrate deploy
   npx prisma generate
   npx prisma db seed
   ```
3. **Levanta los 4 servicios en 4 terminales separadas** desde la raíz del proyecto *(en Windows PowerShell 5.1 ejecuta cada comando en su propia línea o sepáralos con `;` en lugar de `&&`)*:
   - **Terminal 1 — Core (`:3601`):** `npm run dev`
   - **Terminal 2 — Notificaciones (`:3602`):** `cd servicios/notificaciones; npm install; npm run dev`
   - **Terminal 3 — Pagos de Talanquera (`:3603`):** `cd servicios/pagos; npm install; npm run dev`
   - **Terminal 4 — API Gateway (`:3600`):** `cd servicios/gateway; npm install; npm run dev`
4. **Scripts de prueba de concurrencia y rollback** (contra el Gateway en `:3600`):
   ```bash
   node experimentos/rollback-reserva.mjs
   node experimentos/carrera-reservas.mjs
   ```

---

## ⚙️ Variables de Entorno

Ningún archivo `.env` se versiona en Git (están excluidos en [`.gitignore`](.gitignore)); el repositorio incluye únicamente las plantillas `.env.example` sin secretos reales:

- Raíz (Core): [`.env.example`](.env.example)
- Microservicio de Notificaciones: [`servicios/notificaciones/.env.example`](servicios/notificaciones/.env.example)
- Microservicio de Pagos: [`servicios/pagos/.env.example`](servicios/pagos/.env.example)
- API Gateway: [`servicios/gateway/.env.example`](servicios/gateway/.env.example)

| Servicio / Archivo | Variable | Requerida | Ejemplo / Valor por defecto | Propósito |
| --- | --- | :---: | --- | --- |
| **Core** (`.env`) | `DATABASE_URL` | ✅ | `postgresql://parqueaderos:secreto123@localhost:5433/parqueaderos` | Cadena de conexión a PostgreSQL (en Docker Compose apunta a `@db:5432`) |
| **Core** (`.env`) | `PORT` | Opcional | `3601` | Puerto HTTP/WebSocket interno donde escucha Express + Socket.IO |
| **Core** (`.env`) | `JWT_SECRET` | ✅ | *(cadena aleatoria larga ≥ 32 caracteres)* | Secreto para firmar y verificar tokens JWT en REST y Socket.IO |
| **Core** (`.env`) | `JWT_EXPIRA` | Opcional | `4h` | Tiempo de vida de cada token JWT emitido al iniciar sesión |
| **Core** (`.env`) | `TOKEN_INTERNO` | ✅ | *(secreto compartido entre servicios)* | Header `x-servicio-token` para autenticar llamadas internas del Core a `notificaciones` y `pagos` |
| **Core** (`.env`) | `NOTIFICACIONES_URL` | Opcional | `http://localhost:3602` | URL interna del microservicio de notificaciones (`http://notificaciones:3602` en Compose) |
| **Core** (`.env`) | `PAGOS_URL` | Opcional | `http://localhost:3603` | URL interna del microservicio de pagos (`http://pagos:3603` en Compose) |
| **Core** (`.env`) | `REDIS_URL` | Opcional | `redis://localhost:6379` | Conexión a Redis para cachear `recaudo-dia` (`redis://cache:6379` en Compose; degrada a Postgres si no está) |
| **Core** (`.env`) | `TASAS_API_URL` | Opcional | `https://open.er-api.com/v6/latest/USD` | Endpoint externo de tasas de cambio USD → COP (timeout de `3 s`) |
| **Core** (`.env`) | `MANTENIMIENTO` | Opcional | `false` | Si es `"true"`, bloquea temporalmente la API con `503 En mantenimiento` (excepto `/salud` y `/api-docs`) |
| **Core** (`.env`) | `ORIGENES_PERMITIDOS` | Opcional | `http://localhost:3600,http://localhost:3601,http://localhost:5173` | Lista blanca estricta de orígenes permitidos en CORS para Express y Socket.IO |
| **Core** (`.env`) | `PUBLIC_URL` | Opcional | `https://tu-dominio.com` | URL pública HTTPS de producción para mostrarla en la lista de servidores de Swagger (`/api-docs`) |
| **Notificaciones** (`servicios/notificaciones/.env`) | `PORT` | Opcional | `3602` | Puerto interno del microservicio de correos |
| **Notificaciones** (`servicios/notificaciones/.env`) | `TOKEN_INTERNO` | ✅ | *(mismo valor que en Core)* | Rechaza con `401` cualquier petición sin `x-servicio-token` válido |
| **Notificaciones** (`servicios/notificaciones/.env`) | `SMTP_HOST` / `SMTP_PORT` | Opcional | `smtp.ethereal.email` / `587` | Servidor y puerto SMTP para envío de confirmaciones y recibos |
| **Notificaciones** (`servicios/notificaciones/.env`) | `SMTP_USER` / `SMTP_PASS` | Opcional | *(auto-provisionado en Ethereal)* | Credenciales SMTP; si se dejan los valores de ejemplo, crea cuenta de prueba automáticamente |
| **Pagos** (`servicios/pagos/.env`) | `PORT` | Opcional | `3603` | Puerto interno de la pasarela de pagos de talanquera |
| **Pagos** (`servicios/pagos/.env`) | `TOKEN_INTERNO` | ✅ | *(mismo valor que en Core)* | Solo el Core autenticado puede ordenar cobros o reembolsos |
| **Pagos** (`servicios/pagos/.env`) | `LATENCIA_MS` | Opcional | `300` | Latencia simulada de autorización bancaria en milisegundos |
| **Pagos** (`servicios/pagos/.env`) | `TOPE_TALANQUERA` | Opcional | `150000` | Monto máximo en COP aprobado en salida automática (`> 150000` responde `402`) |
| **Gateway** (`servicios/gateway/.env`) | `PORT` | Opcional | `3600` | Único puerto público expuesto al exterior |
| **Gateway** (`servicios/gateway/.env`) | `CORE_URL` | Opcional | `http://localhost:3601` | Destino del proxy para `/api`, `/api-docs`, `/socket.io`, `/imagenes` y paneles |
| **Gateway** (`servicios/gateway/.env`) | `NOTIFICACIONES_URL` / `PAGOS_URL` | Opcional | `http://localhost:3602` / `:3603` | Usadas únicamente por `GET /salud` del Gateway para verificar salud distribuida |
| **Gateway** (`servicios/gateway/.env`) | `ORIGENES_PERMITIDOS` | Opcional | `http://localhost:3600,http://localhost:3601,http://localhost:5173` | Lista blanca estricta de orígenes permitidos en CORS en la frontera pública |
| **Gateway** (`servicios/gateway/.env`) | `TRUST_PROXY` | Opcional | `1` *(solo detrás de balanceador TLS)* | Si es `"1"` en Render/Railway, cuenta la IP real del cliente a 1 salto controlado |

---

## 📋 Estado Actual del Proyecto

| Módulo / Funcionalidad | Estado | Detalle de Implementación |
| --- | --- | --- |
| **Base de Datos y Esquema Prisma** | ✅ Implementado | 7 modelos en `prisma/schema.prisma` y 5 migraciones SQL versionadas en `prisma/migrations/`. |
| **Seed Idempotente (`upsert`)** | ✅ Implementado | `prisma/seed.js` carga 3 usuarios, 6 espacios, 3 tarifas y 3 vehículos usando `upsert` (`ON CONFLICT DO UPDATE`). |
| **Autenticación JWT y Bcrypt (`/api/auth`)** | ✅ Implementado | Contraseñas hasheadas con `bcrypt`, tokens firmados con `jsonwebtoken` y middlewares `autenticar` y `permitirRoles`. |
| **Usuarios, Espacios, Tarifas y Vehículos** | ✅ Implementado | CRUD completo en todas las entidades, filtros, paginación, `/api/vehiculos/mios`, control de propiedad y `select` público sin `password`. |
| **Reservas Transaccionales (`/api/reservas`)** | ✅ Implementado | Creación con `prisma.$transaction`, bloqueo atómico (`updateMany`), edición/cancelación por dueño en estado `activa` y paginación con `Promise.all`. |
| **Servicios Externos (Ethereal, Multer y API USD)** | ✅ Implementado | Correos asíncronos tras el commit con `.catch()`, fotos de placa con `multer` (`415`/`413`/`400`) y tasas USD con degradación elegante (`3 s`). |
| **Tiempo Real con Socket.IO** | ✅ Implementado | Handshake autenticado con JWT, salas privadas `usuario:<id>` y `operadores` (nunca `io.emit` global) y paneles `cliente.html` / `admin.html`. |
| **Microservicios y API Gateway (Semana 11)** | ✅ Implementado | `gateway` (`:3600`), `core` (`:3601`), `notificaciones` (`:3602`) y `pagos` (`:3603`) con `x-servicio-token`, timeouts, `/salud` y compensación Saga. |
| **Docker Compose + Caché Redis (Semana 12)** | ✅ Implementado | `Dockerfile` por servicio, `docker-compose.yml` exponiendo solo `:3600`, volúmenes `datos_pg`/`fotos_placas` y reporte en Redis con invalidación automática. |
| **Hardening de Seguridad OWASP (Semana 14)** | ✅ Implementado | `helmet`, `cors` con lista blanca (`ORIGENES_PERMITIDOS` en Express y Socket.IO), `express-rate-limit` en Gateway (`300/min` global y `10/15min` en login) y `.escape()` contra XSS. |
| **Documentación OpenAPI / Swagger y Postman** | ✅ Implementado | Swagger UI interactivo en `/api-docs` (`/api-docs.json`) y colección Postman actualizada (69 peticiones en `docs/postman/`). |

---

## 🐳 Dockerización, Docker Compose y Caché con Redis (Semana 12)

### Arquitectura en Docker Compose

```text
┌─ Red interna de Docker Compose (cada contenedor se llama por su nombre) ─────┐
│                                                                              │
│  db:5432 (PostgreSQL 16) ◄─── core:3601 ───► cache:6379 (Redis 7)            │
│           │                    │  ▲                                          │
│      [datos_pg]    [fotos_placas] │ HTTP + WebSocket (101 Upgrade)           │
│                                ▼  │                                          │
│  notificaciones:3602 ◄─────── gateway:3600 ────────► localhost:3600          │
│  pagos:3603          ◄─────── (proxy / salud)        (ÚNICA puerta pública)  │
└──────────────────────────────────────────────────────────────────────────────┘
```

- **Un `Dockerfile` y `.dockerignore` por servicio:** El `core` usa `node:24-alpine`, instala primero `package.json`, `package-lock.json`, `prisma.config.js` y `prisma/` para aprovechar la caché de capas de Docker, y al iniciar corre `npx prisma migrate deploy && node src/server.js`. Los servicios `gateway`, `notificaciones` y `pagos` usan `npm ci --omit=dev` sin Prisma.
- **Aislamiento de red (`solo el gateway con ports`):** Ni `db`, ni `cache`, ni `core`, ni `notificaciones`, ni `pagos` publican puertos en el host; todo el tráfico externo (REST, subida `multipart/form-data` de fotos de placa, archivos estáticos y WebSockets de Socket.IO) entra exclusivamente por `gateway` en `3600:3600`.
- **Persistencia y zona horaria:** Los datos relacionales persisten en el volumen `datos_pg`, las fotos de placas en `fotos_placas`, y `core` define `TZ=America/Bogota` para que los cortes diarios de reservas y recaudo coincidan con la hora local de Colombia.

### Extra: Reporte cacheado en Redis e invalidación honesta (`GET /api/reportes/recaudo-dia`)

El endpoint `GET /api/reportes/recaudo-dia` (exclusivo para `administrador`, implementado en [`src/services/reporte.service.js`](src/services/reporte.service.js) y [`src/cache.js`](src/cache.js)) ejecuta la consulta más costosa del dominio consolidando **4 agregaciones/agrupaciones en paralelo** sobre PostgreSQL:
1. Suma total recaudada (`_sum.costo_total`) y cantidad de salidas completadas del día en `entrada_salida`.
2. Conteo de reservas creadas hoy agrupadas por `estado`.
3. Estado actual de ocupación del parqueadero agrupado por celda (`libre`, `ocupado`, `reservado`, `mantenimiento`).
4. Uso y valor reservado del día agrupado por cada espacio físico (`reserva_espacio`).

**Cómo funciona la caché y su invalidación (Reto 2):**
- **Lectura (`TTL 60 s`):** Se consulta primero la clave `recaudo:YYYY-MM-DD` en Redis. Si existe, responde de inmediato desde memoria con `"origen": "cache"` sin tocar PostgreSQL. Si no existe, calcula el reporte en PostgreSQL, lo guarda 60 segundos en Redis y responde con `"origen": "postgres"`.
- **Invalidación inmediata al cambiar datos:** Después del `COMMIT` en [`src/services/reserva.service.js`](src/services/reserva.service.js) (crear reserva, registrar ingreso con foto de placa, registrar salida con cobro o cambiar estado/cancelar) y en [`src/services/espacio.service.js`](src/services/espacio.service.js) (crear, editar o eliminar celdas), el core ejecuta `borrar(claveRecaudoHoy())` para que el operador jamás vea cifras obsoletas.
- **Degradación elegante:** Si el contenedor `cache` (Redis) se apaga o falla, [`src/cache.js`](src/cache.js) captura el error sin bloquear el arranque ni lanzar `500`, y el endpoint sigue respondiendo normalmente desde PostgreSQL (`"origen": "postgres"`).

### Comparación PostgreSQL vs. Redis

1. **¿Qué no tiene Redis que sí tiene PostgreSQL?**
   Redis no tiene tablas relacionales, llaves foráneas (`FOREIGN KEY`), `JOIN`, restricciones de integridad ni transacciones relacionales complejas entre múltiples entidades: opera en RAM como almacén `clave → valor` ultrarrápido con expiración automática (`TTL`).
2. **Si borras o apagas el contenedor `cache` (Redis), ¿pierdes datos del parqueadero?**
   **No.** En Redis solo vive una copia temporal derivada del resumen diario (`recaudo:YYYY-MM-DD` por 60 segundos). Si se borra, `core` recalcula el reporte desde PostgreSQL sin perder reservas, vehículos ni cobros.
3. **¿Y si borras el volumen `datos_pg` (`docker compose down -v`)?**
   **Sí.** En `datos_pg` reside la fuente de verdad (usuarios, vehículos, espacios, tarifas, reservas y comprobantes `pago_ref`). Al borrar el volumen, `prisma migrate deploy` recrea la estructura vacía pero todos los registros históricos desaparecen.

---

## 🧩 Arquitectura de Microservicios y API Gateway (Semana 11)

El sistema divide sus **límites de contexto (*bounded contexts*)** manteniendo en el **Core** lo que requiere atomicidad transaccional en PostgreSQL y extrayendo en `servicios/` los contextos con credenciales y ciclo de vida independientes (`notificaciones` y `pagos`), detrás del **API Gateway** en `:3600`.

### Diagrama de Puertos y Comunicación entre Servicios

```mermaid
flowchart TD
    Cliente["Navegador / Postman / Paneles en vivo"] -->|"HTTP + WebSocket (101 Upgrade)"| GW["API Gateway (:3600)<br/>servicios/gateway"]
    GW -->|"Proxy /api, /socket.io, /imagenes,<br/>/cliente.html, /admin.html"| Core["Core Parqueaderos (:3601)<br/>Express + Socket.IO + Multer"]
    GW -.->|"GET /salud (Promise.allSettled 2s)"| Core
    GW -.->|"GET /salud"| Notif["Microservicio Notificaciones (:3602)<br/>servicios/notificaciones"]
    GW -.->|"GET /salud"| Pagos["Microservicio Pagos Talanquera (:3603)<br/>servicios/pagos"]
    Core -->|"Prisma 7 ($transaction)"| DB[("PostgreSQL 16 (db:5432)")]
    Core <-->|"Caché TTL 60s + invalidación"| Redis[("Redis 7 (cache:6379)")]
    Core -->|"HTTP POST + x-servicio-token<br/>(asíncrono 202, timeout 3s, .catch)"| Notif
    Core -->|"HTTP POST + x-servicio-token<br/>(síncrono await, timeout 5s + Saga)"| Pagos
    Notif -->|"SMTP :587"| Ethereal["Ethereal Email"]
    Core -->|"HTTPS GET (timeout 3s)"| Tasas["API Tasas USD (open.er-api.com)"]
```

### ¿Si este servicio se cae, la operación principal se cancela o sigue?

| Servicio | Puerto | Comunicación | ¿Si se cae, la operación principal se cancela o sigue? |
| --- | :---: | --- | --- |
| **API Gateway** (`servicios/gateway`) | `3600` | Única puerta pública (`http-proxy-middleware` sin `express.json()` + `servidor.on('upgrade')`) | **Se bloquea el acceso externo.** Ningún cliente alcanza al sistema; las rutas internas (`/notificaciones/*`, `/pagos/*`) responden `404` desde afuera. |
| **Core** (`src/`) | `3601` | Lógica transaccional (`reservas`, `espacios`, `vehiculos`, `usuarios`, `reportes`), Multer y Socket.IO | **Se cancela toda operación** (`GET /salud` marca `"core": "caido"` con `503` si el proceso o PostgreSQL no responden). |
| **Redis** (`cache`) | `6379` | Caché clave → valor de `GET /api/reportes/recaudo-dia` | **La operación SIGUE (`200`).** `src/cache.js` degrada con elegancia y el reporte consulta directo a PostgreSQL. |
| **Notificaciones** (`servicios/notificaciones`) | `3602` | `POST /notificaciones/recibo-salida` y `/confirmacion-reserva` (`x-servicio-token`, `202 Accepted`, timeout 3 s) | **La operación principal SIGUE (`201` / `200`).** Ni reservar un espacio ni salir del parqueadero fallan porque SMTP esté caído o lento: el `.catch()` registra el aviso y el recibo queda respaldado en BD. |
| **Pagos de Salida** (`servicios/pagos`) | `3603` | `POST /pagos/cobrar` (tope automático `$150.000 COP`) y `POST /pagos/reembolsar` (`x-servicio-token`, timeout 5 s) | **La salida electrónica SE CANCELA (`503` / `402`) y la talanquera automática NO se abre.** *(Ver decisión de negocio abajo).* |

#### Decisión de Negocio en Parqueaderos: «Sin pagos, ¿se abre la talanquera?»

> **Decisión adoptada: En el canal electrónico automático (`POST /api/reservas/:id/salida`), sin pago confirmado NO se abre la talanquera automática ni se cierra la reserva en base de datos.**
>
> 1. **Si `pagos` está caído o supera el timeout de 5 s (`503 Service Unavailable`)**: El core detiene la operación **antes** de tocar PostgreSQL, conserva la reserva en estado `en_curso` (espacio `ocupado`) y responde `503` indicando al conductor que pase por **caja manual / contingencia con el operador en portería**.
> 2. **Si `pagos` está activo pero rechaza el monto (`402 Payment Required`, ej. estadía `> $150.000 COP`)**: La talanquera tampoco se abre; se responde `402` informando el motivo para pago presencial en caja principal.
> 3. **Compensación Saga (`POST /pagos/reembolsar`)**: Si `pagos` aprueba el cobro (`tx-parq-...`) pero enseguida falla la transacción en PostgreSQL (ej. `409 Conflict` porque otro operador ya procesó esa salida), el `.catch()` de `$transaction` ordena automáticamente el reembolso al microservicio de pagos.

---

## 🗄️ Modelo de Base de Datos y Relaciones (1:1, 1:N y N:M)

El esquema relacional en PostgreSQL está definido en [`prisma/schema.prisma`](prisma/schema.prisma) y versionado en [`prisma/migrations/`](prisma/migrations/).

### 1. Relaciones `1:N` (Uno a Muchos)

- **`USUARIO` (1) ──< `RESERVA` (N)**: Vive en la tabla `reservas` mediante la llave foránea `usuario_id` → `usuarios(id)`.
- **`VEHICULO` (1) ──< `RESERVA` (N)**: Vive en la tabla `reservas` mediante `vehiculo_id` → `vehiculos(id)`.
- **`USUARIO` (1) ──< `VEHICULO` (N)**: Vive en la tabla `vehiculos` mediante `usuario_id` → `usuarios(id)`.

### 2. Relación `N:M` (Muchos a Muchos con Tabla Intermedia Explícita)

- **`RESERVA` (N) >──< `ESPACIO` (M)** *(y `TARIFA`)* a través de **`RESERVA_ESPACIO`**:
  Además de enlazar la reserva con el espacio, guarda `tarifa_id`, el **precio congelado** (`precio_aplicado` en pesos enteros) y `fecha_reserva`. Si mañana cambia la tarifa general, las reservas históricas conservan su `precio_aplicado` intacto.

### 3. Relación de Acceso Físico

- **`RESERVA` ── `ENTRADA_SALIDA`**: Registra `fecha_entrada`, `fecha_salida`, `costo_total`, `foto_placa_url` y el comprobante `pago_ref`.

---

## 🌱 Seed Idempotente (`prisma/seed.js`)

El archivo [`prisma/seed.js`](prisma/seed.js) puebla la base de datos con **3 usuarios, 6 espacios, 3 tarifas y 3 vehículos** usando `upsert` sobre campos `@unique` (`usuarios.correo`, `espacios.numero`, `tarifas.tipo_vehiculo` y `vehiculos.placa`), por lo que puede ejecutarse múltiples veces sin duplicar filas:

- **Espacios iniciales:** `A-01` (`carro`, `libre`), `A-02` (`carro`, `ocupado`), `A-03` (`carro`, `reservado`), `M-01` (`moto`, `libre`), `M-02` (`moto`, `libre`), `B-01` (`bicicleta`, `libre`).
- **Tarifas y vehículos iniciales:**
  - `carro`: `$4.000/h` · `$25.000/día` — `ABC-123` (Mazda 3 Rojo, de Carlos)
  - `moto`: `$2.000/h` · `$12.000/día` — `XYZ-98D` (Yamaha FZ Negro, de Carlos)
  - `bicicleta`: `$1.000/h` · `$5.000/día` — `BICI-01` (GW Hyena Azul, de María)

---

## ⚡ Transacciones (`$transaction`), Concurrencia y Paginación

1. **Atomicidad y Rollback (`crearReserva` en [`src/services/reserva.service.js`](src/services/reserva.service.js))**:
   Todas las validaciones, bloqueo de celdas y creación de `reservas` + `reserva_espacio` ocurren dentro de `prisma.$transaction`. Si una reserva pide varios espacios y alguno no está `libre`, se lanza `409 Conflict` y PostgreSQL revierte todos los cambios previos (`ROLLBACK`).
2. **Control de concurrencia sin condiciones de carrera**:
   La condición `estado: 'libre'` viaja dentro del `UPDATE` en SQL (`tx.espacios.updateMany({ where: { id: espacio.id, estado: 'libre' }, data: { estado: 'reservado' } })`). Ante 20 peticiones simultáneas sobre el mismo espacio, solo 1 obtiene `count = 1` (`201`) y las otras 19 reciben `409`.
3. **Lecturas seguras y paginación en paralelo**:
   - `usuarios` siempre usa `select` explícito para nunca exponer `password`.
   - `listarReservas` dispara `findMany` (`skip`/`take` + `include` anidado sin N+1) y `count` en paralelo mediante `Promise.all`.

---

## 🛡️ Seguridad y Protección de la API (Semana 14 — Hardening OWASP)

El diseño de seguridad del sistema aplica defensa en profundidad alineada con **OWASP Top 10** en cada capa (frontera del API Gateway, Core REST, PostgreSQL/Prisma, subida de archivos, WebSockets y secretos):

| Capa / Riesgo OWASP mitigado | Medida implementada en el proyecto | Archivos clave |
| --- | --- | --- |
| **Security Misconfiguration (`helmet`)** | `helmet()` activo tanto en el **API Gateway (`:3600`)** como en el **Core (`:3601`)**: oculta `X-Powered-By`, activa `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN` y `Content-Security-Policy` restringida a `'self'` + WebSockets. | [`servicios/gateway/src/server.js`](servicios/gateway/src/server.js), [`src/app.js`](src/app.js) |
| **Security Misconfiguration (`CORS` estricto)** | Lista blanca explícita mediante `ORIGENES_PERMITIDOS` (nunca `'*'`) sincronizada en **Gateway**, **Core Express** y **Socket.IO** (`tiemporeal.js`), permitiendo solo `GET, POST, PUT, PATCH, DELETE` y headers `Content-Type, Authorization`. | [`servicios/gateway/src/server.js`](servicios/gateway/src/server.js), [`src/app.js`](src/app.js), [`src/tiemporeal.js`](src/tiemporeal.js) |
| **Identification & Auth Failures (`Rate Limiting` en Gateway)** | `express-rate-limit` configurado **en el API Gateway y NO en el Core** (sin `trust proxy` en el Core para que ningún atacante pueda falsificar `X-Forwarded-For`): limitador global de **300 req/min** por IP y limitador estricto en `/api/auth/login` de **10 intentos cada 15 min** (`429 Too Many Requests`). | [`servicios/gateway/src/server.js`](servicios/gateway/src/server.js) |
| **Injection & Stored XSS (`.escape()` + Prisma)** | Cero SQL concatenado (`0` usos de `$queryRawUnsafe` en `src/`). Sanitización `.escape()` + longitud máxima en todos los campos de texto libre (`nombre`, `numero`, `ubicacion`, `placa`, `marca`, `modelo`, `color`), escape HTML en `ping-operador` de Socket.IO y en `cliente.html`/`admin.html`, y tope `express.json({ limit: '100kb' })`. | [`src/routes/`](src/routes/), [`src/tiemporeal.js`](src/tiemporeal.js), [`public/`](public/) |
| **Cryptographic Failures (`bcrypt` + exclusión de `password`)** | Contraseñas hasheadas exclusivamente con **`bcrypt` (factor de costo 10)** y verificadas únicamente con `bcrypt.compare`; `POST /api/auth/login` devuelve el mismo `401 Credenciales inválidas` contra enumeración de correos. Todas las lecturas e `include` de usuarios usan `select: camposPublicos`. | [`src/services/usuario.service.js`](src/services/usuario.service.js), [`src/services/reserva.service.js`](src/services/reserva.service.js), [`src/services/vehiculo.service.js`](src/services/vehiculo.service.js) |
| **Broken Access Control (RBAC + BOLA/IDOR + Anti-Escalación)** | Separación `401` (`autenticar`) vs. `403` (`permitirRoles`). Identidad derivada siempre de `req.usuario.id` del JWT. `/api/auth/registro` fuerza `rol: 'cliente'`; `PUT`/`PATCH /api/usuarios/:id` bloquea con `403` cambios de rol por clientes; recursos ajenos (`/api/vehiculos/:id`, `/api/reservas/:id`) responden `404`. | [`src/middlewares/auth.js`](src/middlewares/auth.js), [`src/controllers/auth.controller.js`](src/controllers/auth.controller.js), [`src/services/`](src/services/) |
| **Subida segura de archivos (`Multer`)** | Autenticación, rol `administrador` y validación de `:id` antes de procesar el stream; lista blanca MIME (`JPG`/`PNG`/`WebP` → `415`), límite `2 MB` (`413`), renombrado con `crypto.randomUUID()` y eliminación automática (`fs.unlink`) de archivos huérfanos si la reserva no existe o ya finalizó. | [`src/middlewares/subirImagen.js`](src/middlewares/subirImagen.js), [`src/controllers/reserva.controller.js`](src/controllers/reserva.controller.js) |
| **Aislamiento de red, microservicios y secretos** | Solo `gateway` expone `:3600` en Docker Compose; `notificaciones` y `pagos` viven en red privada y exigen `x-servicio-token`; timeouts `AbortSignal.timeout` (`2s`/`3s`/`5s`); ningún `.env` en el historial de Git y errores `500` sin *stack traces*. | [`docker-compose.yml`](docker-compose.yml), [`src/middlewares/errores.js`](src/middlewares/errores.js), [`.gitignore`](.gitignore) |

### ✅ Checklist de Hardening (Evidencia Semana 14)

| # | Control | Estado | Verificado con / Evidencia en Parqueaderos |
| :---: | --- | :---: | --- |
| **1** | Sin SQL concatenado (solo Prisma / `$queryRaw` etiquetado) | ✅ | Búsqueda en `src/` y `servicios/`: `0` resultados de `$queryRawUnsafe` / `$executeRawUnsafe`; único SQL crudo es ``prisma.$queryRaw`SELECT 1` `` en `/salud`. |
| **2** | Validación + `.escape()` en todo campo de texto | ✅ | Petición con `<script>alert(1)</script>` en `nombre`, `numero`, `ubicacion`, `placa`, `marca`, `modelo` y `color`: se almacena neutralizado como `&lt;script&gt;alert(1)&lt;&#x2F;script&gt;`. |
| **3** | CORS con lista blanca (Express y Socket.IO) | ✅ | Variable `ORIGENES_PERMITIDOS` en Gateway, Core y `tiemporeal.js`: `Origin: https://sitio-atacante.com` omite `Access-Control-Allow-Origin` (bloqueado por el navegador); origen permitido responde `200`. |
| **4** | `helmet` activo | ✅ | `curl -I http://localhost:3600/`: desapareció `X-Powered-By` y están activos `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN` y `Content-Security-Policy`. |
| **5** | Rate limit global + estricto en login (en el Gateway) | ✅ | Bucle de 12 intentos fallidos a `POST http://localhost:3600/api/auth/login`: intentos `1–10` responden `401` (con headers `RateLimit-*`) e intentos `11–12` responden **`429 Too Many Requests`**. |
| **6** | `passwordHash` jamás en respuestas | ✅ | Revisión de `/api/auth/*`, `/api/usuarios*`, `/api/vehiculos*` y `/api/reservas*`: todos usan `select: camposPublicos` y `formatearUsuario` excluye `password`. |
| **7** | `401` vs `403` correctos en toda la política de acceso | ✅ | Verificado en las 42 operaciones (y 69 peticiones de la colección Postman): sin/mal token → `401`; token de `cliente` en ruta de `administrador` o intento de cambiar `rol` → `403`. |
| **8** | Secretos solo en `.env` / variables de entorno | ✅ | `git ls-files` y `git log --all` confirman `0` archivos `.env` en el repositorio, 4 plantillas `.env.example` limpias y `0` claves quemadas en `src/` ni `servicios/`. |
| **9** | "Mis recursos" filtrados por `req.usuario.id` | ✅ | Con el JWT de Carlos (`id: 2`), `/api/vehiculos/mios` y `/api/reservas/mias` solo devuelven sus registros, `GET /api/vehiculos/3` (de María) responde `404` y `GET /api/usuarios/1` responde `403`. |

#### Comandos rápidos para reproducir la evidencia del Hardening (con el sistema arriba en `:3600`)

```bash
# 1. Verificar cabeceras de Helmet (sin X-Powered-By, con nosniff y HSTS)
curl.exe -I -s http://localhost:3600/

# 2. Verificar CORS: origen no autorizado vs. origen en lista blanca
curl.exe -I -s -H "Origin: https://sitio-atacante.com" http://localhost:3600/api/espacios
curl.exe -I -s -H "Origin: http://localhost:5173" http://localhost:3600/api/espacios

# 3. Verificar freno de fuerza bruta en login (intentos 1-10 -> 401 | intentos 11-12 -> 429)
for i in $(seq 1 12); do
  curl -s -o /dev/null -w "intento $i: %{http_code}\n" \
    -X POST http://localhost:3600/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"correo": "x@x.co", "password": "mala"}'
done
```

---

## 🔐 Política de Acceso (Endpoint × Rol)

> **Regla de Oro de Identidad:** La identidad nunca se toma del body; siempre se deriva del JWT verificado (`req.usuario.id`). En recursos ajenos (`/api/reservas/:id`, `/api/vehiculos/:id`), a un `cliente` que no es dueño se le responde `404` para no revelar su existencia.

| Método y Ruta | `Público` | `cliente` | `administrador` | Regla / Observación |
| --- | :---: | :---: | :---: | --- |
| `GET /`, `GET /salud`, `GET /api-docs` y `/api-docs.json` | ✅ | ✅ | ✅ | Metadatos, salud distribuida y documentación interactiva OpenAPI 3.0 |
| `POST /api/auth/registro` | ✅ | ✅ | ✅ | Crea cuenta con hash `bcrypt` y rol fijo `cliente` (ignora `rol` en body) |
| `POST /api/auth/login` | ✅ | ✅ | ✅ | Verifica credenciales con `bcrypt` y emite JWT firmado (`4h`) |
| `GET /api/auth/perfil` / `POST /api/auth/logout` | ❌ (`401`) | ✅ | ✅ | Perfil propio derivado del JWT y cierre de sesión |
| `GET` y `POST /api/usuarios` | ❌ (`401`) | ❌ (`403`) | ✅ | Listado y creación administrativa de usuarios sin exponer `password` |
| `GET /api/usuarios/:id` | ❌ (`401`) | ✅ *(propio)* | ✅ *(todos)* | Si un `cliente` consulta otro `:id`, responde `403` |
| `PUT` y `PATCH /api/usuarios/:id` | ❌ (`401`) | ✅ *(propio)* | ✅ *(todos)* | `cliente` solo edita su perfil y recibe `403` si intenta cambiar `rol` |
| `DELETE /api/usuarios/:id` | ❌ (`401`) | ❌ (`403`) | ✅ | Impide auto-eliminación y valida que no tenga vehículos ni reservas (`409`) |
| `POST /api/vehiculos` y `GET /api/vehiculos/mios` | ❌ (`401`) | ✅ | ✅ | Vehículos asociados automáticamente a `req.usuario.id` |
| `GET`, `PUT`, `DELETE /api/vehiculos/:id` | ❌ (`401`) | ✅ *(dueño)* | ✅ *(todos)* | Verifica propiedad; responde `404` si pertenece a otro cliente |
| `GET /api/vehiculos` | ❌ (`401`) | ❌ (`403`) | ✅ | Listado global paginado y filtrable de vehículos |
| `GET /api/espacios` y `GET /api/espacios/:id` | ✅ | ✅ | ✅ | Catálogo público de espacios (`?estado=...&tipo=...`) |
| `GET /api/espacios/tarifas-usd` y `/:id/tarifa-usd` | ✅ | ✅ | ✅ | Tarifas en COP y USD con timeout de `3 s` y degradación elegante |
| `POST`, `PUT`, `DELETE /api/espacios...` | ❌ (`401`) | ❌ (`403`) | ✅ | Gestión administrativa de celdas e invalidación de caché Redis |
| `GET /api/tarifas` y `GET /api/tarifas/:id` | ✅ | ✅ | ✅ | Consulta pública de tarifas vigentes por tipo de vehículo (`?tipo=...`) |
| `POST`, `PUT`, `DELETE /api/tarifas...` | ❌ (`401`) | ❌ (`403`) | ✅ | CRUD de tarifas en pesos enteros (protege tarifas usadas en reservas `409`) |
| `POST /api/reservas` | ❌ (`401`) | ✅ | ✅ | Reserva transaccional atómica + correo asíncrono + Socket.IO + invalida caché |
| `GET /api/reservas/mias` | ❌ (`401`) | ✅ | ✅ | Filtra exclusivamente por `req.usuario.id` del JWT |
| `GET /api/reservas/:id` y `/:id/recibo-usd` | ❌ (`401`) | ✅ *(dueño)* | ✅ *(todas)* | Si no es dueño ni `administrador`, responde `404` |
| `PUT /api/reservas/:id` | ❌ (`401`) | ✅ *(dueño)* | ✅ *(todas)* | Permite editar `vehiculoId`/`fechas` únicamente si la reserva está `activa` |
| `PATCH /api/reservas/:id/cancelar` | ❌ (`401`) | ✅ *(dueño)* | ✅ *(todas)* | `cliente` dueño cancela solo si sigue `activa`; libera espacios e invalida caché |
| `GET /api/reservas` | ❌ (`401`) | ❌ (`403`) | ✅ | Listado global paginado de todas las reservas |
| `POST /api/reservas/:id/foto-placa` | ❌ (`401`) | ❌ (`403`) | ✅ | Registra ingreso y sube foto con Multer (`JPG`/`PNG`/`WebP`, máx. `2 MB`) |
| `POST /api/reservas/:id/salida` | ❌ (`401`) | ❌ (`403`) | ✅ | Cobra en `pagos` (+ Saga), libera celda, envía recibo, emite socket e invalida caché |
| `PATCH /api/reservas/:id/estado` | ❌ (`401`) | ❌ (`403`) | ✅ | Cambia estado operativo (`en_curso`, `completada`, `cancelada`) e invalida caché |
| `DELETE /api/reservas/:id` | ❌ (`401`) | ❌ (`403`) | ✅ | Elimina en transacción una reserva que ya esté en estado `cancelada` |
| `GET /api/reportes/recaudo-dia` | ❌ (`401`) | ❌ (`403`) | ✅ | Reporte consolidado del día cacheado `60 s` en Redis (`cache` / `postgres`) |

---

## 📡 Tiempo Real con Socket.IO (Semana 10)

En [`src/tiemporeal.js`](src/tiemporeal.js), Socket.IO valida el JWT en `io.use`, asigna salas en el servidor (`usuario:<id>` y `operadores`, jamás `io.emit` global) y emite siempre **después del commit**:

| Evento Socket.IO | Sala destino | Privacidad |
| --- | --- | --- |
| `vehiculo:saliendo` | `usuario:<id>` *(dueño)* y `operadores` | Protege placa, hora de salida y cobro frente a otros clientes. |
| `celda:libre` / `celda:estado` | `operadores` | Telemetría operativa exclusiva de cabina/portería. |
| `reserva:estado` | `usuario:<id>` *(dueño)* y `operadores` | Ningún otro cliente conoce reservas ni placas ajenas. |
| `reserva:nueva` | `operadores` | Aviso operativo inmediato al crear una reserva. |
| `mensaje-cliente` *(vía `ping-operador`)* | `operadores` | Consulta rápida del conductor a portería con remitente derivado del JWT. |

---

## 📐 Diagramas de Diseño

Los diagramas UML, ER y BPMN del dominio se encuentran en la carpeta `docs/`:

- **Casos de uso:** ![Diagrama de casos de uso](docs/DiagramaCasosDeUso.png)
- **Secuencia:** ![Diagrama de secuencia](docs/DiagramaDeSecuencia.png)
- **Clases:** ![Diagrama de clase](docs/DiagramasDeClase.png)
- **BPMN:** ![Diagrama BPMN](docs/DiagramaBPMN.png)
