// src/swagger.js — Especificación OpenAPI 3.0.3 completa del Sistema de Gestión de Parqueaderos.
// Usa url relativa "/" por defecto para que "Try it out" funcione igual en:
// - Desarrollo local directo (:3601)
// - API Gateway / Docker Compose (:3600)
// - Producción HTTPS (Render, Railway, Fly.io, etc.)

function construirServidores() {
  const servidores = [
    {
      url: '/',
      description: 'Servidor actual (Local / API Gateway / Producción HTTPS)',
    },
  ];

  const urlPublica =
    process.env.PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : null);

  if (urlPublica) {
    servidores.push({
      url: urlPublica.replace(/\/+$/, ''),
      description: 'Servidor de Producción (HTTPS)',
    });
  }

  servidores.push(
    {
      url: 'http://localhost:3600',
      description: 'API Gateway local (Docker Compose / Microservicios)',
    },
    {
      url: 'http://localhost:3601',
      description: 'Core directo (desarrollo local)',
    }
  );

  return servidores;
}

export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Sistema de Gestión y Reserva de Parqueaderos — API REST',
    version: '3.0.0',
    description:
      'API REST transaccional con autenticación JWT, control de acceso por roles (`cliente`, `operador` y `administrador`), revocación de tokens al cerrar sesión, ' +
      'tiempo real con Socket.IO, caché en Redis, subida de fotos de placa con Multer, conversión de tarifas a USD ' +
      'y arquitectura de microservicios (`gateway`, `core`, `notificaciones` y `pagos`).',
  },
  servers: construirServidores(),
  tags: [
    { name: 'Salud y Sistema', description: 'Estado general y healthcheck de servicios' },
    { name: 'Autenticación', description: 'Registro, inicio de sesión, perfil y cierre de sesión con JWT' },
    { name: 'Usuarios', description: 'Gestión de usuarios y perfiles (sin exponer contraseñas)' },
    { name: 'Vehículos', description: 'CRUD de vehículos asociados a usuarios (1:N)' },
    { name: 'Espacios', description: 'Catálogo público y gestión administrativa de celdas de parqueo' },
    { name: 'Tarifas', description: 'CRUD de tarifas en pesos enteros por tipo de vehículo' },
    { name: 'Reservas', description: 'Reservas transaccionales, ingresos con foto, salidas con cobro y cancelaciones' },
    { name: 'Reportes', description: 'Reportes operativos consolidados con caché en Redis' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Ingresa el token JWT obtenido en `POST /api/auth/login` o `POST /api/auth/registro`.',
      },
    },
    schemas: {
      ErrorRespuesta: {
        type: 'object',
        properties: {
          error: { type: 'string', example: 'Mensaje descriptivo del error' },
          detalles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                campo: { type: 'string', example: 'correo' },
                mensaje: { type: 'string', example: 'El formato del correo electrónico no es válido' },
              },
            },
          },
        },
      },
      Paginacion: {
        type: 'object',
        properties: {
          pagina: { type: 'integer', example: 1 },
          porPagina: { type: 'integer', example: 10 },
          total: { type: 'integer', example: 25 },
          totalPaginas: { type: 'integer', example: 3 },
        },
      },
      Usuario: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          created_at: { type: 'string', format: 'date-time' },
          nombre: { type: 'string', example: 'Carlos Pérez' },
          correo: { type: 'string', format: 'email', example: 'carlos@cliente.com' },
          rol: { type: 'string', enum: ['cliente', 'operador', 'administrador'], example: 'cliente' },
        },
      },
      Vehiculo: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          created_at: { type: 'string', format: 'date-time' },
          usuario_id: { type: 'integer', nullable: true, example: 2 },
          placa: { type: 'string', example: 'ABC-123' },
          marca: { type: 'string', nullable: true, example: 'Mazda' },
          modelo: { type: 'string', nullable: true, example: '3' },
          color: { type: 'string', nullable: true, example: 'Rojo' },
          tipo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'], example: 'carro' },
        },
      },
      Espacio: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          created_at: { type: 'string', format: 'date-time' },
          numero: { type: 'string', example: 'A-01' },
          tipo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'], example: 'carro' },
          estado: {
            type: 'string',
            enum: ['libre', 'ocupado', 'reservado', 'mantenimiento'],
            example: 'libre',
          },
          ubicacion: { type: 'string', example: 'Piso 1 - Norte' },
        },
      },
      Tarifa: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          created_at: { type: 'string', format: 'date-time' },
          tipo_vehiculo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'], example: 'carro' },
          precio_hora: { type: 'integer', example: 4000 },
          precio_dia: { type: 'integer', example: 25000 },
          fecha_inicio: { type: 'string', format: 'date-time' },
          fecha_fin: { type: 'string', format: 'date-time', nullable: true, example: null },
        },
      },
      ReservaItemInput: {
        type: 'object',
        required: ['espacioId'],
        properties: {
          espacioId: { type: 'integer', minimum: 1, example: 1 },
        },
      },
      Reserva: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          created_at: { type: 'string', format: 'date-time' },
          usuario_id: { type: 'integer', example: 2 },
          vehiculo_id: { type: 'integer', nullable: true, example: 1 },
          fecha_inicio: { type: 'string', format: 'date-time' },
          fecha_fin: { type: 'string', format: 'date-time', nullable: true },
          estado: {
            type: 'string',
            enum: ['activa', 'en_curso', 'completada', 'cancelada'],
            example: 'activa',
          },
          foto_placa_url: { type: 'string', nullable: true, example: '/imagenes/placas/uuid.jpg' },
          pago_ref: { type: 'string', nullable: true, example: 'tx-parq-1733500000000' },
          total: { type: 'integer', example: 8000 },
          limite_ingreso: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            description: 'Solo en reservas activa: hora máxima de llegada (fecha_inicio + tolerancia). Después se cancela sola',
          },
          tolerancia_ingreso_min: { type: 'integer', example: 20 },
        },
      },
      ReporteRecaudoDia: {
        type: 'object',
        properties: {
          fecha: { type: 'string', example: '2026-12-06' },
          origen: { type: 'string', enum: ['cache', 'postgres'], example: 'cache' },
          totalRecaudado: { type: 'integer', example: 32000 },
          salidasCompletadas: { type: 'integer', example: 4 },
          reservasHoyPorEstado: {
            type: 'object',
            properties: {
              activa: { type: 'integer', example: 2 },
              en_curso: { type: 'integer', example: 1 },
              completada: { type: 'integer', example: 4 },
              cancelada: { type: 'integer', example: 0 },
            },
          },
          ocupacionActual: {
            type: 'object',
            properties: {
              libre: { type: 'integer', example: 3 },
              ocupado: { type: 'integer', example: 1 },
              reservado: { type: 'integer', example: 2 },
              mantenimiento: { type: 'integer', example: 0 },
            },
          },
          usoPorEspacio: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                espacioId: { type: 'integer', example: 1 },
                numero: { type: 'string', example: 'A-01' },
                tipo: { type: 'string', example: 'carro' },
                reservas: { type: 'integer', example: 3 },
                valorReservado: { type: 'integer', example: 24000 },
              },
            },
          },
        },
      },
    },
  },
  paths: {
    '/': {
      get: {
        tags: ['Salud y Sistema'],
        summary: 'Información general de la API',
        responses: {
          200: { description: 'Metadatos del servicio activo' },
        },
      },
    },
    '/salud': {
      get: {
        tags: ['Salud y Sistema'],
        summary: 'Estado de salud del servicio y conexión a base de datos',
        responses: {
          200: { description: 'Servicio saludable (`ok: true` o todos los microservicios `ok`)' },
          503: { description: 'Base de datos o alguno de los microservicios no responde' },
        },
      },
    },

    // ==================== AUTENTICACIÓN ====================
    '/api/auth/registro': {
      post: {
        tags: ['Autenticación'],
        summary: 'Registrar nueva cuenta de cliente',
        description: 'Crea un usuario con contraseña hasheada (`bcrypt`) y rol fijo `cliente` (ignora cualquier rol en el body).',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nombre', 'correo', 'password'],
                properties: {
                  nombre: { type: 'string', example: 'Laura Martínez' },
                  correo: { type: 'string', format: 'email', example: 'laura@cliente.com' },
                  password: { type: 'string', minLength: 6, example: 'clave123' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Usuario creado y token JWT emitido' },
          400: { description: 'Datos inválidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorRespuesta' } } } },
          409: { description: 'El correo ya está registrado' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión y obtener token JWT',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['correo', 'password'],
                properties: {
                  correo: { type: 'string', format: 'email', example: 'admin@parqueadero.com' },
                  password: { type: 'string', example: 'admin123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Autenticación exitosa con token JWT (`4h`)' },
          400: { description: 'Faltan credenciales o formato inválido' },
          401: { description: 'Credenciales inválidas' },
        },
      },
    },
    '/api/auth/perfil': {
      get: {
        tags: ['Autenticación'],
        summary: 'Obtener el perfil del usuario autenticado',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Perfil del usuario derivado del JWT' },
          401: { description: 'Token ausente, inválido o expirado' },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Autenticación'],
        summary: 'Cerrar sesión: revoca el token en el servidor',
        description:
          'Guarda la huella SHA-256 del token en la lista de revocación (Redis + memoria) hasta su expiración natural ' +
          'y desconecta los WebSockets abiertos con ese token. Después, cualquier petición con ese token responde `401`.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Sesión cerrada y token revocado' },
          401: { description: 'No autenticado' },
        },
      },
    },

    // ==================== USUARIOS ====================
    '/api/usuarios': {
      get: {
        tags: ['Usuarios'],
        summary: 'Listar todos los usuarios (solo administrador)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Lista de usuarios sin campo password',
            content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Usuario' } } } },
          },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
        },
      },
      post: {
        tags: ['Usuarios'],
        summary: 'Crear usuario con rol específico (solo administrador)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nombre', 'correo', 'password'],
                properties: {
                  nombre: { type: 'string', example: 'Operador Nocturno' },
                  correo: { type: 'string', format: 'email', example: 'operador@parqueadero.com' },
                  password: { type: 'string', minLength: 6, example: 'admin123' },
                  rol: { type: 'string', enum: ['cliente', 'operador', 'administrador'], default: 'cliente' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Usuario creado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Usuario' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          409: { description: 'Correo duplicado' },
        },
      },
    },
    '/api/usuarios/{id}': {
      get: {
        tags: ['Usuarios'],
        summary: 'Obtener usuario por ID (propio o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Datos públicos del usuario', content: { 'application/json': { schema: { $ref: '#/components/schemas/Usuario' } } } },
          401: { description: 'No autenticado' },
          403: { description: 'Un cliente no puede consultar el perfil de otro usuario' },
          404: { description: 'Usuario no encontrado' },
        },
      },
      put: {
        tags: ['Usuarios'],
        summary: 'Actualizar mi cuenta (solo el propio usuario: nombre, correo y contraseña; el rol no se puede cambiar)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  nombre: { type: 'string', example: 'Carlos A. Pérez' },
                  correo: { type: 'string', format: 'email', example: 'carlos@cliente.com' },
                  password: { type: 'string', minLength: 6, example: 'nuevaClave123' },
                  rol: { type: 'string', enum: ['cliente', 'operador', 'administrador'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Usuario actualizado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Usuario' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          403: { description: 'Intento de modificar otra cuenta (incluido el administrador) o de cambiar el rol' },
          404: { description: 'Usuario no encontrado' },
          409: { description: 'Correo ya registrado por otro usuario' },
        },
      },
      patch: {
        tags: ['Usuarios'],
        summary: 'Actualizar parcialmente un usuario (propio o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  nombre: { type: 'string' },
                  correo: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 6 },
                  rol: { type: 'string', enum: ['cliente', 'operador', 'administrador'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Usuario actualizado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Usuario' } } } },
          401: { description: 'No autenticado' },
          403: { description: 'Prohibido' },
          404: { description: 'Usuario no encontrado' },
        },
      },
      delete: {
        tags: ['Usuarios'],
        summary: 'Eliminar usuario sin vehículos ni reservas (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          204: { description: 'Usuario eliminado exitosamente' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Usuario no encontrado' },
          409: { description: 'No puede auto-eliminarse o tiene vehículos/reservas asociadas' },
        },
      },
    },

    // ==================== VEHÍCULOS ====================
    '/api/vehiculos': {
      get: {
        tags: ['Vehículos'],
        summary: 'Listar todos los vehículos con filtros y paginación (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'usuarioId', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'tipo', in: 'query', schema: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] } },
          { name: 'placa', in: 'query', schema: { type: 'string' } },
          { name: 'pagina', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'porPagina', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
        ],
        responses: {
          200: { description: 'Listado paginado de vehículos' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
        },
      },
      post: {
        tags: ['Vehículos'],
        summary: 'Registrar un vehículo (asociado al usuario del JWT)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['placa', 'tipo'],
                properties: {
                  placa: { type: 'string', example: 'KLM-456' },
                  tipo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'], example: 'carro' },
                  marca: { type: 'string', example: 'Renault' },
                  modelo: { type: 'string', example: 'Logan' },
                  color: { type: 'string', example: 'Gris' },
                  usuarioId: { type: 'integer', description: 'Opcional; solo respetado si el rol es administrador' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Vehículo creado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Vehiculo' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          409: { description: 'Placa duplicada' },
        },
      },
    },
    '/api/vehiculos/mios': {
      get: {
        tags: ['Vehículos'],
        summary: 'Listar los vehículos del usuario autenticado',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'tipo', in: 'query', schema: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] } },
          { name: 'placa', in: 'query', schema: { type: 'string' } },
          { name: 'pagina', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'porPagina', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
        ],
        responses: {
          200: { description: 'Vehículos propios filtrados por `req.usuario.id`' },
          401: { description: 'No autenticado' },
        },
      },
    },
    '/api/vehiculos/{id}': {
      get: {
        tags: ['Vehículos'],
        summary: 'Obtener detalle de un vehículo (dueño o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Detalle del vehículo', content: { 'application/json': { schema: { $ref: '#/components/schemas/Vehiculo' } } } },
          401: { description: 'No autenticado' },
          404: { description: 'Vehículo no encontrado o pertenece a otro cliente' },
        },
      },
      put: {
        tags: ['Vehículos'],
        summary: 'Actualizar vehículo (dueño o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  placa: { type: 'string', example: 'KLM-456' },
                  tipo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] },
                  marca: { type: 'string' },
                  modelo: { type: 'string' },
                  color: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Vehículo actualizado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Vehiculo' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          404: { description: 'Vehículo no encontrado o ajeno' },
          409: { description: 'Placa duplicada' },
        },
      },
      delete: {
        tags: ['Vehículos'],
        summary: 'Eliminar vehículo (dueño o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          204: { description: 'Vehículo eliminado' },
          401: { description: 'No autenticado' },
          404: { description: 'Vehículo no encontrado o ajeno' },
          409: { description: 'El vehículo tiene reservas asociadas' },
        },
      },
    },

    // ==================== ESPACIOS ====================
    '/api/espacios': {
      get: {
        tags: ['Espacios'],
        summary: 'Listar espacios del parqueadero (público)',
        parameters: [
          { name: 'estado', in: 'query', schema: { type: 'string', enum: ['libre', 'ocupado', 'reservado', 'mantenimiento'] } },
          { name: 'tipo', in: 'query', schema: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] } },
        ],
        responses: {
          200: {
            description: 'Catálogo de espacios',
            content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Espacio' } } } },
          },
        },
      },
      post: {
        tags: ['Espacios'],
        summary: 'Crear nuevo espacio físico (solo administrador)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['numero', 'tipo', 'ubicacion'],
                properties: {
                  numero: { type: 'string', example: 'A-04' },
                  tipo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'], example: 'carro' },
                  ubicacion: { type: 'string', example: 'Piso 2 - Norte' },
                  estado: { type: 'string', enum: ['libre', 'ocupado', 'reservado', 'mantenimiento'], default: 'libre' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Espacio creado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Espacio' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          409: { description: 'Número de espacio duplicado' },
        },
      },
    },
    '/api/espacios/tarifas-usd': {
      get: {
        tags: ['Espacios'],
        summary: 'Catálogo público de tarifas en COP y USD (API externa con degradación elegante)',
        responses: {
          200: { description: 'Tarifas convertidas a USD (o `usd: null` si el proveedor externo no responde en 3 s)' },
        },
      },
    },
    '/api/espacios/{id}': {
      get: {
        tags: ['Espacios'],
        summary: 'Consultar un espacio por ID (público)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Detalle del espacio', content: { 'application/json': { schema: { $ref: '#/components/schemas/Espacio' } } } },
          404: { description: 'Espacio no encontrado' },
        },
      },
      put: {
        tags: ['Espacios'],
        summary: 'Actualizar un espacio (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  numero: { type: 'string' },
                  tipo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] },
                  ubicacion: { type: 'string' },
                  estado: { type: 'string', enum: ['libre', 'ocupado', 'reservado', 'mantenimiento'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Espacio actualizado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Espacio' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Espacio no encontrado' },
          409: { description: 'Conflicto de número duplicado o espacio ocupado' },
        },
      },
      delete: {
        tags: ['Espacios'],
        summary: 'Eliminar espacio libre o en mantenimiento (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          204: { description: 'Espacio eliminado' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Espacio no encontrado' },
          409: { description: 'No se puede eliminar un espacio ocupado o reservado' },
        },
      },
    },
    '/api/espacios/{id}/tarifa-usd': {
      get: {
        tags: ['Espacios'],
        summary: 'Consultar tarifa de un espacio en COP y USD (público)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Tarifa por hora y día en COP y USD' },
          404: { description: 'Espacio no encontrado' },
        },
      },
    },

    // ==================== TARIFAS ====================
    '/api/tarifas': {
      get: {
        tags: ['Tarifas'],
        summary: 'Listar tarifas vigentes (público)',
        parameters: [
          { name: 'tipo', in: 'query', schema: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] } },
        ],
        responses: {
          200: {
            description: 'Lista de tarifas',
            content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Tarifa' } } } },
          },
        },
      },
      post: {
        tags: ['Tarifas'],
        summary: 'Crear tarifa para un tipo de vehículo (solo administrador)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['tipo_vehiculo', 'precio_hora', 'precio_dia'],
                properties: {
                  tipo_vehiculo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'], example: 'carro' },
                  precio_hora: { type: 'integer', minimum: 1, example: 4000 },
                  precio_dia: { type: 'integer', minimum: 1, example: 25000 },
                  fecha_inicio: { type: 'string', format: 'date-time' },
                  fecha_fin: { type: 'string', format: 'date-time', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Tarifa creada', content: { 'application/json': { schema: { $ref: '#/components/schemas/Tarifa' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          409: { description: 'Ya existe tarifa para ese tipo de vehículo' },
        },
      },
    },
    '/api/tarifas/{id}': {
      get: {
        tags: ['Tarifas'],
        summary: 'Obtener tarifa por ID (público)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Detalle de tarifa', content: { 'application/json': { schema: { $ref: '#/components/schemas/Tarifa' } } } },
          404: { description: 'Tarifa no encontrada' },
        },
      },
      put: {
        tags: ['Tarifas'],
        summary: 'Actualizar tarifa (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  tipo_vehiculo: { type: 'string', enum: ['carro', 'moto', 'bicicleta'] },
                  precio_hora: { type: 'integer', minimum: 1, example: 4500 },
                  precio_dia: { type: 'integer', minimum: 1, example: 28000 },
                  fecha_inicio: { type: 'string', format: 'date-time' },
                  fecha_fin: { type: 'string', format: 'date-time', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Tarifa actualizada', content: { 'application/json': { schema: { $ref: '#/components/schemas/Tarifa' } } } },
          400: { description: 'Datos inválidos' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Tarifa no encontrada' },
          409: { description: 'Tipo de vehículo duplicado' },
        },
      },
      delete: {
        tags: ['Tarifas'],
        summary: 'Eliminar tarifa sin reservas asociadas (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          204: { description: 'Tarifa eliminada' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Tarifa no encontrada' },
          409: { description: 'No se puede eliminar una tarifa usada en reservas históricas' },
        },
      },
    },

    // ==================== RESERVAS ====================
    '/api/reservas': {
      get: {
        tags: ['Reservas'],
        summary: 'Listar todas las reservas con filtros y paginación (administrador u operador)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'estado', in: 'query', schema: { type: 'string', enum: ['activa', 'en_curso', 'completada', 'cancelada'] } },
          { name: 'desde', in: 'query', schema: { type: 'string', format: 'date' }, description: 'Fecha ISO8601 (ej. 2026-12-01)' },
          { name: 'pagina', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'porPagina', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
        ],
        responses: {
          200: { description: 'Listado global paginado de reservas' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
        },
      },
      post: {
        tags: ['Reservas'],
        summary: 'Crear reserva atómica ($transaction + bloqueo de espacios + correo + Socket.IO)',
        description:
          'Verifica usuario, vehículo y disponibilidad, bloquea cada espacio atómicamente (`updateMany` con `estado: libre`), ' +
          'congela `precio_aplicado` en `reserva_espacio` y emite notificaciones asíncronas tras el COMMIT. ' +
          'La hora de ingreso (`fechaInicio`) es obligatoria; la de salida (`fechaFin`) es opcional: si se envía, el precio se congela con esa ventana; ' +
          'si no, se reserva 1 hora y en la salida se cobra el tiempo real. ' +
          'Si el vehículo no ingresa dentro de la tolerancia (20 min por defecto, `TOLERANCIA_INGRESO_MIN`), la reserva se cancela automáticamente.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['vehiculoId', 'fechaInicio', 'items'],
                properties: {
                  vehiculoId: {
                    type: 'integer',
                    minimum: 1,
                    example: 1,
                    description: 'Vehículo de la reserva: todos los espacios deben ser de su mismo tipo (carro, moto o bicicleta)',
                  },
                  fechaInicio: {
                    type: 'string',
                    format: 'date-time',
                    example: '2026-12-10T15:00:00-05:00',
                    description: 'Hora de ingreso (no puede estar en el pasado)',
                  },
                  fechaFin: {
                    type: 'string',
                    format: 'date-time',
                    example: '2026-12-10T17:00:00-05:00',
                    description: 'Opcional. Hora estimada de salida (posterior al ingreso)',
                  },
                  items: {
                    type: 'array',
                    minItems: 1,
                    items: { $ref: '#/components/schemas/ReservaItemInput' },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Reserva creada exitosamente', content: { 'application/json': { schema: { $ref: '#/components/schemas/Reserva' } } } },
          400: { description: 'Datos inválidos, falta el vehículo o un espacio no es del tipo del vehículo' },
          401: { description: 'No autenticado' },
          404: { description: 'Espacio o vehículo no existe (o vehículo ajeno)' },
          409: { description: 'Alguno de los espacios no está libre (ROLLBACK completo)' },
        },
      },
    },
    '/api/reservas/mias': {
      get: {
        tags: ['Reservas'],
        summary: 'Listar las reservas del usuario autenticado',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'estado', in: 'query', schema: { type: 'string', enum: ['activa', 'en_curso', 'completada', 'cancelada'] } },
          { name: 'desde', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'pagina', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'porPagina', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 } },
        ],
        responses: {
          200: { description: 'Reservas propias filtradas por `req.usuario.id`' },
          401: { description: 'No autenticado' },
        },
      },
    },
    '/api/reservas/{id}': {
      get: {
        tags: ['Reservas'],
        summary: 'Obtener detalle de una reserva (dueño o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Detalle de reserva con espacios, tarifas y accesos', content: { 'application/json': { schema: { $ref: '#/components/schemas/Reserva' } } } },
          401: { description: 'No autenticado' },
          404: { description: 'Reserva no encontrada o pertenece a otro cliente' },
        },
      },
      put: {
        tags: ['Reservas'],
        summary: 'Actualizar reserva en estado activa: vehículo, fechas y/o espacios (dueño o administrador)',
        description:
          'Si se envía `items`, en una sola transacción se liberan los espacios actuales y se reservan los nuevos ' +
          '(deben estar `libre`); el precio se congela de nuevo con la tarifa vigente. Si alguno no está disponible responde `409` y no cambia nada.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  vehiculoId: {
                    type: 'integer',
                    minimum: 1,
                    example: 1,
                    description: 'Nuevo vehículo; los espacios de la reserva deben ser de su mismo tipo',
                  },
                  fechaInicio: { type: 'string', format: 'date-time' },
                  fechaFin: {
                    type: 'string',
                    format: 'date-time',
                    nullable: true,
                    description: 'Hora estimada de salida; null la quita',
                  },
                  items: {
                    type: 'array',
                    minItems: 1,
                    description: 'Opcional: nuevos espacios de la reserva (reemplazan a los actuales)',
                    items: {
                      type: 'object',
                      required: ['espacioId'],
                      properties: {
                        espacioId: { type: 'integer', minimum: 1, example: 2 },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Reserva actualizada', content: { 'application/json': { schema: { $ref: '#/components/schemas/Reserva' } } } },
          400: { description: 'Fechas o datos inválidos' },
          401: { description: 'No autenticado' },
          404: { description: 'Reserva o vehículo no encontrado' },
          409: { description: 'La reserva no está activa o un espacio nuevo no está disponible' },
        },
      },
      delete: {
        tags: ['Reservas'],
        summary: 'Eliminar reserva cancelada (solo administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          204: { description: 'Reserva eliminada' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Reserva no encontrada' },
          409: { description: 'Solo se pueden eliminar reservas en estado cancelada' },
        },
      },
    },
    '/api/reservas/{id}/cancelar': {
      patch: {
        tags: ['Reservas'],
        summary: 'Cancelar reserva y liberar espacios (cliente dueño si está activa, o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Reserva cancelada y espacios liberados', content: { 'application/json': { schema: { $ref: '#/components/schemas/Reserva' } } } },
          401: { description: 'No autenticado' },
          404: { description: 'Reserva no encontrada o pertenece a otro cliente' },
          409: { description: 'La reserva ya ingresó, fue completada o ya estaba cancelada' },
        },
      },
    },
    '/api/reservas/{id}/estado': {
      patch: {
        tags: ['Reservas'],
        summary: 'Cambiar estado operativo de una reserva (administrador u operador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['estado'],
                properties: {
                  estado: { type: 'string', enum: ['en_curso', 'completada', 'cancelada'], example: 'en_curso' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Estado actualizado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Reserva' } } } },
          400: { description: 'Estado inválido' },
          401: { description: 'No autenticado' },
          402: { description: 'Pago rechazado en talanquera al completar' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Reserva no encontrada' },
          409: { description: 'La reserva ya estaba finalizada' },
          503: { description: 'Servicio de pagos no disponible' },
        },
      },
    },
    '/api/reservas/{id}/foto-placa': {
      post: {
        tags: ['Reservas'],
        summary: 'Registrar ingreso físico subiendo foto de la placa con Multer (administrador u operador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['imagen'],
                properties: {
                  imagen: {
                    type: 'string',
                    format: 'binary',
                    description: 'Imagen JPG, PNG o WebP (máx. 2 MB)',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Ingreso registrado (`en_curso`), espacio `ocupado` y URL de foto guardada' },
          400: { description: 'Falta archivo o nombre de campo distinto a `imagen`' },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador' },
          404: { description: 'Reserva no encontrada' },
          409: { description: 'La reserva ya estaba completada o cancelada' },
          413: { description: 'Archivo supera 2 MB' },
          415: { description: 'Formato no permitido (solo JPG, PNG o WebP)' },
        },
      },
    },
    '/api/reservas/{id}/salida': {
      post: {
        tags: ['Reservas'],
        summary: 'Registrar salida con cobro en talanquera, liberar espacio y enviar recibo (administrador u operador)',
        description:
          'Cobra el tiempo real entre el ingreso registrado y la salida (redondeado a la hora siguiente, mínimo 1 hora). ' +
          'Notifica a portería (`vehiculo:saliendo`) y al cliente.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Salida procesada, `pago_ref` registrado y espacio liberado' },
          401: { description: 'No autenticado' },
          402: { description: 'Pago rechazado por superar el tope automático de talanquera' },
          403: { description: 'Requiere rol administrador u operador' },
          404: { description: 'Reserva no encontrada' },
          409: { description: 'La reserva ya estaba completada o cancelada, o aún no se registró el ingreso (no está en curso)' },
          503: { description: 'Microservicio de pagos no disponible' },
        },
      },
    },
    '/api/reservas/{id}/recibo-usd': {
      get: {
        tags: ['Reservas'],
        summary: 'Consultar valor de la reserva en COP y USD (dueño o administrador)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: 'Recibo con conversión a USD' },
          401: { description: 'No autenticado' },
          404: { description: 'Reserva no encontrada o ajena' },
        },
      },
    },

    // ==================== REPORTES ====================
    '/api/reportes/recaudo-dia': {
      get: {
        tags: ['Reportes'],
        summary: 'Reporte consolidado de recaudo y ocupación del día cacheado en Redis (administrador u operador)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Reporte diario con indicador `origen` (`cache` o `postgres`)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ReporteRecaudoDia' } } },
          },
          401: { description: 'No autenticado' },
          403: { description: 'Requiere rol administrador u operador' },
        },
      },
    },
    '/api/reportes/recaudo': {
      get: {
        tags: ['Reportes'],
        summary: 'Reporte histórico de recaudo y reservas por rango de fechas (solo administrador)',
        description:
          'Agrupa por día (hora local del core), por estado y por espacio. Por defecto devuelve los últimos 7 días; máximo 366 días.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'desde', in: 'query', schema: { type: 'string', format: 'date', example: '2026-12-01' } },
          { name: 'hasta', in: 'query', schema: { type: 'string', format: 'date', example: '2026-12-07' } },
        ],
        responses: {
          200: {
            description: 'Totales del rango, serie por día (`porDia`) y uso por espacio',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    desde: { type: 'string', format: 'date' },
                    hasta: { type: 'string', format: 'date' },
                    dias: { type: 'integer' },
                    totalRecaudado: { type: 'integer' },
                    salidasCompletadas: { type: 'integer' },
                    reservasCreadas: { type: 'integer' },
                    reservasPorEstado: { type: 'object', additionalProperties: { type: 'integer' } },
                    porDia: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          fecha: { type: 'string', format: 'date' },
                          recaudado: { type: 'integer' },
                          salidasCompletadas: { type: 'integer' },
                          reservasCreadas: { type: 'integer' },
                          reservasPorEstado: { type: 'object', additionalProperties: { type: 'integer' } },
                        },
                      },
                    },
                    usoPorEspacio: { type: 'array', items: { type: 'object' } },
                  },
                },
              },
            },
          },
          400: { description: 'Fechas inválidas, desde > hasta o rango mayor a 366 días' },
          401: { description: 'No autenticado o token revocado' },
          403: { description: 'Requiere rol administrador' },
        },
      },
    },
  },
};
