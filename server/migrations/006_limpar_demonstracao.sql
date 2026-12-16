-- Limpeza única dos dados de demonstração.
-- Preserva usuários, perfis, sessões, configurações e migrações.
-- Sem CASCADE: dependências inesperadas impedem a limpeza.
TRUNCATE TABLE
  notasFiscaisHist, notasFiscais, operacoesFiscais,
  orcamentoPrecos, orcamentoForns, orcamentoItens, orcamentos,
  execucoes, plantas, basesplanta, modelos,
  liquidacoes, contas, folhaItens, folhas, medicoes, vendas,
  contratos, movimentacoes, pedidoItens, pedidos, passoMateriais,
  tarefas, diario, documentos, alocacoes, funcionarios, passos,
  obras, materiais, fornecedores, unidades, clientes, empreendimentos,
  auditLog
RESTART IDENTITY;
-- Mantém apenas os cadastros financeiros obrigatórios do sistema.
DELETE FROM bancos WHERE id <> 'banco_caixa';
DELETE FROM categoriasFin WHERE id NOT IN ('cat_venda','cat_outrasrec','cat_estoque','cat_empreit','cat_folha','cat_projetos','cat_adm','cat_outrasdsp');
