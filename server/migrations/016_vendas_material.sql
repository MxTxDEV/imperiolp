-- Vendas de material: orçamento -> venda confirmada (baixa no estoque + contas a receber) -> cancelamento (devolve ao estoque).
-- Nenhum total é gravado: o total da venda sai sempre dos itens (qtd × preço), menos o desconto, mais o frete.
CREATE TABLE vendasMat (
  id TEXT PRIMARY KEY, numero INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'Orçamento' CHECK (status IN ('Orçamento','Confirmada','Cancelada')),
  clienteId TEXT REFERENCES clientes(id) DEFERRABLE INITIALLY IMMEDIATE,
  clienteNome TEXT NOT NULL DEFAULT '', clienteContato TEXT NOT NULL DEFAULT '',   -- retrato do momento (ou cliente avulso, sem cadastro)
  data TEXT NOT NULL, validade TEXT,
  descontoC BIGINT NOT NULL DEFAULT 0 CHECK (descontoC >= 0), freteC BIGINT NOT NULL DEFAULT 0 CHECK (freteC >= 0),
  condicao TEXT NOT NULL DEFAULT '', entrega TEXT NOT NULL DEFAULT '', obs TEXT NOT NULL DEFAULT '',
  confirmadaEm TEXT, confirmadaPor TEXT, canceladaEm TEXT, canceladaPor TEXT, motivoCancelamento TEXT NOT NULL DEFAULT '',
  versao INTEGER NOT NULL DEFAULT 1, criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE INDEX ix_vmat_status ON vendasMat(status, data);
CREATE INDEX ix_vmat_cliente ON vendasMat(clienteId);

CREATE TABLE vendaMatItens (
  id TEXT PRIMARY KEY, vendaId TEXT NOT NULL REFERENCES vendasMat(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  matId TEXT NOT NULL REFERENCES materiais(id) DEFERRABLE INITIALLY IMMEDIATE, nome TEXT NOT NULL, unidade TEXT NOT NULL,
  qtd DOUBLE PRECISION NOT NULL CHECK (qtd > 0), precoUnitC BIGINT NOT NULL CHECK (precoUnitC > 0), ordem INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX ix_vmatit_venda ON vendaMatItens(vendaId);
CREATE INDEX ix_vmatit_mat ON vendaMatItens(matId);

-- A saída por venda é um tipo próprio de movimentação: não tem obra (não é custo de obra) e aponta para a venda.
ALTER TABLE movimentacoes ADD COLUMN vendaMatId TEXT REFERENCES vendasMat(id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE movimentacoes DROP CONSTRAINT movimentacoes_tipo_check;
ALTER TABLE movimentacoes ADD CONSTRAINT movimentacoes_tipo_check CHECK (tipo IN ('Entrada','Saída','Ajuste','Estorno','Venda'));
ALTER TABLE movimentacoes ADD CONSTRAINT movimentacoes_venda_check CHECK (tipo <> 'Venda' OR vendaMatId IS NOT NULL);
CREATE INDEX ix_mov_vmat ON movimentacoes(vendaMatId);

-- Preço de venda sugerido no cadastro do material (0 = sem preço definido; a venda sempre pede o preço do item).
ALTER TABLE materiais ADD COLUMN precoVendaC BIGINT NOT NULL DEFAULT 0 CHECK (precoVendaC >= 0);

INSERT INTO categoriasFin (id, nome, tipo, apropriaObra, criadoEm, atualizadoEm) VALUES
  ('cat_vendamat', 'Venda de materiais', 'Receita', 0, to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
ON CONFLICT DO NOTHING;
