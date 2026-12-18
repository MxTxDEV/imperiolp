CREATE TABLE formasPagamento (
  nome TEXT PRIMARY KEY CHECK (length(trim(nome)) BETWEEN 1 AND 120),
  bancoId TEXT REFERENCES bancos(id) DEFERRABLE INITIALLY IMMEDIATE,
  ordem INTEGER NOT NULL
);
CREATE UNIQUE INDEX ux_formas_nome ON formasPagamento(lower(nome));
