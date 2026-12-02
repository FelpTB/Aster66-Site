#!/usr/bin/env node
// Roda as migrações de supabase/migracoes/ no banco (DATABASE_URL no .env, conexão direta do Postgres).
// As aplicadas ficam registradas em public.migracoes_aplicadas, então rodar de novo é seguro.
//
//   npm run migrar                          → mostra as pendentes (não muda nada)
//   npm run migrar -- --aplicar             → aplica as pendentes, em ordem
//   npm run migrar -- --registrar=002,007   → marca como já aplicadas (rodadas à mão no SQL Editor)
//
// Cada arquivo roda inteiro numa transação; se falhar, nada dele fica no banco e o script para.
"use strict";
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
const { carregarEnv } = require("./sync-notion.js");

const PASTA = path.join(__dirname, "..", "supabase", "migracoes");
const args = process.argv.slice(2);
const APLICAR = args.includes("--aplicar");
const REGISTRAR = (args.find((a) => a.startsWith("--registrar=")) || "").slice(12).split(",").map((s) => s.trim()).filter(Boolean);

const numero = (arq) => (/^(\d+)-/.exec(arq) || [])[1];

async function main() {
  carregarEnv();
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL no .env (Dashboard → Connect → Session pooler).");
  const db = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    await db.query(`CREATE TABLE IF NOT EXISTS public.migracoes_aplicadas (
      arquivo TEXT PRIMARY KEY, aplicada_em TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await db.query("REVOKE ALL ON public.migracoes_aplicadas FROM anon, authenticated");

    const arquivos = fs.readdirSync(PASTA).filter((a) => /^\d+-.*\.sql$/.test(a)).sort();
    const feitas = new Set((await db.query("SELECT arquivo FROM public.migracoes_aplicadas")).rows.map((r) => r.arquivo));

    for (const n of REGISTRAR) {
      const arq = arquivos.find((a) => numero(a) === n.padStart(3, "0"));
      if (!arq) throw new Error(`Migração ${n} não encontrada em supabase/migracoes/.`);
      await db.query("INSERT INTO public.migracoes_aplicadas (arquivo) VALUES ($1) ON CONFLICT DO NOTHING", [arq]);
      feitas.add(arq);
      console.log(`✔ registrada como aplicada: ${arq}`);
    }

    const pendentes = arquivos.filter((a) => !feitas.has(a));
    if (!pendentes.length) return console.log("Nenhuma migração pendente.");
    if (!APLICAR) {
      console.log(`Pendentes:\n${pendentes.map((a) => "  · " + a).join("\n")}\n\nPara aplicar: npm run migrar -- --aplicar`);
      return;
    }
    for (const arq of pendentes) {
      // Os arquivos já trazem BEGIN/COMMIT; tirá-los deixa a transação (e o registro) por conta do script.
      const sql = fs.readFileSync(path.join(PASTA, arq), "utf8").replace(/^\s*(BEGIN|COMMIT)\s*;\s*$/gim, "");
      process.stdout.write(`▸ ${arq}… `);
      try {
        await db.query("BEGIN");
        await db.query(sql);
        await db.query("INSERT INTO public.migracoes_aplicadas (arquivo) VALUES ($1)", [arq]);
        await db.query("COMMIT");
        console.log("ok");
      } catch (e) {
        await db.query("ROLLBACK").catch(() => {});
        console.log("falhou");
        throw new Error(`${arq}: ${e.message}`);
      }
    }
  } finally {
    await db.end();
  }
}

main().catch((e) => { console.error("✖ " + e.message); process.exit(1); });
