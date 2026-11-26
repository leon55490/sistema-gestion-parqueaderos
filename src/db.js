// src/db.js — Única instancia de PrismaClient para toda la app
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';

if (!process.env.DATABASE_URL) {
  throw new Error('Falta DATABASE_URL en el archivo .env');
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

// Semana 9: sin log de SQL en consola para visualizar con claridad los correos (Ethereal) y avisos externos.
// Si quieres volver a ver el SQL: new PrismaClient({ adapter, log: ['query', 'warn', 'error'] })
export const prisma = new PrismaClient({ adapter });
