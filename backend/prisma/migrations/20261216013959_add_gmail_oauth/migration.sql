-- AlterTable
ALTER TABLE "Dojo" ADD COLUMN     "gmailAccessToken" TEXT,
ADD COLUMN     "gmailConectado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gmailEmail" TEXT,
ADD COLUMN     "gmailRefreshToken" TEXT,
ADD COLUMN     "gmailTokenExpiry" TIMESTAMP(3),
ADD COLUMN     "gmailUltimoChequeo" TIMESTAMP(3);
