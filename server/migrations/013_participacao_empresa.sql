-- Sem estimar a participação dos imóveis já cadastrados.
ALTER TABLE imoveis ADD COLUMN participacaoEmpresa DOUBLE PRECISION
  CHECK (participacaoEmpresa > 0 AND participacaoEmpresa < 100
         AND participacaoEmpresa = round(participacaoEmpresa::numeric, 2)::double precision);
