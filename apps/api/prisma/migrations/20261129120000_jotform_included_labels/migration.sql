ALTER TABLE "jotform_accounts" ADD COLUMN "includedLabelIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], ADD COLUMN "labelSelectionMode" TEXT NOT NULL DEFAULT 'exclude';
