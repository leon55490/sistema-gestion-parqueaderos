-- CreateEnum
CREATE TYPE "tipo_vehiculo" AS ENUM ('carro', 'moto', 'vicicleta', 'bicicleta');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nombre" TEXT,
    "correo" TEXT,
    "rol" TEXT,
    "password" TEXT,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehiculos" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "placa" TEXT,
    "marca" TEXT,
    "modelo" TEXT,
    "color" TEXT,
    "tipo" "tipo_vehiculo" NOT NULL,

    CONSTRAINT "vehiculos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "espacios" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "numero" TEXT,
    "tipo" "tipo_vehiculo",
    "estado" TEXT,
    "ubicacion" TEXT,

    CONSTRAINT "espacios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarifas" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tipo_vehiculo" "tipo_vehiculo",
    "precio_hora" DECIMAL,
    "precio_dia" DECIMAL,
    "fecha_inicio" TIMESTAMPTZ(6),
    "fecha_fin" TIMESTAMPTZ(6),

    CONSTRAINT "tarifas_pkey" PRIMARY KEY ("id")
);

-- CreateTable (Relación 1-N con usuarios y vehiculos)
CREATE TABLE "reservas" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_id" BIGINT,
    "vehiculo_id" BIGINT,
    "fecha_inicio" TIMESTAMPTZ(6),
    "fecha_fin" TIMESTAMPTZ(6),
    "estado" TEXT,

    CONSTRAINT "reservas_pkey" PRIMARY KEY ("id")
);

-- CreateTable (Tabla intermedia explícita N-M entre reservas, espacios y tarifas)
CREATE TABLE "reserva_espacio" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reserva_id" BIGINT,
    "espacio_id" BIGINT,
    "tarifa_id" BIGINT,
    "precio_aplicado" DECIMAL,
    "fecha_reserva" TIMESTAMPTZ(6),

    CONSTRAINT "reserva_espacio_pkey" PRIMARY KEY ("id")
);

-- CreateTable (Relación 1-N con reservas)
CREATE TABLE "entrada_salida" (
    "id" BIGSERIAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reserva_id" BIGINT,
    "fecha_entrada" TIMESTAMPTZ(6),
    "fecha_salida" TIMESTAMPTZ(6),
    "costo_total" DECIMAL,

    CONSTRAINT "entrada_salida_pkey" PRIMARY KEY ("id")
);

-- CreateIndex (@unique para permitir upsert idempotente en seed.js)
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");
CREATE UNIQUE INDEX "vehiculos_placa_key" ON "vehiculos"("placa");
CREATE UNIQUE INDEX "espacios_numero_key" ON "espacios"("numero");
CREATE UNIQUE INDEX "tarifas_tipo_vehiculo_key" ON "tarifas"("tipo_vehiculo");

-- AddForeignKey (Relación 1-N: un usuario tiene muchas reservas -> la FK usuario_id vive en "reservas")
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey (Relación 1-N: un vehículo tiene muchas reservas -> la FK vehiculo_id vive en "reservas")
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_vehiculo_id_fkey"
    FOREIGN KEY ("vehiculo_id") REFERENCES "vehiculos"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey (Relación N-M entre reservas, espacios y tarifas -> vive en la tabla intermedia "reserva_espacio" con 3 FKs)
ALTER TABLE "reserva_espacio" ADD CONSTRAINT "reserva_espacio_reserva_id_fkey"
    FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reserva_espacio" ADD CONSTRAINT "reserva_espacio_espacio_id_fkey"
    FOREIGN KEY ("espacio_id") REFERENCES "espacios"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "reserva_espacio" ADD CONSTRAINT "reserva_espacio_tarifa_id_fkey"
    FOREIGN KEY ("tarifa_id") REFERENCES "tarifas"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey (Relación 1-N: una reserva registra entradas/salidas -> la FK reserva_id vive en "entrada_salida")
ALTER TABLE "entrada_salida" ADD CONSTRAINT "entrada_salida_reserva_id_fkey"
    FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
