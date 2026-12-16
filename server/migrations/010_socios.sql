CREATE TABLE socios (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, documento TEXT, telefone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', obs TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1, versao INTEGER NOT NULL DEFAULT 1,
  criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE UNIQUE INDEX socios_documento ON socios(documento) WHERE documento IS NOT NULL;
CREATE TABLE imoveis_socios (
  imovel TEXT NOT NULL REFERENCES imoveis(id) ON DELETE CASCADE,
  socio TEXT NOT NULL REFERENCES socios(id) ON DELETE RESTRICT,
  PRIMARY KEY (imovel, socio)
);
CREATE INDEX ix_socios_imoveis ON imoveis_socios(socio);
