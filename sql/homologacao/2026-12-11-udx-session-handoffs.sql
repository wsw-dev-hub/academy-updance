-- Aplicar somente no banco de destino confirmado. Não migrar sessões legadas.
CREATE TABLE IF NOT EXISTS udx_session_handoffs (
  token_hash TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL,
  destination_origin TEXT NOT NULL,
  next_url TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_udx_session_handoffs_expiry ON udx_session_handoffs(expires_at);
