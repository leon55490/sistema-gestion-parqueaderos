// prisma/seed.js — Carga de datos iniciales en Supabase
import { prisma } from '../src/db.js';

async function main() {
  console.log('Iniciando carga de datos semilla (seed)...');

  // 1. Usuarios iniciales
  const usuarios = [
    {
      nombre: 'Administrador Principal',
      correo: 'admin@parqueadero.com',
      password: 'admin123',
      rol: 'administrador'
    },
    {
      nombre: 'Carlos Pérez',
      correo: 'carlos@cliente.com',
      password: 'cliente123',
      rol: 'cliente'
    },
    {
      nombre: 'María Gómez',
      correo: 'maria@cliente.com',
      password: 'cliente123',
      rol: 'cliente'
    }
  ];

  for (const u of usuarios) {
    const existe = await prisma.usuarios.findFirst({
      where: { correo: u.correo }
    });
    if (!existe) {
      await prisma.usuarios.create({ data: u });
      console.log(`Usuario creado: ${u.correo}`);
    }
  }

  // 2. Espacios iniciales
  const espacios = [
    { numero: 'A-01', tipo: 'carro', estado: 'libre', ubicacion: 'Piso 1 - Norte' },
    { numero: 'A-02', tipo: 'carro', estado: 'ocupado', ubicacion: 'Piso 1 - Norte' },
    { numero: 'A-03', tipo: 'carro', estado: 'reservado', ubicacion: 'Piso 1 - Sur' },
    { numero: 'M-01', tipo: 'moto', estado: 'libre', ubicacion: 'Piso 1 - Este' },
    { numero: 'M-02', tipo: 'moto', estado: 'libre', ubicacion: 'Piso 1 - Este' },
    { numero: 'B-01', tipo: 'bicicleta', estado: 'libre', ubicacion: 'Entrada Principal' },
  ];

  for (const e of espacios) {
    const existe = await prisma.espacios.findFirst({
      where: { numero: e.numero }
    });
    if (!existe) {
      await prisma.espacios.create({ data: e });
      console.log(`Espacio creado: ${e.numero}`);
    }
  }

  console.log('Seed completado con éxito!');
}

main()
  .catch((e) => {
    console.error('Error durante el seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
