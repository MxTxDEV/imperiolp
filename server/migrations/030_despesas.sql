CREATE TABLE despesas (
  id TEXT PRIMARY KEY, dados TEXT NOT NULL, estado TEXT NOT NULL CHECK (estado IN ('Rascunho','Pendente de envio','Enviado')),
  versao INTEGER NOT NULL DEFAULT 1, atualizadoEm TEXT NOT NULL
);
ALTER TABLE contas ADD COLUMN despesaId TEXT REFERENCES despesas(id);
ALTER TABLE contas ADD COLUMN formaPrevista TEXT NOT NULL DEFAULT '';
ALTER TABLE contas ADD COLUMN historico TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX ux_despesa_parcela ON contas(despesaId, parcela) WHERE despesaId IS NOT NULL;
