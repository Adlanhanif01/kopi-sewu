CREATE TABLE IF NOT EXISTS transaction_void_requests (
    request_id     SERIAL PRIMARY KEY,
    transaction_id VARCHAR(15) NOT NULL,
    shift_id       VARCHAR(20) NOT NULL,
    cart_id        VARCHAR(10) NOT NULL,
    detail         TEXT NOT NULL,
    reason         TEXT NOT NULL,
    requested_by   VARCHAR(15),
    status         VARCHAR(10) NOT NULL DEFAULT 'pending',
    decided_by     VARCHAR(15),
    decided_at     TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
