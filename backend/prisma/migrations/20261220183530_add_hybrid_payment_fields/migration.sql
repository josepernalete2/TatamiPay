-- AlterTable
ALTER TABLE "ComprobanteAlumno" ADD COLUMN     "aprobadoManualmente" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "bancoOrigen" TEXT,
ADD COLUMN     "metodoPago" TEXT,
ADD COLUMN     "observaciones" TEXT;
