-- O local de armazenagem virou lista (Fábrica, Almoxarifado). Só a grafia é acertada aqui: qualquer outro texto fica como estava, até alguém escolher na tela.
UPDATE materiais SET local = CASE sem_acento(btrim(local)) WHEN 'fabrica' THEN 'Fábrica' ELSE 'Almoxarifado' END, versao = versao + 1
WHERE sem_acento(btrim(local)) IN ('fabrica', 'almoxarifado') AND local NOT IN ('Fábrica', 'Almoxarifado');
