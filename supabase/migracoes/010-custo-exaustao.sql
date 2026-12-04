-- 010: o Notion trocou "Custo em Energia" por "Custo em Exaustão" na base Cartas.
-- A coluna antiga fica (vazia) para não quebrar nada; o site lê custo_em_exaustao primeiro.
-- Depois de rodar: `npm run sync:notion -- --full --only=cartas`.
ALTER TABLE aster.cartas ADD COLUMN IF NOT EXISTS custo_em_exaustao TEXT[] NOT NULL DEFAULT '{}';
