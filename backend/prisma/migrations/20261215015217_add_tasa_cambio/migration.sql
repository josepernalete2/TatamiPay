-- CreateTable
CREATE TABLE "TasaCambio" (
    "id" TEXT NOT NULL,
    "pais" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "valor" DECIMAL(14,4) NOT NULL,
    "monedaDestino" TEXT NOT NULL,
    "fuente" TEXT NOT NULL DEFAULT 'dolarapi',
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TasaCambio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TasaCambio_pais_idx" ON "TasaCambio"("pais");

-- CreateIndex
CREATE UNIQUE INDEX "TasaCambio_pais_codigo_key" ON "TasaCambio"("pais", "codigo");
