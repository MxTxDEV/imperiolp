-- Frota: cadastro de veículos e máquinas. Os documentos (CRLV, apólice, IPVA...) ficam na tabela documentos,
-- com entidade = 'veiculos'. Vencimentos geram alertas calculados na hora (nada de situação gravada).
CREATE TABLE veiculos (
  id TEXT PRIMARY KEY,
  placa TEXT NOT NULL DEFAULT '', codigo TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL DEFAULT 'Caminhonete', marca TEXT NOT NULL DEFAULT '', modelo TEXT NOT NULL DEFAULT '',
  anoFabricacao INTEGER, anoModelo INTEGER, cor TEXT NOT NULL DEFAULT '',
  renavam TEXT, chassi TEXT, combustivel TEXT NOT NULL DEFAULT 'Diesel', categoriaCnh TEXT NOT NULL DEFAULT 'B',
  capacidadeKg DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (capacidadeKg >= 0), lugares INTEGER NOT NULL DEFAULT 0 CHECK (lugares >= 0),
  hodometro DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (hodometro >= 0), horimetro DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (horimetro >= 0),
  situacao TEXT NOT NULL DEFAULT 'Disponível', propriedade TEXT NOT NULL DEFAULT 'Próprio', proprietario TEXT NOT NULL DEFAULT '',
  motoristaId TEXT REFERENCES funcionarios(id) DEFERRABLE INITIALLY IMMEDIATE,
  obraId TEXT REFERENCES obras(id) DEFERRABLE INITIALLY IMMEDIATE,
  aquisicao TEXT, valorAquisicaoC BIGINT NOT NULL DEFAULT 0 CHECK (valorAquisicaoC >= 0), valorFipeC BIGINT NOT NULL DEFAULT 0 CHECK (valorFipeC >= 0),
  licenciamentoVence TEXT, ipvaVence TEXT, seguradora TEXT NOT NULL DEFAULT '', apolice TEXT NOT NULL DEFAULT '', seguroVence TEXT,
  rastreador TEXT NOT NULL DEFAULT '', obs TEXT NOT NULL DEFAULT '',
  ativo INTEGER NOT NULL DEFAULT 1, versao INTEGER NOT NULL DEFAULT 1, criadoEm TEXT NOT NULL, atualizadoEm TEXT NOT NULL, criadoPor TEXT, atualizadoPor TEXT
);
CREATE UNIQUE INDEX ux_veic_placa ON veiculos(placa) WHERE placa <> '';
CREATE UNIQUE INDEX ux_veic_codigo ON veiculos(lower(codigo)) WHERE codigo <> '';
CREATE UNIQUE INDEX ux_veic_renavam ON veiculos(renavam) WHERE renavam IS NOT NULL AND renavam <> '';
CREATE UNIQUE INDEX ux_veic_chassi ON veiculos(chassi) WHERE chassi IS NOT NULL AND chassi <> '';
CREATE INDEX ix_veic_motorista ON veiculos(motoristaId);
CREATE INDEX ix_veic_obra ON veiculos(obraId);
