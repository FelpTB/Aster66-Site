// Página "Meu perfil": nome exibido, foto, e-mail, senha, sessões e exclusão da conta.
(() => {
  const DB = window.AsterDB;
  const $ = (id) => document.getElementById(id);
  // Mensagens que o Supabase põe no endereço ao voltar de um link de e-mail (lidas antes de ele limpar).
  const hash = new URLSearchParams(location.hash.slice(1));
  let usuario = null;

  const msg = (el, texto, tipo = "ok") => { el.className = "form-msg " + tipo; el.textContent = texto; };
  const ocupado = async (btn, fn) => {
    btn.disabled = true;
    try { await fn(); } finally { btn.disabled = false; }
  };

  function aviso(texto) {
    const el = $("perfil-aviso");
    el.textContent = texto; el.hidden = !texto;
  }

  // ---------- Estados da página ----------
  function render(u) {
    usuario = u;
    $("perfil-carregando").hidden = true;
    $("perfil-deslogado").hidden = !!u;
    $("perfil-conteudo").hidden = !u;
    if (!u) return;
    const fIdent = $("form-identidade");
    if (document.activeElement !== fIdent.nome) fIdent.nome.value = DB.auth.nome(u);
    desenharAvatar(u);
    $("perfil-email-atual").textContent = u.email || "—";
    const pend = $("perfil-email-pendente");
    pend.hidden = !u.new_email;
    pend.textContent = u.new_email ? `Troca pendente para ${u.new_email}: confirme pelo link enviado.` : "";
    $("form-senha").usuario.value = u.email || "";
  }

  function desenharAvatar(u) {
    const foto = DB.auth.avatar(u);
    const img = $("perfil-avatar-img");
    img.hidden = !foto;
    if (foto) img.src = foto; else img.removeAttribute("src");
    $("perfil-avatar-inicial").textContent = foto ? "" : (DB.auth.nome(u) || "?").trim().charAt(0).toUpperCase();
    $("perfil-remover-foto").hidden = !foto;
  }

  if (!DB || !DB.ativo) {
    $("perfil-carregando").hidden = true;
    $("perfil-offline").hidden = false;
    return;
  }

  $("perfil-entrar").addEventListener("click", () => window.abrirLogin?.());
  DB.auth.usuario().then(render);
  document.addEventListener("aster:auth", (e) => render(e.detail));

  // Volta de um link de e-mail.
  if (hash.get("message")) {
    aviso(/other email/i.test(hash.get("message"))
      ? "Link confirmado. Agora confirme também pelo link enviado ao outro endereço para concluir a troca de e-mail."
      : hash.get("message").replace(/\+/g, " "));
    history.replaceState(null, "", location.pathname + location.search);
  } else if (hash.get("type") === "email_change") {
    aviso("E-mail alterado com sucesso.");
  }

  // ---------- Nome ----------
  $("form-identidade").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget, m = $("msg-identidade");
    const nome = form.nome.value.trim().replace(/\s+/g, " ");
    if (nome.length < 2) return msg(m, "O nome precisa ter pelo menos 2 caracteres.", "err");
    ocupado(form.querySelector("[type=submit]"), async () => {
      try {
        render(await DB.auth.atualizarPerfil({ full_name: nome }));
        msg(m, "Nome salvo.");
      } catch (err) { msg(m, err.message, "err"); }
    });
  });

  // ---------- Foto ----------
  // Recorta no centro e reduz para 256×256 antes de enviar (fica leve e sempre quadrada).
  async function prepararFoto(arquivo) {
    if (!/^image\//.test(arquivo.type)) throw new Error("Escolha um arquivo de imagem.");
    if (arquivo.size > 15 * 1024 * 1024) throw new Error("Imagem grande demais (máximo 15 MB).");
    let bmp;
    try { bmp = await createImageBitmap(arquivo); }
    catch { throw new Error("Não foi possível ler essa imagem."); }
    const lado = Math.min(bmp.width, bmp.height), T = 256;
    const cv = document.createElement("canvas");
    cv.width = cv.height = T;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, T, T);
    bmp.close?.();
    const blob = (t, q) => new Promise((res) => cv.toBlob(res, t, q));
    let b = await blob("image/webp", 0.88);
    if (!b || b.type !== "image/webp") b = await blob("image/jpeg", 0.9); // navegadores sem WebP no canvas
    return b;
  }

  $("perfil-arquivo").addEventListener("change", async (e) => {
    const input = e.currentTarget, arquivo = input.files[0], m = $("msg-identidade");
    input.value = "";
    if (!arquivo) return;
    const rotulo = input.closest("label");
    rotulo.classList.add("ocupado");
    msg(m, "Enviando foto…", "");
    try {
      await DB.auth.enviarAvatar(await prepararFoto(arquivo));
      render(await DB.auth.usuario());
      msg(m, "Foto atualizada.");
    } catch (err) { msg(m, err.message, "err"); }
    finally { rotulo.classList.remove("ocupado"); }
  });

  $("perfil-remover-foto").addEventListener("click", (e) => ocupado(e.currentTarget, async () => {
    const m = $("msg-identidade");
    try {
      await DB.auth.removerAvatar();
      render(await DB.auth.usuario());
      msg(m, "Foto removida.");
    } catch (err) { msg(m, err.message, "err"); }
  }));

  // ---------- E-mail ----------
  $("form-email").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget, m = $("msg-email");
    const email = form.email.value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg(m, "Informe um e-mail válido.", "err");
    if (email === (usuario?.email || "").toLowerCase()) return msg(m, "Esse já é o seu e-mail.", "err");
    ocupado(form.querySelector("[type=submit]"), async () => {
      try {
        const u = await DB.auth.trocarEmail(email);
        if (u) render(u);
        form.reset();
        msg(m, u?.email?.toLowerCase() === email
          ? "E-mail alterado."
          : `Enviamos o link de confirmação. Abra-o no e-mail ${u?.new_email || email} (e, se pedir, também no endereço atual).`);
      } catch (err) {
        msg(m, /already been registered|already registered|email_exists/i.test(err.message) ? "Já existe uma conta com esse e-mail." : err.message, "err");
      }
    });
  });

  // ---------- Senha ----------
  $("form-senha").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget, m = $("msg-senha");
    const atual = form.atual.value, nova = form.nova.value;
    if (!atual) return msg(m, "Informe a senha atual.", "err");
    if (nova.length < 6) return msg(m, "A nova senha precisa ter pelo menos 6 caracteres.", "err");
    if (nova !== form.repete.value) return msg(m, "As duas senhas novas não são iguais.", "err");
    if (nova === atual) return msg(m, "A nova senha é igual à atual.", "err");
    ocupado(form.querySelector("[type=submit]"), async () => {
      try {
        await DB.auth.trocarSenha(atual, nova);
        const sairOutros = form.sairOutros.checked;
        if (sairOutros) await DB.auth.sairDosOutros().catch(() => {});
        form.reset(); form.sairOutros.checked = true;
        form.usuario.value = usuario?.email || "";
        msg(m, sairOutros ? "Senha trocada. Os outros aparelhos foram desconectados." : "Senha trocada.");
      } catch (err) {
        msg(m, /different from the old|same_password/i.test(err.message) ? "A nova senha é igual à atual." : err.message, "err");
      }
    });
  });

  // ---------- Sessões ----------
  $("perfil-sair-outros").addEventListener("click", (e) => ocupado(e.currentTarget, async () => {
    try { await DB.auth.sairDosOutros(); msg($("msg-sessoes"), "Pronto: só este aparelho continua conectado."); }
    catch (err) { msg($("msg-sessoes"), err.message, "err"); }
  }));
  $("perfil-sair-todos").addEventListener("click", (e) => ocupado(e.currentTarget, async () => {
    try { await DB.auth.sairDeTodos(); }
    catch (err) { msg($("msg-sessoes"), err.message, "err"); }
  }));

  // ---------- Excluir conta ----------
  const dlg = $("dlg-excluir"), fEx = $("form-excluir"), btnEx = $("btn-excluir-confirma");
  $("perfil-excluir").addEventListener("click", () => {
    fEx.reset(); btnEx.disabled = true; $("msg-excluir").textContent = "";
    dlg.showModal(); fEx.confirma.focus();
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.hasAttribute("data-close")) dlg.close();
  });
  fEx.confirma.addEventListener("input", () => { btnEx.disabled = fEx.confirma.value.trim().toUpperCase() !== "EXCLUIR"; });
  fEx.addEventListener("submit", (e) => {
    e.preventDefault();
    if (btnEx.disabled) return;
    ocupado(btnEx, async () => {
      try {
        await DB.auth.excluirConta();
        dlg.close();
        aviso("Sua conta foi excluída. Até a próxima aventura.");
      } catch (err) { msg($("msg-excluir"), err.message, "err"); }
    });
  });
})();
