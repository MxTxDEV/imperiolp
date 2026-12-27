-- Quantidade de casas e tipo de casa na obra. As já cadastradas ficam sem informação (0 e ''), até alguém preencher: nada é deduzido do nome.
ALTER TABLE obras ADD COLUMN qtdCasas INTEGER NOT NULL DEFAULT 0 CHECK (qtdCasas >= 0);
ALTER TABLE obras ADD COLUMN tipoCasa TEXT NOT NULL DEFAULT '';
