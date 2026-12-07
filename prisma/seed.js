// Datos de arranque del Sistema de Gestión de Parqueaderos.
// Se puede ejecutar muchas veces sin duplicar información gracias a upsert.
import bcrypt from 'bcrypt';
import { prisma } from '../src/db.js';

async function main() {
  console.log('Iniciando carga de datos semilla (seed) con upsert...');

  // Sincronizar de forma idempotente los ENUMs, tipos INTEGER y columnas nuevas en Supabase
  const sentenciasEsquema = [
    `DO $$ BEGIN
      CREATE TYPE "rol_usuario" AS ENUM ('cliente', 'administrador');
    EXCEPTION WHEN duplicate_object THEN null; END $$;`,

    // Rol de portería (equivale a la migración 20261207000000_rol_operador; idempotente para bases sin migrate)
    `ALTER TYPE "rol_usuario" ADD VALUE IF NOT EXISTS 'operador';`,

    `DO $$ BEGIN
      CREATE TYPE "estado_espacio" AS ENUM ('libre', 'ocupado', 'reservado', 'mantenimiento');
    EXCEPTION WHEN duplicate_object THEN null; END $$;`,

    `DO $$ BEGIN
      CREATE TYPE "estado_reserva" AS ENUM ('activa', 'en_curso', 'completada', 'cancelada');
    EXCEPTION WHEN duplicate_object THEN null; END $$;`,

    `DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'usuarios' AND column_name = 'rol' AND udt_name <> 'rol_usuario'
      ) THEN
        ALTER TABLE "usuarios" ALTER COLUMN "rol" DROP DEFAULT;
        ALTER TABLE "usuarios"
          ALTER COLUMN "rol" TYPE "rol_usuario"
          USING (
            CASE
              WHEN LOWER("rol"::text) IN ('administrador', 'admin') THEN 'administrador'::"rol_usuario"
              ELSE 'cliente'::"rol_usuario"
            END
          );
        ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DEFAULT 'cliente'::"rol_usuario";
      END IF;
    END $$;`,

    `DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'espacios' AND column_name = 'estado' AND udt_name <> 'estado_espacio'
      ) THEN
        ALTER TABLE "espacios" ALTER COLUMN "estado" DROP DEFAULT;
        ALTER TABLE "espacios"
          ALTER COLUMN "estado" TYPE "estado_espacio"
          USING (
            CASE
              WHEN LOWER("estado"::text) IN ('libre', 'ocupado', 'reservado', 'mantenimiento')
                THEN LOWER("estado"::text)::"estado_espacio"
              ELSE 'libre'::"estado_espacio"
            END
          );
        ALTER TABLE "espacios" ALTER COLUMN "estado" SET DEFAULT 'libre'::"estado_espacio";
      END IF;
    END $$;`,

    `DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservas' AND column_name = 'estado' AND udt_name <> 'estado_reserva'
      ) THEN
        ALTER TABLE "reservas" ALTER COLUMN "estado" DROP DEFAULT;
        ALTER TABLE "reservas"
          ALTER COLUMN "estado" TYPE "estado_reserva"
          USING (
            CASE
              WHEN LOWER("estado"::text) IN ('activa', 'en_curso', 'completada', 'cancelada')
                THEN LOWER("estado"::text)::"estado_reserva"
              ELSE 'activa'::"estado_reserva"
            END
          );
        ALTER TABLE "reservas" ALTER COLUMN "estado" SET DEFAULT 'activa'::"estado_reserva";
      END IF;
    END $$;`,

    `ALTER TABLE "tarifas"
      ALTER COLUMN "precio_hora" TYPE INTEGER USING ROUND("precio_hora"::numeric)::INTEGER,
      ALTER COLUMN "precio_dia" TYPE INTEGER USING ROUND("precio_dia"::numeric)::INTEGER;`,

    `ALTER TABLE "reserva_espacio"
      ALTER COLUMN "precio_aplicado" TYPE INTEGER USING ROUND("precio_aplicado"::numeric)::INTEGER,
      ALTER COLUMN "fecha_reserva" SET DEFAULT CURRENT_TIMESTAMP;`,

    `ALTER TABLE "entrada_salida"
      ALTER COLUMN "costo_total" TYPE INTEGER USING ROUND("costo_total"::numeric)::INTEGER,
      ALTER COLUMN "fecha_entrada" SET DEFAULT CURRENT_TIMESTAMP;`,

    `ALTER TABLE "vehiculos" ADD COLUMN IF NOT EXISTS "usuario_id" BIGINT;`,

    `DO $$ BEGIN
      ALTER TABLE "vehiculos" ADD CONSTRAINT "vehiculos_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
    EXCEPTION WHEN duplicate_object THEN null; END $$;`,

    `ALTER TABLE "reservas" ADD COLUMN IF NOT EXISTS "foto_placa_url" TEXT;`,
    `ALTER TABLE "entrada_salida" ADD COLUMN IF NOT EXISTS "foto_placa_url" TEXT;`,
    `ALTER TABLE "reservas" ADD COLUMN IF NOT EXISTS "pago_ref" TEXT;`,
    `ALTER TABLE "entrada_salida" ADD COLUMN IF NOT EXISTS "pago_ref" TEXT;`,

    `CREATE UNIQUE INDEX IF NOT EXISTS "usuarios_correo_key" ON "usuarios"("correo");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "espacios_numero_key" ON "espacios"("numero");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "vehiculos_placa_key" ON "vehiculos"("placa");`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "tarifas_tipo_vehiculo_key" ON "tarifas"("tipo_vehiculo");`,
  ];

  for (const sql of sentenciasEsquema) {
    await prisma.$executeRawUnsafe(sql);
  }

  const hashAdmin = await bcrypt.hash('admin123', 10);
  const hashCliente = await bcrypt.hash('cliente123', 10);
  const hashOperador = await bcrypt.hash('operador123', 10);

  // 1. Usuarios iniciales (upsert por correo @unique, con contraseña hasheada con bcrypt)
  const usuarios = [
    {
      nombre: 'Administrador Principal',
      correo: 'admin@parqueadero.com',
      password: hashAdmin,
      rol: 'administrador',
    },
    {
      nombre: 'Operador de Portería',
      correo: 'operador@parqueadero.com',
      password: hashOperador,
      rol: 'operador',
    },
    {
      nombre: 'Carlos Pérez',
      correo: 'carlos@cliente.com',
      password: hashCliente,
      rol: 'cliente',
    },
    {
      nombre: 'María Gómez',
      correo: 'maria@cliente.com',
      password: hashCliente,
      rol: 'cliente',
    },
  ];

  const usuariosPorCorreo = {};
  for (const u of usuarios) {
    const registro = await prisma.usuarios.upsert({
      where: { correo: u.correo },
      update: {
        nombre: u.nombre,
        password: u.password,
        rol: u.rol,
      },
      create: u,
    });
    usuariosPorCorreo[u.correo] = registro;
  }

  // 2. Espacios iniciales (upsert por numero @unique)
  const espacios = [
    { numero: 'A-01', tipo: 'carro', estado: 'libre', ubicacion: 'Piso 1 - Norte' },
    { numero: 'A-02', tipo: 'carro', estado: 'ocupado', ubicacion: 'Piso 1 - Norte' },
    { numero: 'A-03', tipo: 'carro', estado: 'reservado', ubicacion: 'Piso 1 - Sur' },
    { numero: 'M-01', tipo: 'moto', estado: 'libre', ubicacion: 'Piso 1 - Este' },
    { numero: 'M-02', tipo: 'moto', estado: 'libre', ubicacion: 'Piso 1 - Este' },
    { numero: 'B-01', tipo: 'bicicleta', estado: 'libre', ubicacion: 'Entrada Principal' },
  ];

  for (const e of espacios) {
    await prisma.espacios.upsert({
      where: { numero: e.numero },
      update: {
        tipo: e.tipo,
        estado: e.estado,
        ubicacion: e.ubicacion,
      },
      create: e,
    });
  }

  // 3. Tarifas iniciales por tipo de vehículo (upsert por tipo_vehiculo @unique)
  const tarifas = [
    {
      tipo_vehiculo: 'carro',
      precio_hora: 4000,
      precio_dia: 25000,
      fecha_inicio: new Date('2026-01-01T00:00:00Z'),
    },
    {
      tipo_vehiculo: 'moto',
      precio_hora: 2000,
      precio_dia: 12000,
      fecha_inicio: new Date('2026-01-01T00:00:00Z'),
    },
    {
      tipo_vehiculo: 'bicicleta',
      precio_hora: 1000,
      precio_dia: 5000,
      fecha_inicio: new Date('2026-01-01T00:00:00Z'),
    },
  ];

  for (const t of tarifas) {
    await prisma.tarifas.upsert({
      where: { tipo_vehiculo: t.tipo_vehiculo },
      update: {
        precio_hora: t.precio_hora,
        precio_dia: t.precio_dia,
      },
      create: t,
    });
  }

  // 4. Vehículos iniciales (upsert por placa @unique, asociados a su propietario)
  const vehiculos = [
    {
      placa: 'ABC-123',
      marca: 'Mazda',
      modelo: '3',
      color: 'Rojo',
      tipo: 'carro',
      usuario_id: usuariosPorCorreo['carlos@cliente.com'].id,
    },
    {
      placa: 'XYZ-98D',
      marca: 'Yamaha',
      modelo: 'FZ',
      color: 'Negro',
      tipo: 'moto',
      usuario_id: usuariosPorCorreo['carlos@cliente.com'].id,
    },
    {
      placa: 'BICI-01',
      marca: 'GW',
      modelo: 'Hyena',
      color: 'Azul',
      tipo: 'bicicleta',
      usuario_id: usuariosPorCorreo['maria@cliente.com'].id,
    },
  ];

  for (const v of vehiculos) {
    await prisma.vehiculos.upsert({
      where: { placa: v.placa },
      update: {
        marca: v.marca,
        modelo: v.modelo,
        color: v.color,
        tipo: v.tipo,
        usuario_id: v.usuario_id,
      },
      create: v,
    });
  }

  console.log('Seed completado: 4 usuarios, 6 espacios, 3 tarifas y 3 vehículos');
}

main()
  .catch((error) => {
    console.error('Error durante el seed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
