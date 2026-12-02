-- Condições "Normais" passam a se chamar "Simples" (Notion › Lista de Condições, campo Nível).
-- Atualiza as linhas já sincronizadas e o formulário de criações da comunidade.
BEGIN;

UPDATE aster.condicoes SET nivel = 'Simples' WHERE nivel = 'Normal';

UPDATE comunidade.categoria
SET campos = (
  SELECT jsonb_agg(
    CASE WHEN c->>'chave' = 'nivel'
      THEN jsonb_set(c, '{opcoes}', '["Simples","Complexa"]'::jsonb)
      ELSE c END
    ORDER BY ord)
  FROM jsonb_array_elements(campos) WITH ORDINALITY AS t(c, ord)
)
WHERE slug = 'condicao';

COMMIT;
