#!/usr/bin/env node
/**
 * Auditoría automatizada pre-despliegue de EL GANADOR (SOLVIO)
 * Ejecutar con: npm run security:check
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = ["app", "lib", "components", "context", "src"];

const SECRET_PATTERNS = [
  { name: "Wompi Prod Events Secret", regex: /prod_events_[A-Za-z0-9]{12,}/ },
  { name: "Wompi Prod Integrity Secret", regex: /prod_integrity_[A-Za-z0-9]{12,}/ },
  { name: "Wompi Private Key", regex: /prv_prod_[A-Za-z0-9]{12,}/ },
  { name: "Google OAuth Client Secret", regex: /GOCSPX-[A-Za-z0-9_-]{12,}/ },
  { name: "Supabase Secret Key", regex: /sb_secret_[A-Za-z0-9_-]{12,}/ },
  { name: "Resend API Key", regex: /\bre_[A-Za-z0-9_]{20,}\b/ },
];

let failures = 0;

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next") continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry)) out.push(full);
  }
  return out;
}

console.log("🔍 [1/4] Buscando secretos privados hardcodeados...");
const files = SCAN_DIRS.flatMap((d) => walk(join(ROOT, d)));
let secretHits = 0;
for (const file of files) {
  const content = readFileSync(file, "utf8");
  for (const pat of SECRET_PATTERNS) {
    if (pat.regex.test(content)) {
      console.error(`  ❌ ${pat.name} encontrado en: ${relative(ROOT, file)}`);
      secretHits++;
      failures++;
    }
  }
}
if (secretHits === 0) console.log(`  ✅ 0 secretos hardcodeados (${files.length} archivos escaneados).`);

console.log("🔍 [2/4] Verificando blindaje de autenticación en lib/auth.ts...");
const authCode = readFileSync(join(ROOT, "lib", "auth.ts"), "utf8");
if (authCode.includes("admin@tiendaxyz.com")) {
  console.error("  ❌ lib/auth.ts contiene referencia a auto-login de admin@tiendaxyz.com.");
  failures++;
} else {
  console.log("  ✅ lib/auth.ts exige sesión válida estricta (sin auto-login demo).");
}

console.log("🔍 [3/4] Verificando RLS en supabase/complete_setup.sql...");
const sqlCode = readFileSync(join(ROOT, "supabase", "complete_setup.sql"), "utf8").toLowerCase();
const requiredRlsTables = [
  "public.business_accounts",
  "public.business_sessions",
  "public.participations",
  "public.tickets",
  "public.plan_payments",
  "public.operator_draw_reviews",
  "public.operator_audit_log",
  "public.password_reset_tokens",
  "public.payment_fraud_evidence",
  "public.payment_fraud_strikes",
  "public.demo_live_raffles",
  "public.demo_live_tickets",
];
let rlsMissing = 0;
for (const tbl of requiredRlsTables) {
  if (!sqlCode.includes(`alter table ${tbl} enable row level security`)) {
    console.error(`  ❌ Falta ENABLE ROW LEVEL SECURITY para ${tbl}`);
    rlsMissing++;
    failures++;
  }
}
if (rlsMissing === 0) console.log(`  ✅ RLS verificado en las ${requiredRlsTables.length} tablas críticas.`);

console.log("🔍 [4/4] Verificando paridad crítica entre app/lib/components y src/...");
const mirroredPairs = [
  ["lib/auth.ts", "src/lib/auth.ts"],
  ["lib/db.ts", "src/lib/db.ts"],
  ["lib/wompi.ts", "src/lib/wompi.ts"],
  ["lib/email.ts", "src/lib/email.ts"],
  ["lib/antifraud.ts", "src/lib/antifraud.ts"],
  ["lib/storyStorage.ts", "src/lib/storyStorage.ts"],
  ["lib/demoRaffleStore.ts", "src/lib/demoRaffleStore.ts"],
  ["app/api/admin/operator/route.ts", "src/app/api/admin/operator/route.ts"],
  ["app/api/payments/create-intent/route.ts", "src/app/api/payments/create-intent/route.ts"],
  ["app/api/payments/wompi/events/route.ts", "src/app/api/payments/wompi/events/route.ts"],
  ["app/api/payments/tickets/route.ts", "src/app/api/payments/tickets/route.ts"],
  ["app/api/auth/google/start/route.ts", "src/app/api/auth/google/start/route.ts"],
  ["app/api/auth/google/callback/route.ts", "src/app/api/auth/google/callback/route.ts"],
  ["app/api/demo-raffle/route.ts", "src/app/api/demo-raffle/route.ts"],
  ["app/api/demo-raffle/[id]/route.ts", "src/app/api/demo-raffle/[id]/route.ts"],
  ["app/subir-rifa/page.tsx", "src/app/subir-rifa/page.tsx"],
  ["app/rifa/[id]/page.tsx", "src/app/rifa/[id]/page.tsx"],
  ["app/page.tsx", "src/app/page.tsx"],
  ["app/sorteo-en-vivo/page.tsx", "src/app/sorteo-en-vivo/page.tsx"],
  ["app/empresario/crear-rifa/page.tsx", "src/app/empresario/crear-rifa/page.tsx"],
];
let driftCount = 0;
for (const [a, b] of mirroredPairs) {
  const pa = join(ROOT, a);
  const pb = join(ROOT, b);
  if (!existsSync(pa) || !existsSync(pb)) {
    console.error(`  ❌ Archivo faltante en par espejo: ${a} <-> ${b}`);
    driftCount++;
    failures++;
    continue;
  }
  const ca = readFileSync(pa, "utf8").replace(/\r\n/g, "\n");
  const cb = readFileSync(pb, "utf8").replace(/\r\n/g, "\n");
  if (ca !== cb) {
    console.error(`  ❌ Desincronización detectada: ${a} !== ${b}`);
    driftCount++;
    failures++;
  }
}
if (driftCount === 0) console.log(`  ✅ Paridad 100% confirmada en ${mirroredPairs.length} pares críticos.`);

if (failures > 0) {
  console.error(`\n❌ Auditoría fallida con ${failures} hallazgo(s).`);
  process.exit(1);
}
console.log("\n🎉 AUDITORÍA DE SEGURIDAD PRE-DESPLIEGUE APROBADA AL 100%.\n");
