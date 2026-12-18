CREATE TABLE situacoes_imoveis (
  nome TEXT PRIMARY KEY CHECK (length(trim(nome)) BETWEEN 1 AND 80),
  padrao BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX ux_situacoes_nome ON situacoes_imoveis(lower(nome));
CREATE UNIQUE INDEX ux_situacoes_padrao ON situacoes_imoveis(padrao) WHERE padrao;
INSERT INTO situacoes_imoveis(nome,padrao) VALUES
  ('Disponível',true),('Em uso',false),('Alugado',false),('Em obras',false),('À venda',false),('Vendido',false);
ALTER TABLE imoveis DROP CONSTRAINT imoveis_status_check;
ALTER TABLE imoveis ALTER COLUMN status DROP DEFAULT;
ALTER TABLE imoveis ADD CONSTRAINT fk_imoveis_status FOREIGN KEY(status)
  REFERENCES situacoes_imoveis(nome) ON UPDATE CASCADE;
CREATE INDEX ix_imoveis_status ON imoveis(status);
