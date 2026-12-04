-- =============================================================================
-- 007 — Mesa do Mestre online (esquema "mesa")
--
--   mesa.sessao       → uma mesa aberta pelo mestre: código de convite, modo de confiança,
--                       snapshot público da cena (`estado`) e até qual evento ele vale (`seq`).
--   mesa.participante → quem entrou pelo código: papel (jogador/espectador) e os tokens que controla.
--   mesa.evento       → cada mudança da cena (lote): lista de mudanças {c: coleção, i: id, v: valor}.
--                       `pendente` = jogada de jogador esperando o mestre (modo aprovação).
--   mesa.segredo      → versão completa dos itens que os jogadores não podem ver (tokens ocultos,
--                       notas do mestre). Só o mestre lê.
--
-- Regras (RLS):
--   • só participantes e o mestre leem a sessão, os participantes e os eventos;
--   • entrar numa mesa é pela função mesa.entrar(codigo, nome) — o código é o convite;
--   • o mestre publica qualquer mudança; o jogador publica mudanças nos próprios tokens e no registro;
--     no modo "direto" também em outros tokens, efeitos e zonas (aplicar a própria jogada);
--     no modo "aprovação" isso só entra como pendente, e o mestre aprova ou recusa;
--   • espectador só lê; segredos só o mestre.
--
-- DEPOIS DE RODAR: Settings → API (Data API) → "Exposed schemas" → adicione `mesa` e salve.
-- O Realtime das tabelas é ligado aqui (publicação supabase_realtime).
-- =============================================================================
BEGIN;

CREATE SCHEMA IF NOT EXISTS mesa;
GRANT USAGE ON SCHEMA mesa TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mesa.sessao (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mestre        UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  nome          TEXT NOT NULL DEFAULT 'Mesa' CHECK (char_length(nome) <= 120),
  codigo        TEXT NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z0-9]{6}$'),
  modo          TEXT NOT NULL DEFAULT 'direto' CHECK (modo IN ('direto', 'aprovacao')),
  aberta        BOOLEAN NOT NULL DEFAULT TRUE,
  estado        JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (pg_column_size(estado) < 12000000),
  seq           BIGINT NOT NULL DEFAULT 0,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mesa_sessao_mestre ON mesa.sessao (mestre, atualizado_em DESC);

CREATE TABLE IF NOT EXISTS mesa.participante (
  sessao_id  UUID NOT NULL REFERENCES mesa.sessao (id) ON DELETE CASCADE,
  usuario_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  nome       TEXT NOT NULL DEFAULT 'Jogador' CHECK (char_length(nome) <= 60),
  papel      TEXT NOT NULL DEFAULT 'jogador' CHECK (papel IN ('jogador', 'espectador')),
  tokens     TEXT[] NOT NULL DEFAULT '{}',
  entrou_em  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (sessao_id, usuario_id)
);

