CREATE TABLE casas (
 id TEXT PRIMARY KEY, nome TEXT NOT NULL, desenho TEXT, rev INTEGER NOT NULL DEFAULT 0,
 dados TEXT NOT NULL, obra TEXT UNIQUE REFERENCES obras(id), contrato TEXT UNIQUE REFERENCES contratos(id),
 laudo TEXT REFERENCES documentos(id)
);
CREATE TABLE parcelasCasa (
 casa TEXT REFERENCES casas(id), numero INTEGER NOT NULL, conta TEXT UNIQUE REFERENCES contas(id),
 PRIMARY KEY(casa,numero)
);
