-- Renomear um tipo mantém os imóveis ativos e arquivados vinculados.
ALTER TABLE imoveis DROP CONSTRAINT fk_imoveis_tipo;
ALTER TABLE imoveis ADD CONSTRAINT fk_imoveis_tipo FOREIGN KEY (tipo)
  REFERENCES tipos_imoveis(nome) ON UPDATE CASCADE;
CREATE INDEX ix_imoveis_tipo ON imoveis(tipo);