CREATE TABLE IF NOT EXISTS mesa.evento (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, -- a ordem dos eventos (seq)
  sessao_id  UUID NOT NULL REFERENCES mesa.sessao (id) ON DELETE CASCADE,
  autor      UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  cliente    TEXT CHECK (char_length(cliente) <= 40),          -- aba que publicou (para ignorar o próprio eco)
  rotulo     TEXT CHECK (char_length(rotulo) <= 200),
  muds       JSONB NOT NULL CHECK (jsonb_typeof(muds) = 'array' AND pg_column_size(muds) < 900000),
  pendente   BOOLEAN NOT NULL DEFAULT FALSE,
  situacao   TEXT CHECK (situacao IN ('aprovado', 'recusado')),
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mesa_evento_sessao ON mesa.evento (sessao_id, id);

CREATE TABLE IF NOT EXISTS mesa.segredo (
  sessao_id UUID NOT NULL REFERENCES mesa.sessao (id) ON DELETE CASCADE,
  col       TEXT NOT NULL,
  item_id   TEXT NOT NULL,
  dados     JSONB NOT NULL,
  PRIMARY KEY (sessao_id, col, item_id)
);

-- Replica identity completa: o Realtime manda a linha inteira nos UPDATEs (aprovação/recusa).
ALTER TABLE mesa.evento REPLICA IDENTITY FULL;
ALTER TABLE mesa.participante REPLICA IDENTITY FULL;
ALTER TABLE mesa.sessao REPLICA IDENTITY FULL;

CREATE OR REPLACE FUNCTION mesa.set_atualizado_em() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.atualizado_em := NOW(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS tr_mesa_sessao_au ON mesa.sessao;
CREATE TRIGGER tr_mesa_sessao_au BEFORE UPDATE ON mesa.sessao FOR EACH ROW EXECUTE PROCEDURE mesa.set_atualizado_em();

-- ---------------------------------------------------------------------------
-- Funções de apoio (SECURITY DEFINER: evitam recursão de RLS entre as tabelas)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mesa.eh_mestre(sid UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = mesa, public AS $$
  SELECT EXISTS (SELECT 1 FROM mesa.sessao WHERE id = sid AND mestre = auth.uid());
$$;

CREATE OR REPLACE FUNCTION mesa.eh_participante(sid UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = mesa, public AS $$
  SELECT EXISTS (SELECT 1 FROM mesa.participante WHERE sessao_id = sid AND usuario_id = auth.uid());
$$;

-- Entrar numa mesa pelo código. Devolve o id da sessão (ou erro se o código não existe / mesa fechada).
CREATE OR REPLACE FUNCTION mesa.entrar(p_codigo TEXT, p_nome TEXT) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = mesa, public AS $$
DECLARE s mesa.sessao;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta para participar de uma mesa.'; END IF;
  SELECT * INTO s FROM mesa.sessao WHERE codigo = upper(trim(p_codigo));
  IF NOT FOUND THEN RAISE EXCEPTION 'Código de mesa não encontrado.'; END IF;
  IF NOT s.aberta THEN RAISE EXCEPTION 'Esta mesa está fechada.'; END IF;
  IF s.mestre = auth.uid() THEN RETURN s.id; END IF;
  INSERT INTO mesa.participante (sessao_id, usuario_id, nome)
  VALUES (s.id, auth.uid(), left(coalesce(nullif(trim(p_nome), ''), 'Jogador'), 60))
  ON CONFLICT (sessao_id, usuario_id) DO UPDATE SET nome = EXCLUDED.nome;
  RETURN s.id;
END $$;

-- O que um evento pode conter, conforme o papel e o modo da mesa.
CREATE OR REPLACE FUNCTION mesa.pode_publicar(sid UUID, p_muds JSONB, p_pendente BOOLEAN) RETURNS BOOLEAN
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = mesa, public AS $$
DECLARE
  s mesa.sessao;
  p mesa.participante;
  m JSONB;
  c TEXT;
BEGIN
  SELECT * INTO s FROM mesa.sessao WHERE id = sid;
  IF NOT FOUND OR NOT s.aberta THEN RETURN FALSE; END IF;
  IF s.mestre = auth.uid() THEN RETURN NOT p_pendente; END IF;
  SELECT * INTO p FROM mesa.participante WHERE sessao_id = sid AND usuario_id = auth.uid();
  IF NOT FOUND OR p.papel <> 'jogador' THEN RETURN FALSE; END IF;
  IF p_pendente THEN RETURN s.modo = 'aprovacao'; END IF; -- quem decide é o mestre
  FOR m IN SELECT * FROM jsonb_array_elements(p_muds) LOOP
    c := m->>'c';
    IF c = 'registro' THEN CONTINUE; END IF;
    IF c = 'tokens' AND (m->>'i') = ANY (p.tokens) THEN CONTINUE; END IF;
    IF s.modo = 'direto' AND c IN ('tokens', 'efeitos', 'zonas') THEN CONTINUE; END IF;
    RETURN FALSE;
  END LOOP;
  RETURN TRUE;
END $$;

-- Código de convite de 6 letras/números (sem 0/O/1/I para não confundir).
CREATE OR REPLACE FUNCTION mesa.novo_codigo() RETURNS TEXT
LANGUAGE plpgsql VOLATILE SET search_path = mesa, public AS $$
DECLARE
  alfabeto TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  cod TEXT;
BEGIN
  LOOP
    cod := '';
    FOR i IN 1..6 LOOP cod := cod || substr(alfabeto, 1 + floor(random() * length(alfabeto))::INT, 1); END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM mesa.sessao WHERE codigo = cod);
  END LOOP;
  RETURN cod;
END $$;
ALTER TABLE mesa.sessao ALTER COLUMN codigo SET DEFAULT mesa.novo_codigo();

GRANT EXECUTE ON FUNCTION mesa.eh_mestre(UUID), mesa.eh_participante(UUID), mesa.entrar(TEXT, TEXT),
  mesa.pode_publicar(UUID, JSONB, BOOLEAN), mesa.novo_codigo() TO authenticated;

-- ---------------------------------------------------------------------------
-- Permissões e RLS
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA mesa FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON mesa.sessao, mesa.participante, mesa.evento, mesa.segredo TO authenticated;

ALTER TABLE mesa.sessao       ENABLE ROW LEVEL SECURITY;
ALTER TABLE mesa.participante ENABLE ROW LEVEL SECURITY;
ALTER TABLE mesa.evento       ENABLE ROW LEVEL SECURITY;
ALTER TABLE mesa.segredo      ENABLE ROW LEVEL SECURITY;

-- sessão
DROP POLICY IF EXISTS sessao_ler ON mesa.sessao;
CREATE POLICY sessao_ler ON mesa.sessao FOR SELECT TO authenticated
  USING (mestre = auth.uid() OR mesa.eh_participante(id));
DROP POLICY IF EXISTS sessao_criar ON mesa.sessao;
CREATE POLICY sessao_criar ON mesa.sessao FOR INSERT TO authenticated WITH CHECK (mestre = auth.uid());
DROP POLICY IF EXISTS sessao_mestre ON mesa.sessao;
CREATE POLICY sessao_mestre ON mesa.sessao FOR UPDATE TO authenticated USING (mestre = auth.uid()) WITH CHECK (mestre = auth.uid());
DROP POLICY IF EXISTS sessao_apagar ON mesa.sessao;
CREATE POLICY sessao_apagar ON mesa.sessao FOR DELETE TO authenticated USING (mestre = auth.uid());

-- participantes (entram pela função mesa.entrar; o mestre muda papel e tokens; cada um pode sair)
DROP POLICY IF EXISTS participante_ler ON mesa.participante;
CREATE POLICY participante_ler ON mesa.participante FOR SELECT TO authenticated
  USING (mesa.eh_mestre(sessao_id) OR mesa.eh_participante(sessao_id));
DROP POLICY IF EXISTS participante_mestre ON mesa.participante;
CREATE POLICY participante_mestre ON mesa.participante FOR UPDATE TO authenticated
  USING (mesa.eh_mestre(sessao_id)) WITH CHECK (mesa.eh_mestre(sessao_id));
DROP POLICY IF EXISTS participante_sair ON mesa.participante;
CREATE POLICY participante_sair ON mesa.participante FOR DELETE TO authenticated
  USING (usuario_id = auth.uid() OR mesa.eh_mestre(sessao_id));

-- eventos
DROP POLICY IF EXISTS evento_ler ON mesa.evento;
CREATE POLICY evento_ler ON mesa.evento FOR SELECT TO authenticated
  USING (mesa.eh_mestre(sessao_id) OR mesa.eh_participante(sessao_id));
DROP POLICY IF EXISTS evento_publicar ON mesa.evento;
CREATE POLICY evento_publicar ON mesa.evento FOR INSERT TO authenticated
  WITH CHECK (autor = auth.uid() AND situacao IS NULL AND mesa.pode_publicar(sessao_id, muds, pendente));
DROP POLICY IF EXISTS evento_decidir ON mesa.evento;
CREATE POLICY evento_decidir ON mesa.evento FOR UPDATE TO authenticated
  USING (mesa.eh_mestre(sessao_id)) WITH CHECK (mesa.eh_mestre(sessao_id));
DROP POLICY IF EXISTS evento_apagar ON mesa.evento;
CREATE POLICY evento_apagar ON mesa.evento FOR DELETE TO authenticated USING (mesa.eh_mestre(sessao_id));

-- segredos
DROP POLICY IF EXISTS segredo_mestre ON mesa.segredo;
CREATE POLICY segredo_mestre ON mesa.segredo FOR ALL TO authenticated
  USING (mesa.eh_mestre(sessao_id)) WITH CHECK (mesa.eh_mestre(sessao_id));

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE mesa.evento; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE mesa.participante; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE mesa.sessao; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

COMMIT;
