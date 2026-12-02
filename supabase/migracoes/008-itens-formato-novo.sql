-- 008: Itens no formato novo (Notion › Databases › Itens › Rework da Base).
-- O efeito em jogo passa a ser o corpo da página (coluna `conteudo`); Descrição é só aparência/narrativa.
-- Saem Empunhadura, Alcance, Efeito e Modo de Uso; entram Espaço de Uso, Tempo de Uso e Modo de Consumo.
-- Depois de rodar: `npm run sync:notion -- --full --only=itens`.
BEGIN;

ALTER TABLE aster.itens
  ADD COLUMN IF NOT EXISTS espaco_de_uso   TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tempo_de_uso    TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS modo_de_consumo TEXT,
  ADD COLUMN IF NOT EXISTS descricao       TEXT,
  DROP COLUMN IF EXISTS empunhadura,
  DROP COLUMN IF EXISTS modo_de_uso,
  DROP COLUMN IF EXISTS alcance,
  DROP COLUMN IF EXISTS efeito;

-- "Ocupa 1 Espaço", "5x Ocupam 1 Espaço", "Não ocupa espaço": texto, não número.
ALTER TABLE aster.itens ALTER COLUMN qtd_por_espaco TYPE TEXT USING qtd_por_espaco::TEXT;

-- Criações da comunidade: mesmo formato das bases oficiais.
UPDATE comunidade.categoria SET campos = '[
  {"chave":"tipo","rotulo":"Tipo","tipo":"escolha","opcoes":["Arma","Arma de Caça","Proteção","Veste","Ferramenta","Compartimento","Instrumento Musical","Artefato","Engenhoca","Munição","Medicamento","Imóvel","Planta","Fungo","Animal","Mineral","Químico","Antigo","Mágico","Luxo"]},
  {"chave":"raridade","rotulo":"Raridade","tipo":"escolha","opcoes":["Comum","Notável","Renomado","Heróico","Lendário","Inigualável"]},
  {"chave":"espaco_de_uso","rotulo":"Espaço de uso","tipo":"escolha","opcoes":["Guardado","Equipado","Em mãos","Imóvel"]},
  {"chave":"tempo_de_uso","rotulo":"Tempo de uso","tipo":"escolha","opcoes":["Passivo","Ação","Reação","Ação Livre","Sem Uso"]},
  {"chave":"modo_de_consumo","rotulo":"Modo de consumo","tipo":"escolha","opcoes":["Durável","Consumível"]},
  {"chave":"preco_unitario","rotulo":"Preço unitário","tipo":"texto"},
  {"chave":"qtd_por_espaco","rotulo":"Espaço ocupado","tipo":"texto"},
  {"chave":"descricao","rotulo":"Descrição (aparência)","tipo":"longo"}
]'::JSONB
WHERE slug = 'item';

COMMIT;
