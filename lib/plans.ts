export const plans = {
  gratis: {
    name: "Gratis",
    tagline: "Prueba el panel sin publicar rifas reales.",
    rafflesPerMonth: null,
    rafflesPerYear: null,
    maxSimultaneousRaffles: 0,
    cartonSizes: [100],
    maxTicketsPerDraw: 100,
    maxRaffleGain: 0,
    commissionPercent: 0,
    subscriptionPrice: 0,
    subscriptionPeriod: "sin costo",
    panelAccess: "Limitado",
    businessProfile: false,
    crm: false,
    rouletteDrawsPerYear: null,
    liveDrawTools: null,
    demoOnly: true,
    features: [
      "Acceso limitado al panel de demostración",
      "Perfil de prueba; sin publicación ni ventas de rifas reales",
    ],
  },
  basico: {
    name: "Básico",
    tagline: "Abre tu tienda y realiza hasta 5 rifas legales al año.",
    rafflesPerMonth: 1,
    rafflesPerYear: 5,
    maxSimultaneousRaffles: 1,
    cartonSizes: [100],
    maxTicketsPerDraw: 100,
    maxRaffleGain: 3_500_000,
    commissionPercent: 10,
    subscriptionPrice: 39_000,
    subscriptionPeriod: "al mes",
    panelAccess: "Básico",
    businessProfile: true,
    crm: false,
    rouletteDrawsPerYear: null,
    liveDrawTools: null,
    demoOnly: false,
    features: [
      "Hasta 5 rifas al año (1 activa a la vez)",
      "Sorteos vinculados a Loterías Oficiales de Colombia",
      "Generador de solicitud para radicación local",
    ],
  },
  pro: {
    name: "Pro",
    tagline: "Gestiona hasta 10 rifas al año con balotera digital y CRM de clientes.",
    rafflesPerMonth: 2,
    rafflesPerYear: 10,
    maxSimultaneousRaffles: 2,
    cartonSizes: [100, 200, 300, 400, 500],
    maxTicketsPerDraw: 500,
    maxRaffleGain: 15_000_000,
    commissionPercent: 10,
    subscriptionPrice: 89_000,
    subscriptionPeriod: "al mes",
    panelAccess: "Profesional",
    businessProfile: true,
    crm: true,
    rouletteDrawsPerYear: 20,
    liveDrawTools: { annualQuota: 20, modes: ["balotas", "ruleta"], wheelPlayerOptions: [10, 20, 30, 40, 50] },
    demoOnly: false,
    features: [
      "Hasta 10 rifas al año (hasta 2 simultáneas)",
      "Balotera digital oficial y ruleta interactiva en vivo",
      "CRM de clientes y difusión de ofertas por WhatsApp/correo",
      "Acta de entrega oficial con protección Habeas Data",
    ],
  },
  empresarial: {
    name: "Empresarial",
    tagline: "Tope legal Coljuegos: hasta 15 rifas al año y actas notariales.",
    rafflesPerMonth: null,
    rafflesPerYear: 15,
    maxSimultaneousRaffles: 3,
    cartonSizes: null,
    maxTicketsPerDraw: 1_000,
    maxRaffleGain: 80_000_000,
    commissionPercent: 10,
    subscriptionPrice: 199_000,
    subscriptionPeriod: "al mes",
    panelAccess: "Empresarial VIP",
    businessProfile: true,
    crm: true,
    rouletteDrawsPerYear: 50,
    liveDrawTools: { annualQuota: 50, modes: ["balotas", "ruleta"], wheelPlayerOptions: [10, 20, 30, 40, 50] },
    demoOnly: false,
    features: [
      "Tope máximo legal Coljuegos: hasta 15 rifas al año (3 simultáneas)",
      "Cartones de hasta 1.000 números",
      "Balotera y ruleta en vivo de alta capacidad (50 usos/año)",
      "Acta notarial digital con sello SHA-256 para auditoría fiscal",
      "Soporte prioritario VIP 24/7",
    ],
  },
} as const;

export const raffleTerritoryNotice = "El Ganador opera dentro del marco legal colombiano. Cada rifa real debe contar con el registro y la autorización aplicables a su cobertura y operar mediante el operador autorizado correspondiente. La cobertura elegida indica el alcance previsto y no reemplaza los trámites de esa rifa. No solicitamos ciudad ni GPS al comprador; el organizador debe mantener la oferta y las ventas dentro del alcance autorizado y consultar sus dudas con el operador o la autoridad competente.";

export const planLegalNotice = `${raffleTerritoryNotice} Los cupos anuales del plan respetan el límite legal de máximo 15 rifas al año por gestor regulado por Coljuegos y las entidades territoriales (Ley 643 de 2001). Los derechos de explotación son del 14% de los ingresos brutos destinados a la salud pública: se calculan al autorizarse sobre el valor total de las boletas emitidas y se ajustan después del sorteo a la boletería vendida. Son distintos del precio de la suscripción de software y de la comisión de plataforma (10%).`;

export type PlanId = keyof typeof plans;
export type PlanDefinition = (typeof plans)[PlanId];

const legacyPlanIds: Record<string, PlanId> = {
  inicio: "gratis",
  crecimiento: "basico",
  negocio: "pro",
  premium: "pro",
};

export function getPlan(value: string) {
  const planId = legacyPlanIds[value] ?? value;
  return plans[planId as PlanId] ?? plans.gratis;
}

export function getCurrentBogotaMonthStart(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? String(now.getUTCFullYear());
  const month = parts.find((part) => part.type === "month")?.value ?? String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01T05:00:00.000Z`;
}

export function getCurrentBogotaYearStart(now = new Date()) {
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric" })
    .formatToParts(now).find((part) => part.type === "year")?.value ?? String(now.getUTCFullYear());
  return `${year}-01-01T05:00:00.000Z`;
}

export function describeCartons(cartonSizes: readonly number[] | null, maxTicketsPerDraw: number) {
  if (!cartonSizes) return `Cartones de 100 a ${maxTicketsPerDraw.toLocaleString("es-CO")} números`;
  const counts = new Map<number, number>();
  cartonSizes.forEach((size) => counts.set(size, (counts.get(size) ?? 0) + 1));
  return [...counts.entries()].map(([size, quantity]) => `${quantity} de ${size} números`).join(" · ");
}

export function describeRaffleCapacity(plan: PlanDefinition) {
  if (plan.demoOnly) return "Prueba gratuita · no publica rifas reales";
  return `${plan.rafflesPerYear} rifas al año (Norma Coljuegos) · ${plan.maxSimultaneousRaffles} activa${plan.maxSimultaneousRaffles > 1 ? "s" : ""} a la vez`;
}

export function planCartonOptions(plan: PlanDefinition) {
  if (plan.cartonSizes) return [...new Set(plan.cartonSizes)];
  return Array.from({ length: Math.floor(plan.maxTicketsPerDraw / 100) }, (_, index) => (index + 1) * 100);
}

export function advancePlanExpiry(planId: string, currentExpiry: string | null | undefined, now = new Date()) {
  if (!Object.hasOwn(plans, planId)) return null;
  const plan = plans[planId as PlanId];
  if (plan.demoOnly) return null;
  const months = plan.subscriptionPeriod === "al mes" ? 1 : 12;
  if (!months) return null;

  const parsedExpiry = currentExpiry ? new Date(currentExpiry) : null;
  const base = parsedExpiry && Number.isFinite(parsedExpiry.getTime()) && parsedExpiry > now ? parsedExpiry : now;
  const day = base.getUTCDate();
  const next = new Date(base);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDayOfMonth = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDayOfMonth));
  return next.toISOString();
}
