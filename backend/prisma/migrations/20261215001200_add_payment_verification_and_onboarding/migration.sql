-- CreateEnum
CREATE TYPE "EstadoVerificacionPago" AS ENUM ('EN_VERIFICACION', 'VERIFICADO', 'ALERTA_NO_ENCONTRADO', 'ALERTA_DUPLICADO', 'RECHAZADO');

-- AlterTable
ALTER TABLE "ComprobanteAlumno" ADD COLUMN     "estadoVerificacion" "EstadoVerificacionPago" NOT NULL DEFAULT 'EN_VERIFICACION',
ADD COLUMN     "fechaLimiteReporte" TIMESTAMP(3),
ADD COLUMN     "motivoRechazo" TEXT,
ADD COLUMN     "referenciaBancaria" TEXT,
ADD COLUMN     "verificadoEn" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Cuota" ADD COLUMN     "estadoVerificacion" "EstadoVerificacionPago" NOT NULL DEFAULT 'EN_VERIFICACION',
ADD COLUMN     "fechaLimiteReporte" TIMESTAMP(3),
ADD COLUMN     "motivoRechazo" TEXT,
ADD COLUMN     "referenciaBancaria" TEXT,
ADD COLUMN     "verificadoEn" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Dojo" ADD COLUMN     "nombreEncargado" TEXT,
ADD COLUMN     "onboardingCompletado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pagoMovilBanco" TEXT,
ADD COLUMN     "pagoMovilCedula" TEXT,
ADD COLUMN     "pagoMovilTelefono" TEXT;

-- CreateIndex
CREATE INDEX "ComprobanteAlumno_dojoId_estadoVerificacion_idx" ON "ComprobanteAlumno"("dojoId", "estadoVerificacion");

-- CreateIndex
CREATE INDEX "ComprobanteAlumno_referenciaBancaria_idx" ON "ComprobanteAlumno"("referenciaBancaria");

-- CreateIndex
CREATE INDEX "ComprobanteAlumno_dojoId_referenciaBancaria_idx" ON "ComprobanteAlumno"("dojoId", "referenciaBancaria");

-- CreateIndex
CREATE INDEX "Cuota_dojoId_estadoVerificacion_idx" ON "Cuota"("dojoId", "estadoVerificacion");

-- CreateIndex
CREATE INDEX "Cuota_referenciaBancaria_idx" ON "Cuota"("referenciaBancaria");

-- CreateIndex
CREATE INDEX "Cuota_dojoId_referenciaBancaria_idx" ON "Cuota"("dojoId", "referenciaBancaria");
