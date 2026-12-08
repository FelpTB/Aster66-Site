-- =============================================================================
-- 011 — Perfil do usuário: fotos de perfil (Storage) e exclusão da própria conta
--
-- O nome exibido e o endereço da foto ficam no próprio Supabase Auth
-- (auth.users.raw_user_meta_data → user.user_metadata.full_name / avatar_url),
-- então não há tabela de perfil nova.
--
--   • bucket público `avatares`: cada usuário só escreve na pasta com o próprio id
--     (avatares/<uid>/arquivo.webp); qualquer um pode ver as fotos pelo link público.
--   • public.excluir_minha_conta(): apaga o usuário logado de auth.users. As fichas,
--     criações e mesas dele somem junto (ON DELETE CASCADE); comentários ficam sem autor.
--     O site apaga as fotos do Storage antes de chamar a função.
-- =============================================================================
BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatares', 'avatares', TRUE, 1048576, ARRAY['image/webp', 'image/png', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "avatares: dono lê"      ON storage.objects;
DROP POLICY IF EXISTS "avatares: dono envia"   ON storage.objects;
DROP POLICY IF EXISTS "avatares: dono troca"   ON storage.objects;
DROP POLICY IF EXISTS "avatares: dono apaga"   ON storage.objects;

-- Leitura pela API (listar/upsert). A imagem em si é servida pelo link público do bucket.
CREATE POLICY "avatares: dono lê" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatares' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "avatares: dono envia" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatares' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "avatares: dono troca" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatares' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT)
  WITH CHECK (bucket_id = 'avatares' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

CREATE POLICY "avatares: dono apaga" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatares' AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT);

-- Exclusão da própria conta (chamada pelo site com supabase.rpc('excluir_minha_conta')).
CREATE OR REPLACE FUNCTION public.excluir_minha_conta()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'É preciso estar conectado para excluir a conta.';
  END IF;
  DELETE FROM auth.users WHERE id = uid;
END;
$$;

REVOKE ALL ON FUNCTION public.excluir_minha_conta() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.excluir_minha_conta() TO authenticated;

COMMIT;
