// Datos de arranque del Sistema de Gestión de Parqueaderos.
// Se puede ejecutar muchas veces sin duplicar información gracias a upsert.
import bcrypt from 'bcrypt';
import { prisma } from '../src/db.js';

async function main() {
  console.log('Iniciando carga de datos semilla (seed) con upsert...');

  // Asegurar índices UNIQUE en PostgreSQL para que ON CONFLICT (upsert) funcione sin duplicar filas
  await prisma.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "usuarios_correo_key" ON "usuarios"("correo")');
  await prisma.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "espacios_numero_key" ON "espacios"("numero")');
  await prisma.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "vehiculos_placa_key" ON "vehiculos"("placa")');
  await prisma.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "tarifas_tipo_vehiculo_key" ON "tarifas"("tipo_vehiculo")');

  const hashAdmin = await bcrypt.hash('admin123', 10);
  const hashCliente = await bcrypt.hash('cliente123', 10);

  // 1. Usuarios iniciales (upsert por correo @unique, con contraseña hasheada con bcrypt)
  const usuarios = [
    {
      nombre: 'Administrador Principal',
      correo: 'admin@parqueadero.com',
      password: hashAdmin,
      rol: 'administrador',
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

  console.log('Seed completado: 3 usuarios, 6 espacios, 3 tarifas y 3 vehículos');
}

main()
  .catch((error) => {
    console.error('Error durante el seed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
