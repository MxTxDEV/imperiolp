-- Formas de pagamento passam a ser gerenciadas na tela: identificador próprio (o nome pode mudar), inativação e controle de versão.
ALTER TABLE formasPagamento ADD COLUMN id TEXT NOT NULL DEFAULT ('fpg_' || replace(gen_random_uuid()::text, '-', ''));
ALTER TABLE formasPagamento ADD COLUMN ativo INTEGER NOT NULL DEFAULT 1;
ALTER TABLE formasPagamento ADD COLUMN versao INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX ux_formas_id ON formasPagamento(id);
