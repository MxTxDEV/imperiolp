ALTER TABLE categoriasFin DROP CONSTRAINT "categoriasFin_tipo_check";
ALTER TABLE categoriasFin ADD CONSTRAINT "categoriasFin_tipo_check" CHECK (tipo IN ('Receita','Despesa','Receita e Despesa'));
ALTER TABLE categoriasFin ADD COLUMN dreReceita TEXT NOT NULL DEFAULT 'Receitas sem grupo';
ALTER TABLE categoriasFin ADD COLUMN dreDespesa TEXT NOT NULL DEFAULT 'Despesas sem grupo';
