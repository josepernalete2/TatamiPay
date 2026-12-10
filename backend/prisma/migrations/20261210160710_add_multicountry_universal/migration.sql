-- AlterTable
ALTER TABLE "Dojo" ADD COLUMN     "datosTransferenciaLabel" TEXT NOT NULL DEFAULT 'Pago Móvil / Cuenta Bancaria',
ADD COLUMN     "identificadorFiscalLabel" TEXT NOT NULL DEFAULT 'Cédula / RIF',
ADD COLUMN     "moneda" TEXT NOT NULL DEFAULT 'USD',
ADD COLUMN     "pais" TEXT NOT NULL DEFAULT 'VE';

-- AlterTable
ALTER TABLE "MovimientoBancario" ADD COLUMN     "moneda" TEXT NOT NULL DEFAULT 'USD';
