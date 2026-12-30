import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/health -> vérifie que l'app ET la base répondent (SELECT 1). Léger, sans auth.
// `dbMs` révèle la latence de réveil quand la base Neon sort de veille (cold start) : un
// premier appel après inactivité affichera un dbMs élevé, les suivants ~quelques ms.
// Sert au monitoring et, si on l'accepte (budget compute Neon), à un warm ping externe.
//
// ⚠️ NE PAS SUPPRIMER cette route même si le keep-alive externe (cron-job.org) est coupé : elle
// est utilisée par la bannière « Appli en maintenance » comme oracle de disponibilité de la base
// (cf. lib/apiFetch → isDbDown, components/MaintenanceBanner). Le CRON qui la pingue est distinct
// de la ROUTE : couper le ping ne nécessite pas de retirer l'endpoint (public, gratuit au repos).
// La détection dégrade proprement si on la retire quand même (404 → pas de faux positif), mais on
// perd alors la bannière hors du chemin de login.
//
// UN SECOND ESSAI avant le 503 : une connexion ratée isolée (réveil de Neon, socket coupée) se
// rétablit d'ordinaire aussitôt, et ce 503 déclenche un mail d'échec ET la bannière de maintenance.
// Chaque échec est journalisé, sinon rien ne dit POURQUOI la base n'a pas répondu. Pas de troisième
// essai : à 10 s de délai de connexion chacun (lib/db), on dépasserait les 30 s de cron-job.org.
const ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;

export async function GET() {
  const t0 = Date.now();
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const t = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      return NextResponse.json({ ok: true, dbMs: Date.now() - t0 });
    } catch (e) {
      console.error(`[health] SELECT 1 échoué (essai ${attempt}/${ATTEMPTS}, ${Date.now() - t} ms):`, e);
      if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  return NextResponse.json({ ok: false }, { status: 503 });
}
