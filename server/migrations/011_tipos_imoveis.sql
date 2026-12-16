CREATE TABLE tipos_imoveis (nome TEXT PRIMARY KEY CHECK (length(trim(nome)) BETWEEN 1 AND 80));
CREATE UNIQUE INDEX ux_tipos_imoveis_nome ON tipos_imoveis(lower(nome));
INSERT INTO tipos_imoveis(nome) VALUES ('Terreno'),('Casa'),('Apartamento'),('Sala comercial'),('Galpão'),('Imóvel rural'),('Outro');
ALTER TABLE imoveis DROP CONSTRAINT imoveis_tipo_check;
ALTER TABLE imoveis ADD CONSTRAINT fk_imoveis_tipo FOREIGN KEY (tipo) REFERENCES tipos_imoveis(nome);
ALTER TABLE imoveis ADD COLUMN referencia TEXT NOT NULL DEFAULT '';
ALTER TABLE imoveis ADD COLUMN cno TEXT NOT NULL DEFAULT '', ADD COLUMN cib TEXT NOT NULL DEFAULT '';
ALTER TABLE obras ADD COLUMN cno TEXT NOT NULL DEFAULT '', ADD COLUMN cib TEXT NOT NULL DEFAULT '';
