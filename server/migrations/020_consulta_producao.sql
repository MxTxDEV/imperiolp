-- Preservar as notas e os NSUs de teste, sem reutilizá-los nas consultas reais.
-- Quem ativou o agendamento apenas para testes precisa reativá-lo em produção.
UPDATE fiscalA1 SET ambiente='PRODUCAO', automatico=false WHERE ambiente<>'PRODUCAO';
ALTER TABLE fiscalA1 ADD CONSTRAINT consulta_producao CHECK (ambiente='PRODUCAO');
