-- Um certificado ativo para o CNPJ consultado. A troca não reinicia os NSUs.
CREATE TABLE fiscalA1 (
  id TEXT PRIMARY KEY CHECK (id='principal'), cnpj TEXT NOT NULL, uf TEXT NOT NULL,
  ambiente TEXT NOT NULL, titular TEXT NOT NULL, validade TEXT NOT NULL,
  segredo TEXT, automatico BOOLEAN NOT NULL, versao TEXT NOT NULL
);
CREATE TABLE fiscalFilas (
  cnpj TEXT NOT NULL, ambiente TEXT NOT NULL, tipo TEXT NOT NULL, nsu TEXT NOT NULL DEFAULT '0',
  ultima TEXT, proxima TEXT, aviso TEXT, lote TEXT, PRIMARY KEY(cnpj,ambiente,tipo)
);
CREATE TABLE fiscalRecebidas (
  id TEXT PRIMARY KEY, cnpj TEXT NOT NULL, ambiente TEXT NOT NULL, tipo TEXT NOT NULL,
  chave TEXT NOT NULL, numero TEXT NOT NULL, emissao TEXT NOT NULL, fornecedor TEXT NOT NULL,
  documento TEXT NOT NULL, valorC BIGINT, situacao TEXT NOT NULL, resumo BOOLEAN NOT NULL,
  xml TEXT NOT NULL, origem TEXT NOT NULL, nsu TEXT, importada TEXT NOT NULL,
  UNIQUE(cnpj,ambiente,tipo,chave)
);
CREATE INDEX ix_recebidas_data ON fiscalRecebidas(emissao DESC,id);
