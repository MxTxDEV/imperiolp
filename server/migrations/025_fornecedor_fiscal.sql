ALTER TABLE fornecedores
  ADD COLUMN fantasia TEXT NOT NULL DEFAULT '',
  ADD COLUMN ie TEXT NOT NULL DEFAULT '',
  ADD COLUMN cep TEXT NOT NULL DEFAULT '',
  ADD COLUMN endereco TEXT NOT NULL DEFAULT '',
  ADD COLUMN numero TEXT NOT NULL DEFAULT '',
  ADD COLUMN complemento TEXT NOT NULL DEFAULT '',
  ADD COLUMN bairro TEXT NOT NULL DEFAULT '',
  ADD COLUMN cidade TEXT NOT NULL DEFAULT '',
  ADD COLUMN uf TEXT NOT NULL DEFAULT '',
  ADD COLUMN pais TEXT NOT NULL DEFAULT '',
  ADD COLUMN obs TEXT NOT NULL DEFAULT '',
  ADD COLUMN categoriaPadraoId TEXT REFERENCES categoriasFin(id) ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;
CREATE INDEX ix_fornecedor_categoria ON fornecedores(categoriaPadraoId);
-- Filiais podem ter razão social igual. O documento continua único, mesmo após arquivar.
DROP INDEX ux_forn_nome;
CREATE UNIQUE INDEX ux_forn_nome ON fornecedores(lower(nome)) WHERE ativo=1 AND (documento IS NULL OR documento='');
