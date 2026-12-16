ALTER TABLE shifts
    ADD COLUMN IF NOT EXISTS botol_dibawa INTEGER NOT NULL DEFAULT 0 CHECK (botol_dibawa >= 0),
    ADD COLUMN IF NOT EXISTS botol_sisa INTEGER CHECK (botol_sisa BETWEEN 0 AND botol_dibawa);
