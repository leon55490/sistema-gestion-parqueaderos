-- Migración (Semana 11): comprobante de pago (pago_ref) emitido por el microservicio de pagos al salir

ALTER TABLE "reservas"
    ADD COLUMN IF NOT EXISTS "pago_ref" TEXT;

ALTER TABLE "entrada_salida"
    ADD COLUMN IF NOT EXISTS "pago_ref" TEXT;
