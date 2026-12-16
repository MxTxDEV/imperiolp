-- Foto do material (uma por material): o navegador reduz e manda JPEG; o servidor confere os bytes e guarda a foto e uma miniatura.
-- A miniatura é o que vai para as listas e para o PDF da venda. fotoEm muda a cada troca (serve de cache na tela).
CREATE TABLE materialFotos (
  matId TEXT PRIMARY KEY REFERENCES materiais(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  foto TEXT NOT NULL, miniatura TEXT NOT NULL, atualizadoEm TEXT NOT NULL, atualizadoPor TEXT
);
ALTER TABLE materiais ADD COLUMN fotoEm TEXT;

-- Venda de material: documento e endereço do cliente (retrato do momento, como o nome) e endereço de entrega completo.
ALTER TABLE vendasMat ADD COLUMN clienteDoc TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN clienteEndereco TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entModo TEXT NOT NULL DEFAULT 'Entrega' CHECK (entModo IN ('Entrega','Retirada'));
ALTER TABLE vendasMat ADD COLUMN entCep TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entEndereco TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entNumero TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entComplemento TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entBairro TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entCidade TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entUf TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entReferencia TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entRecebedor TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entTelefone TEXT NOT NULL DEFAULT '';
ALTER TABLE vendasMat ADD COLUMN entPrevisao TEXT;
