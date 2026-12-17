-- Encomendas de fim de ano feitas pela página /encomendas-fim-de-ano.
-- O pedido é gravado aqui e abre pronto no WhatsApp; a equipe acompanha em /admin/encomendas.
CREATE TABLE encomendas (
  id          INTEGER PRIMARY KEY,
  codigo      TEXT NOT NULL UNIQUE,      -- AJ-XXXX, o mesmo que vai na mensagem do WhatsApp
  campanha    TEXT NOT NULL,             -- ex.: fim-de-ano-2026
  nome        TEXT NOT NULL,
  whatsapp    TEXT NOT NULL,             -- normalizado (+55…)
  retirada    TEXT NOT NULL,             -- AAAA-MM-DD pedida pelo cliente (a equipe pode ajustar)
  itens       TEXT NOT NULL,             -- JSON: [{ id, nome, qtd, quantidade, unitario, subtotal }]
  total       REAL NOT NULL,
  observacoes TEXT,
  status      TEXT NOT NULL DEFAULT 'novo'
              CHECK (status IN ('novo', 'confirmado', 'pronto', 'entregue', 'cancelado')),
  pago        INTEGER NOT NULL DEFAULT 0,
  notas       TEXT,
  origem      TEXT,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_encomendas_status ON encomendas(status, retirada);
CREATE INDEX idx_encomendas_whatsapp ON encomendas(whatsapp, criado_em);
