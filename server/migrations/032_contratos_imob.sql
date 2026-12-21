-- Contratos de vendas ou compras da imobiliária (separados dos contratos de terceirizados / empreitadas).
CREATE TABLE contratosImob (
  id TEXT PRIMARY KEY, comprador TEXT NOT NULL, vendedor TEXT NOT NULL DEFAULT '', objeto TEXT NOT NULL,
  telefone TEXT NOT NULL DEFAULT '', valorC BIGINT NOT NULL DEFAULT 0 CHECK (valorC >= 0), data TEXT,
  situacao TEXT NOT NULL DEFAULT 'Em negociação', obs TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1, versao INTEGER NOT NULL DEFAULT 1,
  criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE INDEX ix_contratosimob_data ON contratosImob(data);
