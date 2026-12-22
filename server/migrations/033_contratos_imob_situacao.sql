-- Situações definidas pela imobiliária. As anteriores eram provisórias: a equivalente entra no lugar e o valor antigo fica anotado nas observações.
UPDATE contratosImob SET
  obs = CASE WHEN situacao = 'Assinado' THEN obs ELSE left(concat_ws(E'\n', NULLIF(obs, ''), 'Situação anterior: ' || situacao), 2000) END,
  situacao = CASE situacao WHEN 'Assinado' THEN 'Contrato Assinado' WHEN 'Concluído' THEN 'Contrato Assinado'
    WHEN 'Cancelado' THEN 'Venda Não Concluída' ELSE 'Contrato Pendente' END,
  versao = versao + 1
WHERE situacao IN ('Em negociação', 'Assinado', 'Concluído', 'Cancelado');
ALTER TABLE contratosImob ALTER COLUMN situacao SET DEFAULT 'Contrato Pendente';
