-- AlterTable
ALTER TABLE "ComprobanteAlumno" ADD COLUMN     "documentoPagador" TEXT,
ADD COLUMN     "telefonoPagador" TEXT;

-- AlterTable
ALTER TABLE "Dojo" ADD COLUMN     "imapHost" TEXT,
ADD COLUMN     "imapPassEncrypted" TEXT,
ADD COLUMN     "imapPort" INTEGER,
ADD COLUMN     "imapUser" TEXT;
