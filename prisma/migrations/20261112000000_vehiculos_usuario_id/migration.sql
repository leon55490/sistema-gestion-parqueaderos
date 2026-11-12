-- Migración: agregar relación 1:N entre usuarios y vehiculos (usuario_id FK)

-- AlterTable: agregar columna usuario_id a vehiculos
ALTER TABLE "vehiculos"
    ADD COLUMN IF NOT EXISTS "usuario_id" BIGINT;

-- AddForeignKey: un usuario posee muchos vehículos -> la FK usuario_id vive en "vehiculos"
DO $$ BEGIN
    ALTER TABLE "vehiculos" ADD CONSTRAINT "vehiculos_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
