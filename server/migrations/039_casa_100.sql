-- "Casa com acabamentos" e "Casa 100%" são a mesma coisa (confirmado pelo cliente): fica o nome que já sai nas propostas e contratos de Casas.
UPDATE obras SET tipoCasa = 'Casa 100%', versao = versao + 1 WHERE tipoCasa = 'Casa com acabamentos';
