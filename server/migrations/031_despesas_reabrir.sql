-- Lançamento devolvido para edição: as parcelas antigas ficam canceladas (histórico) e não ocupam mais o número da parcela.
DROP INDEX ux_despesa_parcela;
CREATE UNIQUE INDEX ux_despesa_parcela ON contas(despesaId, parcela) WHERE despesaId IS NOT NULL AND status <> 'Cancelada';
