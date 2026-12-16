CREATE TABLE IF NOT EXISTS transaction_spreadsheet_sync (
    transaction_id VARCHAR(15) PRIMARY KEY,
    version        BIGINT NOT NULL DEFAULT 1,
    synced_version BIGINT NOT NULL DEFAULT 0,
    attempts       INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    locked_until   TIMESTAMP WITH TIME ZONE,
    lock_token     VARCHAR(36),
    last_error     TEXT,
    last_synced_at TIMESTAMP WITH TIME ZONE,
    updated_at     TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CHECK (version >= 1),
    CHECK (synced_version >= 0)
);

CREATE INDEX IF NOT EXISTS idx_tx_sheet_pending
    ON transaction_spreadsheet_sync(next_attempt_at, updated_at)
    WHERE version > synced_version;

INSERT INTO transaction_spreadsheet_sync (transaction_id)
SELECT transaction_id FROM transactions
ON CONFLICT (transaction_id) DO NOTHING;
