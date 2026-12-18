-- Plano de categorias de despesa (planilha "Categoria"): 10 principais e 105 subcategorias, todas com natureza Despesa.
-- Os grupos de DRE de despesa passam a ter os nomes da planilha; os antigos (nunca usados pela planilha) são renomeados.
-- Nome que já existe entre as categorias ativas é mantido como está (não duplica); subcategoria sem o pai achado vira principal.
UPDATE categoriasFin SET dreDespesa='Despesa Financeira' WHERE dreDespesa='Despesas Financeiras';
UPDATE categoriasFin SET dreDespesa='Deduções da Receita Bruta' WHERE dreDespesa='Deduções da Receita';

INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_001',NULL,'Despesas Administrativas','Despesa','Despesas Operacionais',101,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_002',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Água','Despesa','Despesas Operacionais',102,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Água') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_003',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Aluguel','Despesa','Despesas Operacionais',103,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Aluguel') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_004',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Condomínio','Despesa','Despesas Operacionais',104,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Condomínio') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_005',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Energia Elétrica','Despesa','Despesas Operacionais',105,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Energia Elétrica') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_006',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Internet e Telefonia','Despesa','Despesas Operacionais',106,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Internet e Telefonia') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_007',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Limpeza e Conservação','Despesa','Despesas Operacionais',107,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Limpeza e Conservação') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_008',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Material de Escritório','Despesa','Despesas Operacionais',108,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Material de Escritório') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_009',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Material de Uso e Consumo','Despesa','Despesas Operacionais',109,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Material de Uso e Consumo') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_010',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Serviços Contábeis','Despesa','Despesas Operacionais',110,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Serviços Contábeis') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_011',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Serviços Jurídicos','Despesa','Despesas Operacionais',111,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Serviços Jurídicos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_012',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Consultoria e Mentorias','Despesa','Despesas Operacionais',112,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Consultoria e Mentorias') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_013',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Software e Sistemas','Despesa','Despesas Operacionais',113,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Software e Sistemas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_014',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Serviços de Terceiros','Despesa','Despesas Operacionais',114,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Serviços de Terceiros') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_015',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Certificados Digitais e Licenças','Despesa','Despesas Operacionais',115,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Certificados Digitais e Licenças') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_016',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Cartório e Registros','Despesa','Despesas Operacionais',116,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Cartório e Registros') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_017',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Despachante','Despesa','Despesas Operacionais',117,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Despachante') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_018',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Licenças e Alvarás','Despesa','Despesas Operacionais',118,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Licenças e Alvarás') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_019',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'CREA e Conselhos Profissionais','Despesa','Despesas Operacionais',119,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('CREA e Conselhos Profissionais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_020',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Confraternizações e Eventos Internos','Despesa','Despesas Operacionais',120,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Confraternizações e Eventos Internos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_021',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Administrativas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Treinamento e Desenvolvimento','Despesa','Despesas Operacionais',121,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Treinamento e Desenvolvimento') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_022',NULL,'Despesas com Pessoal','Despesa','Despesas Operacionais',122,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_023',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Salários','Despesa','Despesas Operacionais',123,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Salários') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_024',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'13º Salário','Despesa','Despesas Operacionais',124,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('13º Salário') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_025',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Férias','Despesa','Despesas Operacionais',125,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Férias') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_026',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Rescisões Trabalhistas','Despesa','Despesas Operacionais',126,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Rescisões Trabalhistas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_027',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Encargos da Folha (FGTS e INSS)','Despesa','Despesas Operacionais',127,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Encargos da Folha (FGTS e INSS)') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_028',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Pró-Labore','Despesa','Despesas Operacionais',128,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Pró-Labore') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_029',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Adiantamento Salarial','Despesa','Despesas Operacionais',129,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Adiantamento Salarial') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_030',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Comissões de Empregados','Despesa','Despesas Operacionais',130,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Comissões de Empregados') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_031',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Bonificações de Empregados','Despesa','Despesas Operacionais',131,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Bonificações de Empregados') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_032',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Vale-Alimentação','Despesa','Despesas Operacionais',132,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Vale-Alimentação') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_033',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Vale-Transporte','Despesa','Despesas Operacionais',133,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Vale-Transporte') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_034',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Plano de Saúde','Despesa','Despesas Operacionais',134,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Plano de Saúde') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_035',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Plano Odontológico','Despesa','Despesas Operacionais',135,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Plano Odontológico') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_036',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Seguro de Vida','Despesa','Despesas Operacionais',136,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Seguro de Vida') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_037',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Saúde e Segurança do Trabalho','Despesa','Despesas Operacionais',137,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Saúde e Segurança do Trabalho') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_038',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas com Pessoal') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Contribuições Sindicais','Despesa','Despesas Operacionais',138,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Contribuições Sindicais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_039',NULL,'Despesas Comerciais','Despesa','Despesas Operacionais',139,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_040',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Propaganda e Publicidade','Despesa','Despesas Operacionais',140,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Propaganda e Publicidade') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_041',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Comissões de Vendas','Despesa','Despesas Operacionais',141,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Comissões de Vendas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_042',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Brindes e Presentes Comerciais','Despesa','Despesas Operacionais',142,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Brindes e Presentes Comerciais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_043',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Alimentação em Atividades Comerciais','Despesa','Despesas Operacionais',143,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Alimentação em Atividades Comerciais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_044',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Fretes e Seguros de Vendas','Despesa','Despesas Operacionais',144,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Fretes e Seguros de Vendas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_045',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Combustíveis e Lubrificantes de Veículos','Despesa','Despesas Operacionais',145,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Combustíveis e Lubrificantes de Veículos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_046',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Manutenção de Veículos','Despesa','Despesas Operacionais',146,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Manutenção de Veículos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_047',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Seguro de Veículos','Despesa','Despesas Operacionais',147,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Seguro de Veículos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_048',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Documentação e Taxas de Veículos','Despesa','Despesas Operacionais',148,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Documentação e Taxas de Veículos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_049',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Pedágios','Despesa','Despesas Operacionais',149,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Pedágios') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_050',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Multas de Trânsito','Despesa','Despesas Operacionais',150,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Multas de Trânsito') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_051',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Ferramentas de Vendas e Portais Imobiliários','Despesa','Despesas Operacionais',151,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Ferramentas de Vendas e Portais Imobiliários') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_052',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Comerciais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Patrocínios','Despesa','Despesas Operacionais',152,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Patrocínios') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_053',NULL,'Custos de Obras, Imóveis e Serviços','Despesa','Despesas Operacionais',153,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_054',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Compra de Insumos e Matéria-Prima','Despesa','Não Exibir no DRE',154,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Compra de Insumos e Matéria-Prima') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_055',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Materiais e Insumos de Obras','Despesa','Despesas Operacionais',155,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Materiais e Insumos de Obras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_056',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Mão de Obra e Serviços de Terceiros de Obras','Despesa','Despesas Operacionais',156,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Mão de Obra e Serviços de Terceiros de Obras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_057',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Terraplanagem - Custo de Execução','Despesa','Despesas Operacionais',157,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Terraplanagem - Custo de Execução') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_058',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Itens Incorporados aos Imóveis para Venda','Despesa','Despesas Operacionais',158,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Itens Incorporados aos Imóveis para Venda') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_059',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Fretes de Materiais e Obras','Despesa','Despesas Operacionais',159,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Fretes de Materiais e Obras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_060',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Gás e Materiais de Consumo de Obras','Despesa','Despesas Operacionais',160,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Gás e Materiais de Consumo de Obras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_061',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Custo dos Produtos Vendidos','Despesa','Despesas Operacionais',161,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Custo dos Produtos Vendidos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_062',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Custo das Mercadorias Vendidas','Despesa','Despesas Operacionais',162,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Custo das Mercadorias Vendidas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_063',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Custos de Obras, Imóveis e Serviços') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Custo dos Serviços Prestados','Despesa','Despesas Operacionais',163,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Custo dos Serviços Prestados') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_064',NULL,'Manutenção e Conservação','Despesa','Despesas Operacionais',164,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_065',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Manutenção de Máquinas e Equipamentos','Despesa','Despesas Operacionais',165,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Manutenção de Máquinas e Equipamentos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_066',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Manutenção de Equipamentos de Informática','Despesa','Despesas Operacionais',166,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Manutenção de Equipamentos de Informática') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_067',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Manutenção Predial e Reparos','Despesa','Despesas Operacionais',167,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Manutenção Predial e Reparos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_068',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Locação de Máquinas e Equipamentos','Despesa','Despesas Operacionais',168,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Locação de Máquinas e Equipamentos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_069',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Seguro de Máquinas e Equipamentos','Despesa','Despesas Operacionais',169,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Seguro de Máquinas e Equipamentos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_070',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Manutenção e Conservação') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Materiais e Peças de Reposição','Despesa','Despesas Operacionais',170,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Materiais e Peças de Reposição') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_071',NULL,'Despesas Financeiras','Despesa','Despesa Financeira',171,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_072',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Tarifas Bancárias','Despesa','Despesa Financeira',172,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Tarifas Bancárias') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_073',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Tarifas de Cobrança e Boletos','Despesa','Despesa Financeira',173,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Tarifas de Cobrança e Boletos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_074',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Tarifas de Cheques','Despesa','Despesa Financeira',174,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Tarifas de Cheques') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_075',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Tarifas de Pacote de Serviços','Despesa','Despesa Financeira',175,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Tarifas de Pacote de Serviços') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_076',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Tarifas de Títulos Descontados','Despesa','Despesa Financeira',176,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Tarifas de Títulos Descontados') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_077',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Juros e Encargos Bancários','Despesa','Despesa Financeira',177,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Juros e Encargos Bancários') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_078',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Juros sobre Empréstimos e Financiamentos','Despesa','Despesa Financeira',178,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Juros sobre Empréstimos e Financiamentos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_079',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Juros por Adiantamento a Depositante','Despesa','Despesa Financeira',179,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Juros por Adiantamento a Depositante') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_080',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Juros por Antecipação de Recebíveis','Despesa','Despesa Financeira',180,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Juros por Antecipação de Recebíveis') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_081',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'IOF sobre Operações Financeiras','Despesa','Despesa Financeira',181,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('IOF sobre Operações Financeiras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_082',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Seguro Prestamista Vinculado a Crédito','Despesa','Despesa Financeira',182,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Seguro Prestamista Vinculado a Crédito') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_083',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Despesas Financeiras') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Despesas com Operações Financeiras','Despesa','Despesa Financeira',183,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Despesas com Operações Financeiras') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_084',NULL,'Deduções da Receita Bruta','Despesa','Deduções da Receita Bruta',184,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_085',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'PIS','Despesa','Deduções da Receita Bruta',185,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('PIS') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_086',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'COFINS','Despesa','Deduções da Receita Bruta',186,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('COFINS') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_087',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'ICMS','Despesa','Deduções da Receita Bruta',187,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('ICMS') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_088',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'ISS Próprio','Despesa','Deduções da Receita Bruta',188,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('ISS Próprio') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_089',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'DIFAL (quando compuser tributo sobre venda)','Despesa','Deduções da Receita Bruta',189,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('DIFAL (quando compuser tributo sobre venda)') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_090',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Devoluções de Vendas','Despesa','Deduções da Receita Bruta',190,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Devoluções de Vendas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_091',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Deduções da Receita Bruta') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Descontos Incondicionais','Despesa','Deduções da Receita Bruta',191,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Descontos Incondicionais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_092',NULL,'Impostos sobre o Lucro','Despesa','IR e CSLL',192,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Impostos sobre o Lucro') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_093',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Impostos sobre o Lucro') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'IRPJ','Despesa','IR e CSLL',193,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('IRPJ') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_094',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Impostos sobre o Lucro') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'CSLL','Despesa','IR e CSLL',194,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('CSLL') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_095',NULL,'Tributos, Taxas e Encargos Operacionais','Despesa','Despesas Operacionais',195,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Tributos, Taxas e Encargos Operacionais') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_096',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Tributos, Taxas e Encargos Operacionais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'IPTU','Despesa','Despesas Operacionais',196,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('IPTU') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_097',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Tributos, Taxas e Encargos Operacionais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'IPVA','Despesa','Despesas Operacionais',197,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('IPVA') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_098',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Tributos, Taxas e Encargos Operacionais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Taxas e Licenças','Despesa','Despesas Operacionais',198,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Taxas e Licenças') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_099',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Tributos, Taxas e Encargos Operacionais') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Contribuições e Tributos não incidentes sobre vendas','Despesa','Despesas Operacionais',199,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Contribuições e Tributos não incidentes sobre vendas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_100',NULL,'Outras Despesas','Despesa','Outras Despesas',200,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_101',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Doações','Despesa','Outras Despesas',201,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Doações') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_102',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Processos Judiciais e Custas','Despesa','Outras Despesas',202,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Processos Judiciais e Custas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_103',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Perdas na Alienação de Ativos','Despesa','Outras Despesas',203,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Perdas na Alienação de Ativos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_104',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Amortização do Principal de Empréstimos','Despesa','Não Exibir no DRE',204,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Amortização do Principal de Empréstimos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_105',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Mútuos entre Empresas - Principal','Despesa','Não Exibir no DRE',205,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Mútuos entre Empresas - Principal') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_106',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Transferências entre Contas','Despesa','Não Exibir no DRE',206,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Transferências entre Contas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_107',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Distribuição de Lucros','Despesa','Não Exibir no DRE',207,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Distribuição de Lucros') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_108',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Aplicações Financeiras e Resgates','Despesa','Não Exibir no DRE',208,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Aplicações Financeiras e Resgates') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_109',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Aquisição de Imóveis','Despesa','Não Exibir no DRE',209,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Aquisição de Imóveis') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_110',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Aquisição de Veículos','Despesa','Não Exibir no DRE',210,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Aquisição de Veículos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_111',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Aquisição de Máquinas e Equipamentos','Despesa','Não Exibir no DRE',211,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Aquisição de Máquinas e Equipamentos') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_112',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Aquisição de Móveis e Utensílios','Despesa','Não Exibir no DRE',212,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Aquisição de Móveis e Utensílios') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_113',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Cartão de Crédito - Pagamento da Fatura (controle de liquidação)','Despesa','Não Exibir no DRE',213,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Cartão de Crédito - Pagamento da Fatura (controle de liquidação)') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_114',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Saques e Retiradas','Despesa','Não Exibir no DRE',214,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Saques e Retiradas') AND ativo=1 AND NOT interna);
INSERT INTO categoriasFin(id,principalId,nome,tipo,dreDespesa,ordemPlano,criadoEm,atualizadoEm)
SELECT 'cat_desp_115',(SELECT id FROM categoriasFin WHERE lower(nome)=lower('Outras Despesas') AND ativo=1 AND NOT interna AND principalId IS NULL LIMIT 1),'Permutas - Movimentação Patrimonial','Despesa','Não Exibir no DRE',215,now()::text,now()::text
WHERE NOT EXISTS (SELECT 1 FROM categoriasFin WHERE lower(nome)=lower('Permutas - Movimentação Patrimonial') AND ativo=1 AND NOT interna);
