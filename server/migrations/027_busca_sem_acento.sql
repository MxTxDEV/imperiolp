-- Busca sem diferenciar acentos: "imovel" acha "Imóvel", "sao paulo" acha "São Paulo".
-- translate antes de lower porque o lower do Postgres em locale C não baixa letras acentuadas.
CREATE OR REPLACE FUNCTION sem_acento(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(translate(coalesce(t, ''),
    'ÁÀÂÃÄÅáàâãäåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñÝýÿ',
    'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYyy'))
$$;
