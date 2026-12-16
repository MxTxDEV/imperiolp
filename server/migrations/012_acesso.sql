ALTER TABLE users ADD COLUMN permissoesIndividuais TEXT;
ALTER TABLE users ALTER COLUMN roleId DROP NOT NULL;
ALTER TABLE users ADD CONSTRAINT acesso_unico CHECK ((roleId IS NULL) <> (permissoesIndividuais IS NULL));
