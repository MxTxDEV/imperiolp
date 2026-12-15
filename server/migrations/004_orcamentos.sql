-- Orçamentos de materiais (cotação): escolhem-se os materiais, depois os fornecedores, e cada fornecedor informa preço por material e frete.
-- Dinheiro em centavos (colunas terminadas em C). Totais e "quem compensa mais" NUNCA são colunas: saem de public/js/orcamento-calc.js.
-- nome/unidade do material e nome do fornecedor são retratos do momento em que o orçamento foi salvo (documento estável).

CREATE TABLE orcamentos (
  id TEXT PRIMARY KEY, numero INTEGER NOT NULL, titulo TEXT NOT NULL,
  obraId TEXT REFERENCES obras(id) DEFERRABLE INITIALLY IMMEDIATE,
  status TEXT NOT NULL DEFAULT 'Em cotação' CHECK (status IN ('Em cotação','Fechado')),
  validade TEXT, obs TEXT NOT NULL DEFAULT '',
  versao INTEGER NOT NULL DEFAULT 1, criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE UNIQUE INDEX ux_orcamentos_numero ON orcamentos(numero);
CREATE TABLE orcamentoItens (
  id TEXT PRIMARY KEY, orcId TEXT NOT NULL REFERENCES orcamentos(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  matId TEXT REFERENCES materiais(id) DEFERRABLE INITIALLY IMMEDIATE, nome TEXT NOT NULL, unidade TEXT NOT NULL,
  qtd DOUBLE PRECISION NOT NULL CHECK (qtd > 0), ordem INTEGER NOT NULL
);
CREATE INDEX ix_orcitens_orc ON orcamentoItens(orcId, ordem);
CREATE TABLE orcamentoForns (
  id TEXT PRIMARY KEY, orcId TEXT NOT NULL REFERENCES orcamentos(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  fornId TEXT REFERENCES fornecedores(id) DEFERRABLE INITIALLY IMMEDIATE, nome TEXT NOT NULL,
  freteC BIGINT CHECK (freteC IS NULL OR freteC >= 0), prazoDias INTEGER, condicao TEXT NOT NULL DEFAULT '', obs TEXT NOT NULL DEFAULT '', ordem INTEGER NOT NULL
);
CREATE INDEX ix_orcforns_orc ON orcamentoForns(orcId, ordem);
CREATE TABLE orcamentoPrecos (
  itemId TEXT NOT NULL REFERENCES orcamentoItens(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  ofId TEXT NOT NULL REFERENCES orcamentoForns(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  precoUnitC BIGINT NOT NULL CHECK (precoUnitC > 0), PRIMARY KEY (itemId, ofId)
);
