-- Uma base por empresa, como meta e obras. Revisões e medições são append-only.
CREATE TABLE plantas (
 obra TEXT NOT NULL REFERENCES obras(id) DEFERRABLE, rev INTEGER NOT NULL,
 autor TEXT NOT NULL, data TEXT NOT NULL, desenho TEXT NOT NULL,
 PRIMARY KEY (obra,rev)
);
CREATE TABLE execucoes (
 obra TEXT NOT NULL, rev INTEGER NOT NULL, seq INTEGER NOT NULL,
 autor TEXT NOT NULL, nome TEXT NOT NULL, data TEXT NOT NULL,
 elementos TEXT NOT NULL, feito BOOLEAN NOT NULL, nota TEXT NOT NULL, foto TEXT,
 PRIMARY KEY (obra,seq), FOREIGN KEY (obra,rev) REFERENCES plantas(obra,rev) DEFERRABLE
);
CREATE TABLE modelos (
 id TEXT PRIMARY KEY, nome TEXT NOT NULL, autor TEXT NOT NULL, desenho TEXT NOT NULL
);
