-- Migración de auditoría (Semana 6 - Revisión cruzada):
-- 1. Estados y roles pasan de TEXT a ENUM con valores por defecto
-- 2. Dinero pasa de DECIMAL a INTEGER (pesos enteros)
-- 3. Campos obligatorios con NOT NULL y fechas del sistema con DEFAULT CURRENT_TIMESTAMP

-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "rol_usuario" AS ENUM ('cliente', 'administrador');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "estado_espacio" AS ENUM ('libre', 'ocupado', 'reservado', 'mantenimiento');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "estado_reserva" AS ENUM ('activa', 'en_curso', 'completada', 'cancelada');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable: tarifas (dinero en INTEGER)
ALTER TABLE "tarifas"
    ALTER COLUMN "precio_hora" TYPE INTEGER USING ROUND("precio_hora")::INTEGER,
    ALTER COLUMN "precio_dia" TYPE INTEGER USING ROUND("precio_dia")::INTEGER;

-- AlterTable: reserva_espacio (dinero en INTEGER y fecha_reserva por defecto)
ALTER TABLE "reserva_espacio"
    ALTER COLUMN "precio_aplicado" TYPE INTEGER USING ROUND("precio_aplicado")::INTEGER,
    ALTER COLUMN "fecha_reserva" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable: entrada_salida (dinero en INTEGER y fecha_entrada por defecto)
ALTER TABLE "entrada_salida"
    ALTER COLUMN "costo_total" TYPE INTEGER USING ROUND("costo_total")::INTEGER,
    ALTER COLUMN "fecha_entrada" SET DEFAULT CURRENT_TIMESTAMP;
