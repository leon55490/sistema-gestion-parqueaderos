# Sistema de Gestión y Reserva de Parqueaderos

## Descripción del dominio

El sistema permite gestionar y reservar espacios de parqueaderos de manera organizada.
Los usuarios pueden registrar sus vehículos y consultar los espacios disponibles.
También pueden realizar, consultar y cancelar reservas para un espacio determinado.
Los administradores pueden gestionar espacios, tarifas, reservas y registrar las entradas y salidas de los vehículos.
El sistema busca evitar conflictos de reservas y calcular correctamente el costo del servicio según las tarifas establecidas.

---

## �xa� API REST (Express + Prisma 7 + Supabase)

El proyecto cuenta con una API REST desarrollada en Node.js (ES Modules) utilizando **Express 5**, estructurada bajo una arquitectura de tres capas, con persistencia en **PostgreSQL (Supabase)** a través de **Prisma 7**.

- **Documentación en Postman**: [Documentación Servicios REST](https://documenter.getpostman.com/view/10014372/2sBYHNVhYa)

### Estado Actual del Proyecto (Implementado vs. Próximos Módulos)

| Módulo / Funcionalidad | Estado | Detalle de Implementación |
| --- | --- | --- |
| **Base de Datos y Esquema Prisma** | �S& Implementado | 7 modelos en `prisma/schema.prisma`, migración SQL documentada en `prisma/migrations/` y restricciones `@unique` en Supabase. |
| **Seed Idempotente (`upsert`)** | �S& Implementado | `prisma/seed.js` carga usuarios, espacios, tarifas y vehículos usando `upsert` (`ON CONFLICT DO UPDATE`), ejecutable múltiples veces sin duplicar datos. |
| **Autenticación JWT y Bcrypt (`/api/auth`)** | �S& Implementado | Registro y login con contraseñas hasheadas con `bcrypt`, tokens firmados con `jsonwebtoken` (`JWT_SECRET`, `JWT_EXPIRA`) y middlewares `autenticar` y `permitirRoles`. |
| **Usuarios (`/api/usuarios`)** | �S& Implementado | Listado general y creación de usuarios (solo `administrador`) y consulta por ID (`Dueño o administrador`) usando `select` explícito para nunca exponer `password`. |
| **Espacios (`/api/espacios`)** | �S& Implementado | Lectura pública con filtros (`estado`, `tipo`); creación, edición y eliminación protegidas con `autenticar` + `permitirRoles('administrador')`. |
| **Vehículos (`/api/vehiculos`)** | �S& Implementado | CRUD completo con relación `usuario_id` (`USUARIO 1:N VEHICULO`), `/api/vehiculos/mios` desde JWT, filtros (`tipo`, `placa`, `usuarioId`), paginación y control de propiedad. |
| **Reservas Transaccionales (`/api/reservas`)** | �S& Implementado | Creación con `prisma.$transaction`, bloqueo atómico de espacios (`updateMany`), identidad derivada de `req.usuario.id` (nunca del body), `/api/reservas/mias` y paginación con `Promise.all`. |
| **Servicios Externos (Correo Ethereal, Multer y API Tasas USD)** | �S& Implementado | Recibo de salida con el valor cobrado y confirmación vía `nodemailer` + Ethereal después del commit y con `.catch()`, foto de la placa al ingresar con `multer` (`uploads/placas`, errores `415`/`413`/`400`), y tarifas en dólares para extranjeros con `open.er-api.com`, timeout de 3 s y degradación elegante. |
| **Tiempo Real con Socket.IO (`/cliente.html` y `/admin.html`)** | �S& Implementado | Autenticación JWT en el handshake (`io.use`), salas decididas en el servidor (`usuario:<id>` y `operadores`, nunca `io.emit`), eventos `celda:libre`, `vehiculo:saliendo` y `reserva:estado` después del commit, y paneles en `public/` que arrancan desde REST. |
| **Arquitectura de Microservicios y API Gateway (Semana 11)** | �S& Implementado | `gateway` (`:3600`), `core` (`:3601`), `notificaciones` (`:3602`) y `pagos` de salida (`:3603`), comunicados con `x-servicio-token` y timeouts, `/salud` distribuido (`Promise.allSettled`), upgrade WebSocket en el gateway y compensación Saga (`reembolsar`). |
| **Pruebas de Rollback, Concurrencia y Tercero Lento** | �S& Implementado | Scripts en `experimentos/rollback-reserva.mjs`, `experimentos/carrera-reservas.mjs` y `experimentos/tercero-lento.mjs`. |
| **CRUD independiente de Tarifas y Entradas/Salidas** | �xS En esquema BD | Tablas y relaciones ya creadas en Supabase y cargadas en el seed; pendientes de exponer sus propios endpoints CRUD dedicados. |

---

## �x️ Modelo de Base de Datos y Relaciones (1:1, 1:N y N:M)

El esquema relacional en PostgreSQL (Supabase) está definido en [`prisma/schema.prisma`](prisma/schema.prisma) y su traducción exacta a SQL se encuentra en [`prisma/migrations/20261022000000_esquema_parqueadero/migration.sql`](prisma/migrations/20261022000000_esquema_parqueadero/migration.sql).

### 1. Relaciones `1:N` (Uno a Muchos)

- **`USUARIO` (1) ����< `RESERVA` (N)**: Un usuario puede realizar muchas reservas, pero cada reserva pertenece a un único usuario.
  - **En Prisma**: En el modelo `usuarios` se declara `reservas reservas[]` y en `reservas` se declara `usuario_id BigInt?` junto con `usuarios @relation(fields: [usuario_id], references: [id])`.
  - **¿Dónde vive en el SQL?**: Vive en la tabla del lado **"Muchos" (`reservas`)** mediante la columna `usuario_id` y su restricción `FOREIGN KEY`:
    ```sql
    ALTER TABLE "reservas" ADD CONSTRAINT "reservas_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id");
    ```
- **`VEHICULO` (1) ����< `RESERVA` (N)**: Un vehículo puede estar asociado a múltiples reservas en distintas fechas, pero cada reserva se asocia a un vehículo específico.
  - **¿Dónde vive en el SQL?**: En la tabla `reservas` mediante la llave foránea `vehiculo_id` que apunta a `vehiculos(id)`.
- **`USUARIO` (1) ����< `VEHICULO` (N)**: Un usuario puede registrar varios vehículos a su nombre.
  - **¿Dónde vive en el SQL?**: En la tabla `vehiculos` mediante la llave foránea `usuario_id` que apunta a `usuarios(id)`.

### 2. Relación `N:M` (Muchos a Muchos con Tabla Intermedia Explícita)

- **`RESERVA` (N) >����< `ESPACIO` (M)** *(y `TARIFA`)* a través de **`RESERVA_ESPACIO`**:
  - **Por qué es `N:M`**: Una misma reserva puede incluir uno o varios espacios de parqueo, y un mismo espacio de parqueo puede ser reservado muchas veces a lo largo del tiempo en distintas reservas.
  - **Por qué usa tabla intermedia explícita (`reserva_espacio`)**: Además de enlazar la reserva con el espacio, la relación necesita guardar datos propios del momento en que se reservó: qué tarifa se aplicó (`tarifa_id`), el **precio congelado** (`precio_aplicado`) y la fecha de asignación (`fecha_reserva`). Si mañana sube el precio de la tarifa general, las reservas históricas conservan su `precio_aplicado` intacto.
  - **¿Dónde vive en el SQL?**: Vive en la tabla intermedia **`reserva_espacio`**, que descompone la relación `N:M` en relaciones `1:N` mediante tres llaves foráneas (`FOREIGN KEY`):
    ```sql
    ALTER TABLE "reserva_espacio" ADD CONSTRAINT "reserva_espacio_reserva_id_fkey"
        FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id");

    ALTER TABLE "reserva_espacio" ADD CONSTRAINT "reserva_espacio_espacio_id_fkey"
        FOREIGN KEY ("espacio_id") REFERENCES "espacios"("id");

    ALTER TABLE "reserva_espacio" ADD CONSTRAINT "reserva_espacio_tarifa_id_fkey"
        FOREIGN KEY ("tarifa_id") REFERENCES "tarifas"("id");
    ```

### 3. Relación `1:1` (Uno a Uno)

- **`RESERVA` (1) ���� (0..1) `ENTRADA_SALIDA`**:
  - Cada reserva registra su evento físico de ingreso y salida del vehículo en la tabla `entrada_salida` (`fecha_entrada`, `fecha_salida` y `costo_total`).
  - **¿Dónde vive en el SQL?**: En la tabla `entrada_salida` a través de la llave foránea `reserva_id` que referencia a `reservas(id)`.

---

## �xR� Seed Idempotente (`prisma/seed.js`)

El archivo [`prisma/seed.js`](prisma/seed.js) puebla la base de datos con los datos iniciales de prueba (**3 usuarios, 6 espacios, 3 tarifas y 3 vehículos**) y se puede ejecutar **muchas veces seguidas sin duplicar información**:

1. **Restricciones `@unique`**: Se definieron campos únicos sobre la clave natural de cada modelo (`usuarios.correo`, `espacios.numero`, `tarifas.tipo_vehiculo` y `vehiculos.placa`).
2. **Uso de `upsert`**: En lugar de usar `create` directo, cada registro se inserta con `prisma.<modelo>.upsert({ where, update, create })`:
   ```js
   await prisma.espacios.upsert({
     where: { numero: e.numero },
     update: { tipo: e.tipo, estado: e.estado, ubicacion: e.ubicacion },
     create: e,
   });
   ```
   En PostgreSQL esto se traduce en `INSERT INTO ... ON CONFLICT ("numero") DO UPDATE SET ...`: si el registro no existe lo crea, y si ya existe únicamente actualiza sus datos sin crear filas duplicadas.

### Datos cargados por `npx prisma db seed`

#### Usuarios de Prueba

| Rol             | Nombre                    | Correo                  | Contraseña   |
| --------------- | ------------------------- | ----------------------- | ------------ |
| `administrador` | Administrador Principal   | `admin@parqueadero.com` | `admin123`   |
| `cliente`       | Carlos Pérez              | `carlos@cliente.com`    | `cliente123` |
| `cliente`       | María Gómez               | `maria@cliente.com`     | `cliente123` |

> [!NOTE]
> Las contraseñas se almacenan hasheadas con **`bcrypt` (factor de costo 10)** y las sesiones utilizan **JSON Web Tokens (`JWT`)** firmados con `JWT_SECRET` y expiración `JWT_EXPIRA` (`4h` por defecto), llevando en su payload `{ sub: usuario.id, rol: usuario.rol }`.

#### Espacios Iniciales

| Número | Tipo        | Estado      | Ubicación         |
| ------ | ----------- | ----------- | ----------------- |
| `A-01` | `carro`     | `libre`     | Piso 1 - Norte    |
| `A-02` | `carro`     | `ocupado`   | Piso 1 - Norte    |
| `A-03` | `carro`     | `reservado` | Piso 1 - Sur      |
| `M-01` | `moto`      | `libre`     | Piso 1 - Este     |
| `M-02` | `moto`      | `libre`     | Piso 1 - Este     |
| `B-01` | `bicicleta` | `libre`     | Entrada Principal |

#### Tarifas y Vehículos Iniciales

| Tipo de Vehículo | Precio Hora | Precio Día | Vehículo de Prueba (Placa / Marca) |
| ---------------- | ----------- | ---------- | ---------------------------------- |
| `carro`          | `4000`      | `25000`    | `ABC-123` (Mazda 3 Rojo)           |
| `moto`           | `2000`      | `12000`    | `XYZ-98D` (Yamaha FZ Negro)        |
| `bicicleta`      | `1000`      | `5000`     | `BICI-01` (GW Hyena Azul)          |

---

## �x Transacciones (`$transaction`), Rollback, Concurrencia y Consultas Eficientes

### 1. Creación de Reserva con `$transaction` y Rollback Automático

En [`src/services/reserva.service.js`](src/services/reserva.service.js), la función `crearReserva` ejecuta todas las operaciones dentro de `prisma.$transaction(async (tx) => { ... })`:

1. Verifica que el `usuario` (y `vehículo`, si se indica) existan.
2. Por cada espacio solicitado en `items`:
   - Verifica que el espacio exista.
   - Cambia su estado de `'libre'` a `'reservado'`.
   - Consulta la tarifa vigente en la base de datos según el `tipo` de espacio (el precio jamás se toma del body del cliente) y calcula `precio_aplicado`.
3. Crea la fila en `reservas` y sus filas asociadas en `reserva_espacio` mediante una **escritura anidada** (`reserva_espacio: { create: itemsParaCrear }`).

**¿Qué pasa si algo falla a mitad de camino?**
Si una reserva solicita 2 espacios (ej. `A-01` que está `libre` y `A-02` que está `ocupado`), el primer espacio alcanza a cambiar a `'reservado'` dentro de la transacción, pero al intentar reservar `A-02` se lanza `throw conflicto(...)`. Prisma aborta la transacción y ejecuta un **`ROLLBACK` automático** en PostgreSQL: `A-01` vuelve exactamente a `'libre'` y no queda ninguna reserva huérfana.

- **Prueba automática de Rollback**:
  ```bash
  node experimentos/rollback-reserva.mjs
  ```

### 2. ¿Qué garantiza una transacción y qué no? (Reservas Simultáneas / Concurrencia)

- **Lo que SÍ garantiza `$transaction` por sí sola**: **Atomicidad (todo o nada)** ante errores dentro de su bloque.
- **Lo que NO garantiza por sí sola**: Si 20 clientes intentan reservar el mismo espacio libre (`A-01`) **al mismo tiempo** y el código primero leyera con `findUnique` en JavaScript (`if (espacio.estado === 'libre')`) y luego hiciera `update`, las 20 peticiones leerían `'libre'` simultáneamente y las 20 reservas se aprobarían sobre el mismo espacio (*race condition*).
- **Cómo se evita la condición de carrera en este proyecto**: La condición `estado: 'libre'` viaja **dentro del `UPDATE` en SQL** usando `updateMany`:
  ```js
  const { count } = await tx.espacios.updateMany({
    where: { id: espacio.id, estado: 'libre' },
    data: { estado: 'reservado' },
  });
  if (count === 0) {
    throw conflicto(`El espacio "${espacio.numero}" no está disponible para reservar`);
  }
  ```
  PostgreSQL bloquea la fila durante el `UPDATE`: **exactamente 1 petición** logra `count = 1` (`201 Created`) y las otras **19 peticiones** reciben `count = 0`, lanzando `409 Conflict` con `ROLLBACK`.

- **Prueba automática de Concurrencia (20 peticiones simultáneas)**:
  ```bash
  node experimentos/carrera-reservas.mjs
  ```

### 3. Lectura con `include`/`select`, Filtros y Paginación (Sin exponer `password` y sin problema N+1)

- **Protección de `password` con `select`**: Tanto en `usuario.service.js` (`camposPublicos`) como en `reserva.service.js` (`conDetalle`), el modelo `usuarios` se consulta siempre con `select: { id: true, nombre: true, correo: true, rol: true }`. El campo `password` nunca sale de la base de datos en lecturas.
- **Sin problema N+1 (`include` anidado)**: Al listar o consultar reservas, Prisma resuelve en bloque el usuario, el vehículo y la relación `N:M` (`reserva_espacio` con sus `espacios` y `tarifas`) mediante `include`, evitando ejecutar consultas adicionales dentro de ciclos `for`.

#### ¿Cómo funciona la Paginación y los Filtros (`listarReservas`)?

En [`src/services/reserva.service.js`](src/services/reserva.service.js), el endpoint `GET /api/reservas` recibe por query params `estado`, `desde`, `pagina` (por defecto `1`) y `porPagina` (por defecto `10`, máximo `50`):

1. **Construcción dinámica del filtro (`where`)**:
   ```js
   const where = {
     estado: estado || undefined, // Si no se envía, Prisma ignora las propiedades en undefined
     created_at: desde ? { gte: new Date(desde) } : undefined,
   };
   ```
2. **Cálculo de desplazamiento (`skip` y `take`)**:
   - `skip: (pagina - 1) * porPagina` �  Calcula cuántos registros saltar en PostgreSQL (`OFFSET`). Por ejemplo, en la `pagina = 2` con `porPagina = 5`, salta los primeros `(2 - 1) * 5 = 5` registros.
   - `take: porPagina` �  Indica cuántos registros traer en esa página (`LIMIT`).
3. **Dos consultas en paralelo con `Promise.all`**:
   Para armar la respuesta paginada se necesitan tanto los registros de la página actual (`findMany`) como el total global de registros que cumplen el filtro (`count`). Como son dos consultas independientes, se disparan al mismo tiempo con `Promise.all`:
   ```js
   const [datos, total] = await Promise.all([
     prisma.reservas.findMany({
       where,
       orderBy: { created_at: 'desc' },
       skip: (pagina - 1) * porPagina,
       take: porPagina,
       include: conDetalle,
     }),
     prisma.reservas.count({ where }),
   ]);
   ```
4. **Metadatos de paginación en la respuesta**:
   Se calcula `totalPaginas = Math.ceil(total / porPagina)` y se devuelve un objeto estructurado con `datos` y `paginacion`:
   ```json
   {
     "datos": [ /* reservas de la página solicitada */ ],
     "paginacion": {
       "pagina": 1,
       "porPagina": 5,
       "total": 12,
       "totalPaginas": 3
     }
   }
   ```

---

## �x:�️ Tecnologías y Arquitectura de Capas

| Herramienta | Versión | Uso |
| --- | --- | --- |
| Express | `^5.2.1` | Servidor HTTP y enrutamiento |
| Prisma (`prisma` / `@prisma/client`) | `7.10.1` | ORM y cliente de base de datos tipado |
| `@prisma/adapter-pg` | `7.10.1` | Adaptador de conexión PostgreSQL para Prisma 7 |
| PostgreSQL (Supabase) | Cloud | Base de datos relacional |
| bcrypt | `^6.0.0` | Hashing seguro de contraseñas con sal (`bcrypt.hash` / `bcrypt.compare`) |
| jsonwebtoken | `^9.0.3` | Firma y verificación de tokens JWT (`jwt.sign` / `jwt.verify`) |
| express-validator | `^7.3.2` | Validación de datos de entrada (`body`, `param`, `query`) |
| dotenv | `18.0.8` | Carga de variables de entorno (`.env`) |
| morgan | `^1.12.1` | Registro (logger) de peticiones HTTP |
| nodemon | `^3.1.14` | Recarga automática del servidor en desarrollo |

### Estructura del Proyecto

```text
sistema-gestion-parqueaderos/
�S���� docs/                        # Diagramas UML, BPMN y colección Postman
�S���� experimentos/
�   �S���� carrera-reservas.mjs     # Prueba de concurrencia: 20 reservas simultáneas al mismo espacio
�   ����� rollback-reserva.mjs     # Prueba de atomicidad ($transaction): rollback ante fallo parcial
�S���� prisma/
�   �S���� migrations/              # SQL del esquema (CREATE TABLE, UNIQUE INDEX y FOREIGN KEY 1-N / N-M)
�   �S���� schema.prisma            # Esquema de modelos de PostgreSQL (Supabase)
�   ����� seed.js                  # Script idempotente con upsert (usuarios, espacios, tarifas, vehículos)
�S���� src/
�   �S���� controllers/             # Capa de presentación HTTP (auth, usuario, espacio, reserva)
�   �S���� generated/prisma/        # Cliente de Prisma autogenerado (ignorado en git)
�   �S���� middlewares/             # Middlewares (auth, apiKey, errores, mantenimiento, validar)
�   �S���� routes/                  # Definición de endpoints y reglas de express-validator
�   �S���� services/                # Lógica de negocio y consultas con Prisma
�   �S���� app.js                   # Configuración de Express, CORS, middlewares globales y rutas
�   �S���� db.js                    # Instancia única de PrismaClient con @prisma/adapter-pg
�   �S���� errores.js               # Clase ErrorHttp y helpers (400, 401, 403, 404, 409)
�   ����� server.js                # Punto de entrada del servidor HTTP
�S���� .env                         # Variables de entorno (ignorado por git)
�S���� package.json
����� prisma.config.js             # Configuración de Prisma 7 (schema, migrations y seed)
```

### Middlewares Implementados

- **Morgan**: Registro de peticiones HTTP en consola.
- **express-validator**: Middleware central en `src/middlewares/validar.js` para recolectar errores y responder `400 Bad Request` con detalle por campo.
- **Manejo de Errores Centralizado**: Middleware (`src/middlewares/errores.js`) que traduce instancias de `ErrorHttp` (`src/errores.js`) a respuestas JSON limpias.
- **Modo Mantenimiento**: Middleware global (`src/middlewares/mantenimiento.js`) que bloquea la API con `503` si `MANTENIMIENTO=true`.
- **Autenticación y Autorización por Roles (`JWT`)**: Middlewares en `src/middlewares/auth.js`:
  - `autenticar`: Verifica la firma y vigencia del token `Bearer <jwt>` con `jwt.verify(token, process.env.JWT_SECRET)` e inyecta `req.usuario = { id: payload.sub, rol: payload.rol }`. Responde `401` si falta o es inválido/expirado.
  - `permitirRoles(...roles)`: Verifica que `req.usuario.rol` esté dentro de los roles permitidos (`cliente`, `administrador`). Responde `403` si el usuario está autenticado pero no tiene permiso.

---

## �x� Política de Acceso (Endpoint � Rol) y Regla de Oro de Identidad

### Regla de Oro ("Mis Cosas")

> **La identidad nunca se acepta del cliente; se deriva del token JWT verificado (`req.usuario.id`).**
> - En `POST /api/reservas`, el cliente **no envía `usuarioId`** en el body (y si lo envía, se ignora): el controlador toma siempre `usuarioId: req.usuario.id`.
> - En `GET /api/reservas/mias`, la consulta filtra exclusivamente por `where: { usuario_id: BigInt(req.usuario.id) }`.
> - En `GET /api/reservas/:id`, si quien consulta tiene rol `cliente` y la reserva pertenece a otro usuario (`reserva.usuario_id !== req.usuario.id`), el servicio lanza `404 No Encontrado` para no filtrar la existencia de reservas ajenas.

### Tabla de Política de Acceso (Endpoint � Rol)

| Método y Ruta | `Público` (sin token) | `cliente` (token) | `administrador` (token) | Regla / Observación |
| --- | :---: | :---: | :---: | --- |
| `GET /` | �S& | �S& | �S& | Estado general de la API |
| `POST /api/auth/registro` | �S& | �S& | �S& | Crea cuenta con hash `bcrypt` y rol fijo `cliente` |
| `POST /api/auth/login` | �S& | �S& | �S& | Verifica con `bcrypt.compare` y emite JWT firmado (`4h`) |
| `GET /api/auth/perfil` | �R (`401`) | �S& | �S& | Devuelve el perfil de `req.usuario.id` |
| `POST /api/auth/logout` | �R (`401`) | �S& | �S& | Cierre de sesión del usuario autenticado |
| `GET /api/espacios` | �S& | �S& | �S& | Catálogo público de espacios (filtros `estado`, `tipo`) |
| `GET /api/espacios/tarifas-usd` | �S& | �S& | �S& | Catálogo público de tarifas en COP y USD (API externa con degradación) |
| `GET /api/espacios/:id` | �S& | �S& | �S& | Detalle público de un espacio |
| `GET /api/espacios/:id/tarifa-usd` | �S& | �S& | �S& | Tarifa por hora y día en COP y USD para extranjeros (timeout 3 s) |
| `POST /api/espacios` | �R (`401`) | �R (`403`) | �S& | Solo `administrador` puede crear espacios |
| `PUT /api/espacios/:id` | �R (`401`) | �R (`403`) | �S& | Solo `administrador` puede modificar espacios |
| `DELETE /api/espacios/:id` | �R (`401`) | �R (`403`) | �S& | Solo `administrador` puede eliminar espacios libres |
| `POST /api/reservas` | �R (`401`) | �S& | �S& | Asigna `usuarioId = req.usuario.id` (`$transaction`) + correo Ethereal |
| `GET /api/reservas/mias` | �R (`401`) | �S& | �S& | Filtra siempre por `req.usuario.id` (mis reservas) |
| `GET /api/reservas/:id` | �R (`401`) | �S& *(solo dueño)* | �S& *(todas)* | Si no es dueño ni `administrador`, responde `404` |
| `GET /api/reservas/:id/recibo-usd` | �R (`401`) | �S& *(solo dueño)* | �S& *(todas)* | Valor total de la reserva en COP y USD (degrada si el tercero falla) |
| `GET /api/reservas` | �R (`401`) | �R (`403`) | �S& | Listado global paginado de todas las reservas |
| `POST /api/reservas/:id/foto-placa` | �R (`401`) | �R (`403`) | �S& | Registra ingreso y sube foto de placa con Multer (`uploads/placas`) |
| `POST /api/reservas/:id/salida` | �R (`401`) | �R (`403`) | �S& | Registra salida, calcula `costo_total`, libera espacio y envía recibo SMTP |
| `PATCH /api/reservas/:id/estado` | �R (`401`) | �R (`403`) | �S& | Cambiar estado (`en_curso`, `completada` con recibo SMTP, `cancelada`) |
| `GET /api/usuarios` | �R (`401`) | �R (`403`) | �S& | Listar todos los usuarios (sin `password`) |
| `GET /api/usuarios/:id` | �R (`401`) | �S& *(solo sí mismo)* | �S& *(todos)* | Si un `cliente` pide otro `:id`, responde `403` |
| `POST /api/usuarios` | �R (`401`) | �R (`403`) | �S& | Crear usuarios (incluyendo rol `administrador`) |
| `POST /api/vehiculos` | �R (`401`) | �S& | �S& | Asigna `usuario_id` desde el JWT (o del body si es `administrador`) |
| `GET /api/vehiculos/mios` | �R (`401`) | �S& | �S& | Filtra siempre por `req.usuario.id` (mis vehículos) |
| `GET /api/vehiculos/:id` | �R (`401`) | �S& *(solo dueño)* | �S& *(todos)* | Si no es dueño ni `administrador`, responde `404` |
| `GET /api/vehiculos` | �R (`401`) | �R (`403`) | �S& | Listado global paginado (filtros `usuarioId`, `tipo`, `placa`) |
| `PUT /api/vehiculos/:id` | �R (`401`) | �S& *(solo dueño)* | �S& *(todos)* | Actualizar datos del vehículo (valida placa única) |
| `DELETE /api/vehiculos/:id` | �R (`401`) | �S& *(solo dueño)* | �S& *(todos)* | Eliminar vehículo sin reservas asociadas |

---

## �x� Detalle de Endpoints de la API

### General

| Método | Endpoint | Descripción      |
| ------ | -------- | ---------------- |
| `GET`  | `/`      | Estado de la API |

### Autenticación (`/api/auth`)

| Método | Endpoint             | Descripción                                               | Acceso                                 |
| ------ | -------------------- | --------------------------------------------------------- | -------------------------------------- |
| `POST` | `/api/auth/registro` | Registrar un nuevo usuario (rol asignado: `cliente`)      | Público                                |
| `POST` | `/api/auth/login`    | Iniciar sesión (retorna JWT `Bearer` y datos del usuario) | Público                                |
| `GET`  | `/api/auth/perfil`   | Consultar perfil del usuario autenticado (`req.usuario`)  | `autenticar` (`cliente` o `administrador`) |
| `POST` | `/api/auth/logout`   | Cerrar sesión                                             | `autenticar` (`cliente` o `administrador`) |

### Usuarios (`/api/usuarios`)

| Método | Endpoint            | Descripción                                      | Acceso                                        |
| ------ | ------------------- | ------------------------------------------------ | --------------------------------------------- |
| `GET`  | `/api/usuarios`     | Listar todos los usuarios (con `select` público) | `autenticar` + `permitirRoles('administrador')` |
| `GET`  | `/api/usuarios/:id` | Ver usuario por ID                               | `autenticar` (Dueño del perfil o `administrador`) |
| `POST` | `/api/usuarios`     | Crear usuario con rol `cliente` o `administrador`| `autenticar` + `permitirRoles('administrador')` |

### Espacios (`/api/espacios`)

| Método   | Endpoint                     | Descripción                                                    | Acceso                                        |
| -------- | ---------------------------- | -------------------------------------------------------------- | --------------------------------------------- |
| `GET`    | `/api/espacios`              | Listar todos los espacios (filtros `estado`, `tipo`)           | Público                                       |
| `GET`    | `/api/espacios/:id`          | Ver detalles de un espacio específico                          | Público                                       |
| `POST`   | `/api/espacios`              | Crear un nuevo espacio (valida unicidad de `numero`)           | `autenticar` + `permitirRoles('administrador')` |
| `PUT`    | `/api/espacios/:id`          | Actualizar un espacio (impide cambiar `tipo` si está `ocupado`)| `autenticar` + `permitirRoles('administrador')` |
| `DELETE` | `/api/espacios/:id`          | Eliminar un espacio libre                                      | `autenticar` + `permitirRoles('administrador')` |

### Vehículos (`/api/vehiculos`)

| Método   | Endpoint              | Descripción                                                          | Acceso                                             |
| -------- | --------------------- | -------------------------------------------------------------------- | -------------------------------------------------- |
| `POST`   | `/api/vehiculos`      | Registrar vehículo asociado a `req.usuario.id` (valida placa única)  | `autenticar` (`cliente` o `administrador`)         |
| `GET`    | `/api/vehiculos/mios` | Listar mis vehículos con filtros (`tipo`, `placa`) y paginación      | `autenticar` (`cliente` o `administrador`)         |
| `GET`    | `/api/vehiculos/:id`  | Ver detalle de un vehículo (verifica propiedad)                      | `autenticar` (Dueño del vehículo o `administrador`) |
| `GET`    | `/api/vehiculos`      | Listar todos los vehículos (`usuarioId`, `tipo`, `placa`, paginado)  | `autenticar` + `permitirRoles('administrador')`    |
| `PUT`    | `/api/vehiculos/:id`  | Actualizar datos de un vehículo                                      | `autenticar` (Dueño del vehículo o `administrador`) |
| `DELETE` | `/api/vehiculos/:id`  | Eliminar un vehículo sin reservas asociadas                          | `autenticar` (Dueño del vehículo o `administrador`) |

### Reservas (`/api/reservas`)

| Método   | Endpoint                     | Descripción                                                    | Acceso                                        |
| -------- | ---------------------------- | -------------------------------------------------------------- | --------------------------------------------- |
| `POST`   | `/api/reservas`              | Crear reserva con `$transaction` para `req.usuario.id`         | `autenticar` (`cliente` o `administrador`)    |
| `GET`    | `/api/reservas/mias`         | Listar mis reservas filtrando por `req.usuario.id`             | `autenticar` (`cliente` o `administrador`)    |
| `GET`    | `/api/reservas/:id`          | Obtener detalle de una reserva (verifica propiedad)            | `autenticar` (Dueño de la reserva o `administrador`) |
| `GET`    | `/api/reservas`              | Listar todas las reservas con paginación y filtros             | `autenticar` + `permitirRoles('administrador')` |
| `PATCH`  | `/api/reservas/:id/estado`   | Cambiar estado (`en_curso`, `completada`, `cancelada`)         | `autenticar` + `permitirRoles('administrador')` |

---

## �a"️ Cómo ejecutar el proyecto

> **Importante:** Todos los comandos deben ejecutarse desde la raíz del proyecto (`sistema-gestion-parqueaderos/`).

1. Instalar las dependencias (el script `postinstall` ejecuta `prisma generate` automáticamente):
   ```bash
   npm install
   ```
2. Crear el archivo `.env` en la raíz del proyecto con las credenciales de Supabase:
   ```env
   DATABASE_URL="postgresql://usuario:password@host:puerto/postgres"
   PORT=3601
   MANTENIMIENTO=false
   ```
3. Generar el cliente de Prisma (necesario si `src/generated/` no existe o después de un `git pull` que actualice `schema.prisma`):
   ```bash
   npx prisma generate
   ```
4. Cargar los datos iniciales (usuarios, espacios, tarifas y vehículos). Se puede ejecutar varias veces sin duplicar registros:
   ```bash
   npx prisma db seed
   ```
5. Levantar los **cuatro servicios** en cuatro terminales separadas (el **API Gateway** conserva el puerto público `3600`, por lo que Postman, `cliente.html` y `admin.html` funcionan sin cambiar ninguna URL):
   - **Terminal 1 � Core (`:3601`)**:
     ```bash
     npm run dev
     ```
   - **Terminal 2 � Notificaciones (`:3602`)**:
     ```bash
     cd servicios/notificaciones
     npm install
     npm run dev
     ```
   - **Terminal 3 � Pagos de Talanquera (`:3603`)**:
     ```bash
     cd servicios/pagos
     npm install
     npm run dev
     ```
   - **Terminal 4 � API Gateway (`:3600`, única puerta pública)**:
     ```bash
     cd servicios/gateway
     npm install
     npm run dev
     ```
6. Probar los experimentos de rollback, concurrencia y red (apuntando al puerto público `3600` del Gateway):
   ```bash
   node experimentos/rollback-reserva.mjs
   node experimentos/carrera-reservas.mjs
   ```

### Variables de entorno del Core (`.env`)

| Variable             | Obligatoria | Descripción                                                              |
| -------------------- | ----------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`       | Sí          | Cadena de conexión a PostgreSQL (Supabase)                               |
| `PORT`               | No          | Puerto interno del core (`3601`; el público `3600` pertenece al Gateway) |
| `JWT_SECRET`         | Sí          | Clave secreta para firmar y verificar los tokens JWT                     |
| `JWT_EXPIRA`         | No          | Tiempo de expiración del token JWT (por defecto `4h`)                    |
| `NOTIFICACIONES_URL` | Sí          | URL interna del microservicio de notificaciones (`http://localhost:3602`)|
| `PAGOS_URL`          | Sí          | URL interna del microservicio de pagos (`http://localhost:3603`)         |
| `TOKEN_INTERNO`      | Sí          | Secreto compartido (`x-servicio-token`) con `notificaciones` y `pagos`   |
| `MANTENIMIENTO`      | No          | Si vale `true`, la API responde `503` a todas las rutas                  |
| `TASAS_API_URL`      | No          | URL de la API externa de tasas USD/COP (`https://open.er-api.com/v6/latest/USD`) |
| *(En `servicios/notificaciones/.env`)* | Sí | `PORT=3602`, `TOKEN_INTERNO`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` |
| *(En `servicios/pagos/.env`)*          | Sí | `PORT=3603`, `TOKEN_INTERNO`, `LATENCIA_MS=300`, `TOPE_TALANQUERA=150000` |
| *(En `servicios/gateway/.env`)*        | Sí | `PORT=3600`, `CORE_URL`, `NOTIFICACIONES_URL`, `PAGOS_URL`               |

---

## �xR� Servicios Externos Integrados (Semana 9)

Siguiendo la regla de oro de servicios externos (**adentro de `$transaction` solo la base de datos; después del commit lo que sale al mundo, sin `await` y con `.catch()`; nunca una credencial en el código**), el dominio de **Parqueaderos** integra tres servicios externos:

1. **Correo transaccional con Nodemailer + Ethereal (`servicios/notificaciones/src/email.service.js`, invocado por `src/clientes/notificaciones.cliente.js`)**:
   - **Recibo de salida con el valor cobrado (`enviarReciboSalida`)**: Cuando el administrador registra la salida del vehículo (`POST /api/reservas/:id/salida` o `PATCH /api/reservas/:id/estado` con `{"estado": "completada"}`), primero se confirma la transacción en PostgreSQL (liberación del espacio y cálculo de `costo_total` en `entrada_salida`), y **después del commit** se dispara el correo sin `await` y con `.catch()`. En la consola se imprime la URL de vista previa de Ethereal.
   - **Confirmación de reserva (`enviarConfirmacionReserva`)**: Al crear una reserva (`POST /api/reservas`), tras el commit de `$transaction`, envía el resumen de los espacios reservados sin bloquear ni tumbar la operación si el servidor SMTP falla.
2. **Subida de foto de la placa al ingresar con Multer (`src/middlewares/subirImagen.js`)**:
   - Endpoint `POST /api/reservas/:id/foto-placa` (`multipart/form-data`, campo `imagen`, solo `administrador`).
   - Los middlewares de autenticación, rol y validación de `:id` corren **antes** de Multer.
   - Los archivos se guardan en `uploads/placas/` (ignorado en `.gitignore`) con nombre seguro `crypto.randomUUID() + extensión`, límite de **2 MB** y filtro MIME (`image/jpeg`, `image/png`, `image/webp`).
   - Se sirven como estáticos en `/imagenes/placas/<uuid>.<ext>` y en la base de datos solo se almacena la ruta (`foto_placa_url`).
   - En `src/middlewares/errores.js` los errores de subida responden con códigos de cliente: `415` (tipo no permitido), `413` (`LIMIT_FILE_SIZE` > 2 MB) y `400` (`LIMIT_UNEXPECTED_FILE`).
3. **API de terceros � Tasa de cambio USD para tarifas a extranjeros (`src/services/tasas.service.js`)**:
   - Endpoints `GET /api/espacios/:id/tarifa-usd`, `GET /api/espacios/tarifas-usd` y `GET /api/reservas/:id/recibo-usd`.
   - Consulta `open.er-api.com` con `AbortSignal.timeout(3000)` (máximo 3 segundos), verifica la estructura de la respuesta (`typeof tasaCop === 'number'`) y aplica **degradación elegante**: si el tercero falla o tarda más de 3 s, responde `200 OK` con los precios en COP y `usd: null, tasa: null, fuente: "no-disponible"`, nunca `500`.

---

## �a� Tiempo Real con WebSocket y Socket.IO (Semana 10)

En [`src/tiemporeal.js`](src/tiemporeal.js) y [`src/server.js`](src/server.js), **Socket.IO** comparte el mismo servidor HTTP (`http.createServer(app)`) con Express:

1. **Autenticación en el handshake (`io.use`)**: Antes de aceptar la conexión WebSocket, el servidor verifica `socket.handshake.auth.token` con `jwt.verify(token, process.env.JWT_SECRET)`. Si falta o es inválido/expirado (o si trae el prefijo `"Bearer "`), la conexión se rechaza sin abrirse.
2. **Salas (`rooms`) decididas exclusivamente en el servidor**: El cliente jamás elige a qué sala unirse; el servidor toma `id` y `rol` del JWT verificado:
   - Todo usuario autenticado entra únicamente a su sala privada `usuario:<id>`.
   - Solo si `rol === 'administrador'`, entra además a la sala `operadores`.
   - **Nunca se usa `io.emit(...)` global**: cada evento viaja únicamente a la sala autorizada.
3. **Aviso siempre después de guardar en la base de datos**: Los servicios (`reserva.service.js` y `espacio.service.js`) invocan `notificarUsuario` y `notificarOperadores` **después** de que `prisma.$transaction` hace commit, evitando notificar estados que pudieran revertirse con `ROLLBACK`.
4. **Sincronización híbrida REST + Socket (`public/`)**:
   - [`public/cliente.html`](public/cliente.html) (`http://localhost:3600/cliente.html`): al conectar o reconectar consulta `GET /api/reservas/mias` por HTTP REST (fuente de verdad) y usa el socket (`reserva:estado`, `vehiculo:saliendo`) solo para actualizar en vivo sus reservas, además de permitir enviar avisos a cabina (`ping-operador`).
   - [`public/admin.html`](public/admin.html) (`http://localhost:3600/admin.html`): al conectar consulta `GET /api/espacios` por REST para pintar el mapa de celdas y escucha en la sala `operadores` los eventos `celda:libre`, `celda:estado`, `vehiculo:saliendo`, `reserva:nueva`, `reserva:estado` y `mensaje-cliente`.

### Matriz de Privacidad y Control de Acceso por Salas («¿Quién NO debe recibir esto?»)

| Evento Socket.IO | Cuándo se emite (tras commit) | Sala destino | ¿Quién NO debe recibirlo y por qué? |
| --- | --- | --- | --- |
| `vehiculo:saliendo` | Al registrar la salida del vehículo (`POST /api/reservas/:id/salida` o `PATCH` a `completada`) | `usuario:<id>` *(dueño)* y `operadores` | **Los demás clientes/usuarios (`usuario:<otroId>`) y usuarios no autenticados.** La placa del vehículo, la hora exacta de entrada/salida y el valor cobrado son **datos personales y de movilidad privada** del conductor; exponerlos con `io.emit` permitiría a terceros rastrear cuándo entra o sale el vehículo de otra persona. |
| `celda:libre` / `celda:estado` | Al liberarse un espacio tras una salida/cancelación o cambiar el estado de una celda | `operadores` | **Los clientes regulares y conexiones sin autenticar.** Es telemetría operativa en vivo para la cabina de control y portería del parqueadero; los clientes consultan disponibilidad bajo demanda por el catálogo REST (`GET /api/espacios?estado=libre`). |
| `reserva:estado` | Al crear reserva, subir foto de placa al ingreso (`en_curso`) o cambiar estado | `usuario:<id>` *(dueño)* y `operadores` | **Cualquier otro cliente distinto al titular de la reserva.** Igual que en `GET /api/reservas/:id` (donde la reserva ajena responde `404`), en el canal WebSocket un cliente (ej. María) jamás debe enterarse del estado, celda asignada ni foto de placa de la reserva de otro cliente (ej. Carlos). |
| `reserva:nueva` | Al confirmar una nueva reserva en `$transaction` (`POST /api/reservas`) | `operadores` | **Todos los clientes (`rol === 'cliente'`).** Contiene quién reservó, qué placa ingresará y el monto estimado, información que solo compete a la operación administrativa del parqueadero. |
| `mensaje-cliente` *(desde `ping-operador`)* | Cuando un conductor envía una consulta rápida a portería/cabina | `operadores` | **Los demás clientes.** El mensaje puede incluir indicaciones personales del conductor y el servidor inyecta el remitente (`de: socket.usuario.id`) desde el JWT para impedir suplantación de identidad. |

---

## �x�� Arquitectura de Microservicios y API Gateway (Semana 11)

El monolito se dividió por **límites de contexto (*bounded contexts*)**, manteniendo en el **Core** lo que exige atomicidad transaccional en PostgreSQL (`reservas`, `espacios`, `tarifas`, `entrada_salida`) y extrayendo hacia `servicios/` los contextos con ciclo de vida, credenciales y escalamiento propios (`notificaciones` y `pagos`), detrás de un único **API Gateway** en el puerto público `3600`.

### Diagrama de Puertos y Comunicación entre Servicios

```mermaid
flowchart TD
    Cliente["Navegador / Postman / Paneles en vivo"] -->|"HTTP + WebSocket (101 Upgrade)"| GW["API Gateway (:3600)<br/>servicios/gateway"]
    GW -->|"Proxy /api, /socket.io, /imagenes,<br/>/cliente.html, /admin.html"| Core["Core Parqueaderos (:3601)<br/>Express + Socket.IO + Multer"]
    GW -.->|"GET /salud (Promise.allSettled 2s)"| Core
    GW -.->|"GET /salud"| Notif["Microservicio Notificaciones (:3602)<br/>servicios/notificaciones"]
    GW -.->|"GET /salud"| Pagos["Microservicio Pagos Talanquera (:3603)<br/>servicios/pagos"]
    Core -->|"Prisma 7 ($transaction)"| DB[("PostgreSQL (Supabase)")]
    Core -->|"HTTP POST + x-servicio-token<br/>(asíncrono 202, timeout 3s, .catch)"| Notif
    Core -->|"HTTP POST + x-servicio-token<br/>(síncrono await, timeout 5s + Saga)"| Pagos
    Notif -->|"SMTP :587"| Ethereal["Ethereal Email"]
    Core -->|"HTTPS GET (timeout 3s)"| Tasas["API Tasas USD (open.er-api.com)"]
```

### ¿Si este servicio se cae, la operación principal se cancela o sigue? (Decisión de Negocio)

| Servicio | Puerto | Comunicación | ¿Si se cae, la operación principal se cancela o sigue? |
| --- | :---: | --- | --- |
| **API Gateway** (`servicios/gateway`) | `3600` | �anica puerta pública (`http-proxy-middleware` sin `express.json()` + `servidor.on('upgrade')`) | **Se bloquea el acceso externo.** Ningún cliente alcanza al sistema; las rutas internas (`/notificaciones/*`, `/pagos/*`) responden `404` desde afuera. |
| **Core** (`src/`) | `3601` | Lógica transaccional (`reservas`, `espacios`, `vehiculos`, `usuarios`), Multer y Socket.IO | **Se cancela toda operación** (`GET /salud` marca `"core": "caido"` con `503` si el proceso o PostgreSQL no responden). |
| **Notificaciones** (`servicios/notificaciones`) | `3602` | `POST /notificaciones/recibo-salida` y `/confirmacion-reserva` (`x-servicio-token`, `202 Accepted`, timeout 3 s) | **La operación principal SIGUE (`201` / `200`).** Ni reservar un espacio ni salir del parqueadero pueden fallar porque el servidor de correos esté caído o lento: el cliente HTTP aborta a los 3 s y el `.catch()` anota el fallo en consola; el recibo queda respaldado en BD y puede consultarse o reenviarse después. |
| **Pagos de Salida** (`servicios/pagos`) | `3603` | `POST /pagos/cobrar` (tope automático `$150.000 COP`) y `POST /pagos/reembolsar` (`x-servicio-token`, timeout 5 s) | **La salida electrónica SE CANCELA (`503` / `402`) y la talanquera automática NO se abre.** *(Ver decisión de negocio abajo).* |

#### Decisión de Negocio en Parqueaderos: «Sin pagos, ¿se abre la talanquera?»

> **Decisión adoptada: En el canal electrónico automático (`POST /api/reservas/:id/salida`), sin pago confirmado NO se abre la talanquera automática ni se cierra la reserva en base de datos.**
>
> 1. **Si `pagos` está caído o supera el timeout de 5 s (`503 Service Unavailable`)**: El core detiene la operación **antes** de tocar PostgreSQL, conserva la reserva en estado `en_curso` (espacio `ocupado`) y responde `503` indicando al conductor que pase por **caja manual / contingencia con el operador en portería**. Así se evita perder el recaudo o dejar salidas `completada` sin comprobante `pago_ref`, mientras en la vida real el operador físico en cabina puede validar pago en efectivo/datáfono alterno.
> 2. **Si `pagos` está activo pero rechaza el monto (`402 Payment Required`, ej. estadía larga `> $150.000 COP`)**: La talanquera tampoco se abre; se responde `402` informando el motivo para pago presencial en caja principal.
> 3. **Compensación Saga (`POST /pagos/reembolsar`)**: Si `pagos` aprueba el cobro (`tx-parq-...`) pero milisegundos después falla la transacción en PostgreSQL (ej. `409 Conflict` porque otro operador ya había procesado esa salida), el `.catch()` de `$transaction` ordena automáticamente el reembolso al microservicio de pagos para nunca cobrar sin registrar la salida.

---

## Diagramas

Los diagramas de diseño del proyecto se encuentran en la carpeta `docs/`.

### Diagrama de casos de uso

![Diagrama de casos de uso](docs/DiagramaCasosDeUso.png)

### Diagrama de secuencia

![Diagrama de secuencia](docs/DiagramaDeSecuencia.png)

### Diagrama de clases

![Diagrama de clase](docs/DiagramasDeClase.png)

### Modelo Entidad-Relación

```mermaid
erDiagram
    USUARIO ||--o{ VEHICULO : "posee (1:N)"
    USUARIO ||--o{ RESERVA : "solicita (1:N)"
    VEHICULO ||--o{ RESERVA : "asociado a (1:N)"
    RESERVA ||--o{ RESERVA_ESPACIO : "asigna (1:N)"
    ESPACIO ||--o{ RESERVA_ESPACIO : "ocupado en (1:N)"
    TARIFA ||--o{ RESERVA_ESPACIO : "aplica en (1:N)"
    RESERVA ||--o| ENTRADA_SALIDA : "registra acceso (1:1)"

    USUARIO {
        int id PK
        string nombre
        string correo UK
        string password
        string rol
        timestamp fecha_creacion
    }

    VEHICULO {
        int id PK
        int usuario_id FK
        string placa UK
        string marca
        string modelo
        string color
        string tipo
    }

    ESPACIO {
        int id PK
        string numero UK
        string tipo
        string estado
        string ubicacion
    }

    TARIFA {
        int id PK
        string tipo_vehiculo
        decimal precio_hora
        decimal precio_dia
        timestamp fecha_inicio
        timestamp fecha_fin
        boolean activa
    }

    RESERVA {
        int id PK
        int usuario_id FK
        int vehiculo_id FK
        timestamp fecha_inicio
        timestamp fecha_fin
        string estado
        timestamp fecha_creacion
    }

    RESERVA_ESPACIO {
        int id PK
        int reserva_id FK
        int espacio_id FK
        int tarifa_id FK
        decimal precio_aplicado
        timestamp fecha_reserva
    }

    ENTRADA_SALIDA {
        int id PK
        int reserva_id FK
        timestamp fecha_entrada
        timestamp fecha_salida
        decimal costo_total
    }
```

> [!WARNING]
> El diagrama anterior es el **diseño objetivo**. El `prisma/schema.prisma` actual (en Supabase) todavía tiene estas diferencias que se completarán en siguientes iteraciones:
>
> | Diagrama ER | Estado actual en `schema.prisma` |
> | --- | --- |
> | `TARIFA.activa` | La columna `activa` aún no existe en `tarifas` |
> | `RESERVA 1:1 ENTRADA_SALIDA` | Está modelada como `1:N` (`entrada_salida[]`, pendiente agregar `@unique` en `reserva_id`) |
> | `fecha_creacion` | La columna se llama `created_at` |
> | `id` como `int` | Los `id` son `BigInt` (convertidos a `Number` al serializar en JSON) |

### Diagrama BPMN

![Diagrama BPMN](docs/DiagramaBPMN.png)
