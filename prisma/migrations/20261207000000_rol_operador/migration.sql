-- Migración: rol 'operador' para el personal de portería (ingresos, salidas y cobros sin administrar el sistema)
ALTER TYPE "rol_usuario" ADD VALUE IF NOT EXISTS 'operador';
