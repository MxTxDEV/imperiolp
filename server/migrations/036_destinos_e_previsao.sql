-- Destinação dos gastos (unidade, setor, evento, projeto...): identifica o que não é de uma obra. E conta bancária prevista no título.
CREATE TABLE destinos (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'Unidade' CHECK (tipo IN ('Unidade','Setor','Evento','Treinamento','Projeto','Outro')),
  resp TEXT NOT NULL DEFAULT '', obs TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1, versao INTEGER NOT NULL DEFAULT 1,
  criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE UNIQUE INDEX ux_destinos_nome ON destinos(lower(nome));
ALTER TABLE contas ADD COLUMN destinoId TEXT REFERENCES destinos(id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE contas ADD COLUMN bancoPrevistoId TEXT REFERENCES bancos(id) DEFERRABLE INITIALLY IMMEDIATE;
CREATE INDEX ix_contas_destino ON contas(destinoId);
