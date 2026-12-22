-- Corretores e prestadores no mesmo cadastro da equipe: CNPJ, nome fantasia, empresa/unidade, CRECI e o vínculo Corretor.
ALTER TABLE funcionarios ADD COLUMN cnpj TEXT;
ALTER TABLE funcionarios ADD COLUMN fantasia TEXT NOT NULL DEFAULT '';
ALTER TABLE funcionarios ADD COLUMN unidade TEXT NOT NULL DEFAULT '';
ALTER TABLE funcionarios ADD COLUMN creci TEXT NOT NULL DEFAULT '';
ALTER TABLE funcionarios DROP CONSTRAINT funcionarios_vinculo_check;
ALTER TABLE funcionarios ADD CONSTRAINT funcionarios_vinculo_check CHECK (vinculo IN ('CLT','Terceiro','Autônomo','Estagiário','Corretor'));
