-- CreateEnum
CREATE TYPE "EstadoCuota" AS ENUM ('PENDIENTE', 'EN_REVISION', 'PAGADA', 'VENCIDA');

-- CreateEnum
CREATE TYPE "EstadoValidacionComprobante" AS ENUM ('PENDIENTE_BANCO', 'CONCILIADO_AUTO', 'DISCREPANCIA');

-- CreateTable
CREATE TABLE "Dojo" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "aliasCbu" TEXT NOT NULL,
    "cbuCvu" TEXT NOT NULL,
    "bancoPrincipal" TEXT NOT NULL,
    "emailReceptor" TEXT NOT NULL,
    "cuotaMensualBase" DECIMAL(12,2) NOT NULL,
    "diaVencimientoDefault" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dojo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alumno" (
    "id" TEXT NOT NULL,
    "dojoId" TEXT NOT NULL,
    "nombreCompleto" TEXT NOT NULL,
    "dni" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "titularesAlternativos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "diaVencimientoPersonal" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Alumno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cuota" (
    "id" TEXT NOT NULL,
    "dojoId" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "mes" INTEGER NOT NULL,
    "anio" INTEGER NOT NULL,
    "montoEsperado" DECIMAL(12,2) NOT NULL,
    "estado" "EstadoCuota" NOT NULL DEFAULT 'PENDIENTE',
    "fechaPago" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoBancario" (
    "id" TEXT NOT NULL,
    "dojoId" TEXT NOT NULL,
    "bancoOrigen" TEXT NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "remitenteNombre" TEXT NOT NULL,
    "remitenteCuitCuil" TEXT,
    "numeroOperacion" TEXT NOT NULL,
    "fechaAcreditacion" TIMESTAMP(3) NOT NULL,
    "rawTextoCorreo" TEXT NOT NULL,
    "conciliado" BOOLEAN NOT NULL DEFAULT false,
    "cuotaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoBancario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComprobanteAlumno" (
    "id" TEXT NOT NULL,
    "dojoId" TEXT NOT NULL,
    "alumnoId" TEXT NOT NULL,
    "cuotaId" TEXT NOT NULL,
    "archivoUrl" TEXT NOT NULL,
    "montoDetectado" DECIMAL(12,2) NOT NULL,
    "numeroOperacionDetectado" TEXT,
    "fechaDetectada" TIMESTAMP(3),
    "remitenteDetectado" TEXT,
    "estadoValidacion" "EstadoValidacionComprobante" NOT NULL DEFAULT 'PENDIENTE_BANCO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComprobanteAlumno_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Dojo_slug_key" ON "Dojo"("slug");

-- CreateIndex
CREATE INDEX "Dojo_slug_idx" ON "Dojo"("slug");

-- CreateIndex
CREATE INDEX "Alumno_dojoId_activo_idx" ON "Alumno"("dojoId", "activo");

-- CreateIndex
CREATE INDEX "Alumno_dojoId_nombreCompleto_idx" ON "Alumno"("dojoId", "nombreCompleto");

-- CreateIndex
CREATE UNIQUE INDEX "Alumno_dojoId_dni_key" ON "Alumno"("dojoId", "dni");

-- CreateIndex
CREATE INDEX "Cuota_dojoId_mes_anio_estado_idx" ON "Cuota"("dojoId", "mes", "anio", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "Cuota_alumnoId_mes_anio_key" ON "Cuota"("alumnoId", "mes", "anio");

-- CreateIndex
CREATE INDEX "MovimientoBancario_dojoId_conciliado_fechaAcreditacion_idx" ON "MovimientoBancario"("dojoId", "conciliado", "fechaAcreditacion");

-- CreateIndex
CREATE UNIQUE INDEX "MovimientoBancario_dojoId_numeroOperacion_key" ON "MovimientoBancario"("dojoId", "numeroOperacion");

-- CreateIndex
CREATE INDEX "ComprobanteAlumno_dojoId_estadoValidacion_idx" ON "ComprobanteAlumno"("dojoId", "estadoValidacion");

-- CreateIndex
CREATE INDEX "ComprobanteAlumno_cuotaId_idx" ON "ComprobanteAlumno"("cuotaId");

-- AddForeignKey
ALTER TABLE "Alumno" ADD CONSTRAINT "Alumno_dojoId_fkey" FOREIGN KEY ("dojoId") REFERENCES "Dojo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cuota" ADD CONSTRAINT "Cuota_dojoId_fkey" FOREIGN KEY ("dojoId") REFERENCES "Dojo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cuota" ADD CONSTRAINT "Cuota_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoBancario" ADD CONSTRAINT "MovimientoBancario_dojoId_fkey" FOREIGN KEY ("dojoId") REFERENCES "Dojo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoBancario" ADD CONSTRAINT "MovimientoBancario_cuotaId_fkey" FOREIGN KEY ("cuotaId") REFERENCES "Cuota"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComprobanteAlumno" ADD CONSTRAINT "ComprobanteAlumno_dojoId_fkey" FOREIGN KEY ("dojoId") REFERENCES "Dojo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComprobanteAlumno" ADD CONSTRAINT "ComprobanteAlumno_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComprobanteAlumno" ADD CONSTRAINT "ComprobanteAlumno_cuotaId_fkey" FOREIGN KEY ("cuotaId") REFERENCES "Cuota"("id") ON DELETE CASCADE ON UPDATE CASCADE;
