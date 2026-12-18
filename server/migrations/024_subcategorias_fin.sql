-- Substituição única do plano de categorias. Não apaga contas nem baixas.
ALTER TABLE categoriasFin ADD COLUMN principalId TEXT REFERENCES categoriasFin(id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE categoriasFin ADD CONSTRAINT categoria_pai_distinto CHECK (id <> principalId);
ALTER TABLE categoriasFin ADD COLUMN interna BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX ix_cat_principal ON categoriasFin(principalId);
ALTER TABLE categoriasFin ADD COLUMN ordemPlano INTEGER NOT NULL DEFAULT 10000;
DROP INDEX ux_cat_nome;

-- Reservadas às integrações de compras, serviços, folha e notas recebidas.
UPDATE categoriasFin SET interna=true WHERE id IN ('cat_estoque','cat_empreit','cat_folha','cat_outrasdsp');
UPDATE categoriasFin SET ativo=0,versao=versao+1 WHERE NOT interna;
DELETE FROM categoriasFin k WHERE NOT interna AND k.id NOT IN ('cat_venda','cat_vendamat','cat_outrasrec')
  AND NOT EXISTS (SELECT 1 FROM contas c WHERE c.catId=k.id)
  AND NOT EXISTS (SELECT 1 FROM documentos d WHERE d.entidade='categoriasFin' AND d.entidadeId=k.id)
  AND NOT EXISTS (SELECT 1 FROM casas h WHERE h.dados::jsonb->>'cat'=k.id);

-- Os identificadores usados por vendas continuam válidos.
INSERT INTO categoriasFin(id, principalId, nome, tipo, dreReceita, ordemPlano, criadoEm, atualizadoEm)
SELECT id, pai, nome, 'Receita', grupo, posicao, now()::text, now()::text FROM (VALUES
  ('cat_plano_01',NULL,'Receitas Operacionais','Receita Operacional Bruta',1),
  ('cat_plano_02','cat_plano_01','Casa pré fabricada','Receita Operacional Bruta',2),
  ('cat_plano_03','cat_plano_01','Chalé','Receita Operacional Bruta',3),
  ('cat_venda','cat_plano_01','Venda de Imóveis Próprios','Receita Operacional Bruta',4),
  ('cat_plano_05','cat_plano_01','Venda de Imóveis de Terceiros','Receita Operacional Bruta',5),
  ('cat_vendamat','cat_plano_01','Venda de Mercadorias','Receita Operacional Bruta',6),
  ('cat_plano_07','cat_plano_01','Venda de Produtos','Receita Operacional Bruta',7),
  ('cat_plano_08','cat_plano_01','Prestação de Serviços de Terraplanagem','Receita Operacional Bruta',8),
  ('cat_plano_09','cat_plano_01','Aditivo','Receita Operacional Bruta',9),
  ('cat_plano_10',NULL,'Receitas Financeiras','Receita Financeira',10),
  ('cat_plano_11','cat_plano_10','Juros Recebidos','Receita Financeira',11),
  ('cat_plano_12','cat_plano_10','Rendimentos de Aplicações Financeiras','Receita Financeira',12),
  ('cat_plano_13','cat_plano_10','Acréscimos Financeiros Recebidos','Receita Financeira',13),
  ('cat_plano_14','cat_plano_10','Descontos Financeiros Obtidos','Receita Financeira',14),
  ('cat_plano_15','cat_plano_10','Distribuição de Sobras do Sicoob','Receita Financeira',15),
  ('cat_plano_16','cat_plano_10','Receitas de Outras Operações Financeiras','Receita Financeira',16),
  ('cat_plano_17','cat_plano_10','Devolução de Juros – TD','Receita Financeira',17),
  ('cat_outrasrec',NULL,'Outras Receitas','Outras Receitas',18),
  ('cat_plano_19','cat_outrasrec','Indenizações de Seguros','Outras Receitas',19),
  ('cat_plano_20','cat_outrasrec','Recuperação de Despesas e Reembolsos','Outras Receitas',20),
  ('cat_plano_21','cat_outrasrec','Estorno','Outras Receitas',21),
  ('cat_plano_22','cat_outrasrec','Resultado na Venda de Ativo Imobilizado','Outras Receitas',22),
  ('cat_plano_23',NULL,'Movimentações Patrimoniais - Não DRE','Não Exibir no DRE',23),
  ('cat_plano_24','cat_plano_23','Entrada de emprestimos','Não Exibir no DRE',24),
  ('cat_plano_25','cat_plano_23','Mútuos Recebidos - Sócios','Não Exibir no DRE',25),
  ('cat_plano_26','cat_plano_23','Mútuos Recebidos - Empresas do Grupo','Não Exibir no DRE',26),
  ('cat_plano_27','cat_plano_23','Recebimento de Principal de Empréstimos Concedidos','Não Exibir no DRE',27),
  ('cat_plano_28','cat_plano_23','Transferências entre Contas Bancárias','Não Exibir no DRE',28),
  ('cat_plano_29','cat_plano_23','Transferências entre Empresas (sem receita)','Não Exibir no DRE',29),
  ('cat_plano_30','cat_plano_23','Resgate de Aplicações Financeiras','Não Exibir no DRE',30),
  ('cat_plano_31','cat_plano_23','Venda de Ativo Imobilizado - Valor Bruto (controle patrimonial)','Não Exibir no DRE',31),
  ('cat_plano_32','cat_plano_23','Empréstimos / Recursos de Terceiros','Não Exibir no DRE',32),
  ('cat_plano_33','cat_plano_23','Entrada de emprestimos Luis Paulo','Não Exibir no DRE',33)
) AS plano(id,pai,nome,grupo,posicao)
ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, principalId=excluded.principalId,
  ordemPlano=excluded.ordemPlano, tipo=excluded.tipo, dreReceita=excluded.dreReceita, ativo=1, atualizadoEm=excluded.atualizadoEm;
CREATE UNIQUE INDEX ux_cat_nome ON categoriasFin(lower(nome)) WHERE ativo=1 AND NOT interna;
