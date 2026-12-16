CREATE TABLE imoveis (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, matricula TEXT NOT NULL DEFAULT '', cartorio TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL DEFAULT 'Terreno' CHECK (tipo IN ('Terreno','Casa','Apartamento','Sala comercial','Galpão','Imóvel rural','Outro')),
  status TEXT NOT NULL DEFAULT 'Disponível' CHECK (status IN ('Disponível','Em uso','Alugado','Em obras','À venda','Vendido')),
  proprietario TEXT NOT NULL DEFAULT '', inscricao TEXT NOT NULL DEFAULT '', cep TEXT NOT NULL DEFAULT '',
  endereco TEXT NOT NULL DEFAULT '', bairro TEXT NOT NULL DEFAULT '', cidade TEXT NOT NULL DEFAULT '', uf TEXT NOT NULL DEFAULT '',
  areaTerreno DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (areaTerreno >= 0),
  areaConstruida DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (areaConstruida >= 0),
  aquisicao TEXT, valorAquisicaoC BIGINT NOT NULL DEFAULT 0 CHECK (valorAquisicaoC >= 0),
  valorEstimadoC BIGINT NOT NULL DEFAULT 0 CHECK (valorEstimadoC >= 0), obs TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1, versao INTEGER NOT NULL DEFAULT 1, criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE INDEX ix_imoveis_matricula ON imoveis(matricula);
