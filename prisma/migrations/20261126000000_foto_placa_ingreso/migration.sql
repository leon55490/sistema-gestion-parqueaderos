-- Migración (Semana 9): sincronizar ENUMs en columnas existentes y agregar foto_placa_url para el ingreso

DO $$ BEGIN
    CREATE TYPE "rol_usuario" AS ENUM ('cliente', 'administrador');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "estado_espacio" AS ENUM ('libre', 'ocupado', 'reservado', 'mantenimiento');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "estado_reserva" AS ENUM ('activa', 'en_curso', 'completada', 'cancelada');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'usuarios' AND column_name = 'rol' AND udt_name <> 'rol_usuario'
    ) THEN
        ALTER TABLE "usuarios" ALTER COLUMN "rol" DROP DEFAULT;
        ALTER TABLE "usuarios"
            ALTER COLUMN "rol" TYPE "rol_usuario"
            USING (CASE WHEN LOWER("rol"::text) IN ('administrador', 'admin') THEN 'administrador'::"rol_usuario" ELSE 'cliente'::"rol_usuario" END);
        ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DEFAULT 'cliente'::"rol_usuario";
    END IF;
END $$;

DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'espacios' AND column_name = 'estado' AND udt_name <> 'estado_espacio'
    ) THEN
        ALTER TABLE "espacios" ALTER COLUMN "estado" DROP DEFAULT;
        ALTER TABLE "espacios"
            ALTER COLUMN "estado" TYPE "estado_espacio"
            USING (CASE WHEN LOWER("estado"::text) IN ('libre', 'ocupado', 'reservado', 'mantenimiento') THEN LOWER("estado"::text)::"estado_espacio" ELSE 'libre'::"estado_espacio" END);
        ALTER TABLE "espacios" ALTER COLUMN "estado" SET DEFAULT 'libre'::"estado_espacio";
    END IF;
END $$;

DO $$ BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reservas' AND column_name = 'estado' AND udt_name <> 'estado_reserva'
    ) THEN
        ALTER TABLE "reservas" ALTER COLUMN "estado" DROP DEFAULT;
        ALTER TABLE "reservas"
            ALTER COLUMN "estado" TYPE "estado_reserva"
            USING (CASE WHEN LOWER("estado"::text) IN ('activa', 'en_curso', 'completada', 'cancelada') THEN LOWER("estado"::text)::"estado_reserva" ELSE 'activa'::"estado_reserva" END);
        ALTER TABLE "reservas" ALTER COLUMN "estado" SET DEFAULT 'activa'::"estado_reserva";
    END IF;
END $$;

ALTER TABLE "reservas"
    ADD COLUMN IF NOT EXISTS "foto_placa_url" TEXT;

ALTER TABLE "entrada_salida"
    ADD COLUMN IF NOT EXISTS "foto_placa_url" TEXT;
