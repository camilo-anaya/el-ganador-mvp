# 📘 Documento Técnico de Entrega y Auditoría — EL GANADOR (SOLVIO)

**Última actualización:** 2 de Diciembre, 2026  
**Propósito:** Guía técnica oficial para el ingeniero Full-Stack / auditor de seguridad que revise, certifique y supervise el paso de **El Ganador** desde base funcional / MVP hacia operación regulada en Colombia (Coljuegos / Ley 643 de 2001).

---

## 1. Arquitectura y Stack Tecnológico

| Capa | Tecnología | Notas |
|---|---|---|
| **Framework Web** | Next.js 16.4 (App Router + Turbopack), React 18, TypeScript 5.7 | Desplegado en **Vercel** (`main` → Producción automática) |
| **Base de Datos** | PostgreSQL en **Supabase** (`pg` Pool con SSL automático) | Fallback SQLite (`node:sqlite`) solo para desarrollo local sin `DATABASE_URL` |
| **Almacenamiento** | Supabase Storage (`elganador-storage`, `product-images`, `stories`) | Gestión server-side en `lib/storage.ts` |
| **Pagos** | **Wompi Colombia** (Web Checkout + Webhook `transaction.updated`) | Validación de firma SHA-256 de integridad, checksum de eventos e idempotencia |
| **Autenticación** | Cookies `HttpOnly` (`el_ganador_session` / `el_ganador_admin_session`), `scrypt` + **Google OAuth 2.0 directo** | Sin intermediario `supabase.co`; respaldo automático mientras se migra dominio |
| **Correos** | **Resend** REST API (`lib/email.ts`) | Comprobantes de compra Wompi + recuperación de contraseña con código de 6 dígitos |
| **Móvil Nativo / PWA** | PWA (`manifest.webmanifest`) + **Capacitor 8** (`android/`, `ios/`) | `StatusBar.overlaysWebView: false`, haptics y recordatorios nativos |
| **Motor de Sorteos** | CSPRNG servidor (`crypto.randomBytes` + `crypto.randomInt`) + Balotera 3D Canvas 60fps | Pre-compromiso criptográfico (`/api/draws/commit`) y actas SHA-256 |

---

## 2. Mapa de Rutas Principales

### Frontend (`app/`)
- `/` — Vitrina principal, carrusel de historias 24h con editor estilo Instagram (`StoryCreatorModal.tsx`), patrocinadores y rifas.
- `/ingreso` y `/recuperar-clave` — Acceso con correo/contraseña, Google OAuth directo y recuperación por código de 6 dígitos.
- `/comprar` y `/pago/confirmacion` — Selección de balotas, reserva atómica, checkout Wompi y verificación server-side.
- `/mis-boletas` y `/verificar` — Bóveda de tiquetes, comprobantes WhatsApp y verificador notarial SHA-256.
- `/sorteo-en-vivo` y `/certificado-matematico` — Sala de balotera 3D / ruleta y auditoría matemática/criptográfica.
- `/chat-premio` — Canal persistente de coordinación de entrega de premio + WhatsApp directo.
- `/empresario` y `/admin` — Portal comercial (creación de rifas, KYB, CRM, historias, publicidad).
- `/admin/operador` — Consola de Operador SOLVIO: aprobación/pausa de rifas, verificación KYB, cierre oficial de ventas con padrón congelado SHA-256, sorteo oficial inmutable y bitácora *append-only*.

### APIs Críticas (`app/api/`)
- **Auth:** `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/google/start`, `/api/auth/google/callback`, `/api/auth/forgot-password`, `/api/auth/reset-password`.
- **Pagos Wompi:** `/api/payments/tickets`, `/api/payments/wompi-signature`, `/api/payments/wompi/events`, `/api/payments/status`.
- **Operación y Sorteos:** `/api/admin/operator`, `/api/admin/draws`, `/api/draws`, `/api/draws/[drawId]/tickets`, `/api/draws/commit`, `/api/live-draw`.
- **Comunidad:** `/api/stories`, `/api/chat-premio`, `/api/news`, `/api/certificates`.

---

## 3. Esquema de Base de Datos y Seguridad RLS

El esquema consolidado e idempotente vive en:
- `supabase/complete_setup.sql`

Incluye **17 tablas** con **Row Level Security (RLS) activado** y permisos `REVOKE ALL` para `anon` y `authenticated` sobre tablas sensibles (`business_accounts`, `business_sessions`, `participations`, `tickets`, `plan_payments`, `payment_events`, `prize_chat_messages`, `operator_draw_reviews`, `operator_merchant_reviews`, `operator_audit_log`, `email_logs`, `password_reset_tokens`), dejando únicamente `SELECT` público controlado en catálogos (`draws` publicados, `public_certificates`, `public_stories`).

---

## 4. Variables de Entorno Requeridas en Vercel

| Variable | Tipo | Uso |
|---|---|---|
| `DATABASE_URL` | Secret | Cadena Postgres Transaction Pooler de Supabase (`pooler.supabase.com:6543`) |
| `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` | Config | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Config | Llave pública anon de Supabase |
| `SUPABASE_SECRET_KEY` | Secret | Llave secreta/service_role para Supabase Storage server-side |
| `NEXT_PUBLIC_WOMPI_PUBLIC_KEY` / `WOMPI_PUBLIC_KEY` | Config | Llave pública de Wompi (`pub_prod_...`) |
| `WOMPI_INTEGRITY_SECRET` | Secret | Secreto de integridad SHA-256 de Wompi (`prod_integrity_...`) |
| `WOMPI_EVENTS_SECRET` | Secret | Secreto de verificación de webhooks Wompi (`prod_events_...`) |
| `GOOGLE_CLIENT_ID` | Config | OAuth 2.0 Client ID (Google Cloud Console) |
| `GOOGLE_CLIENT_SECRET` | Secret | OAuth 2.0 Client Secret (`GOCSPX-...`) |
| `RESEND_API_KEY` | Secret | Llave de envío transaccional de Resend (`re_...`) |
| `EMAIL_FROM` | Config | Remitente verificado (ej. `El Ganador <notificaciones@elganador.com.co>`) |
| `APP_URL` / `NEXT_PUBLIC_APP_URL` | Config | Dominio HTTPS oficial (ej. `https://elganador.com.co`) |
| `OPERATOR_ADMIN_EMAILS` | Config | Lista separada por comas de correos autorizados como Operador SOLVIO en `/admin/operador` |

---

## 5. Controles de Seguridad YA Implementados

- ✅ **Auditoría automatizada:** ejecutar `npm run security:check` (`scripts/security-preflight.mjs`) antes de cada despliegue.
- ✅ **Cero secretos privados en el código fuente** (validado automáticamente en 319 archivos).
- ✅ **Sin auto-login administrativo:** `lib/auth.ts` exige cookie de sesión válida verificada contra `business_sessions`.
- ✅ **Allowlist de Operador SOLVIO:** `/api/admin/operator` soporta restricción estricta por `OPERATOR_ADMIN_EMAILS`.
- ✅ **Integridad de Pagos Wompi:** bloqueo de modo `simulate` en producción, validación exacta de monto/moneda/checksum, hash SHA-256 canónico e idempotencia en webhooks.
- ✅ **Bloqueo de ventas post-cierre:** `/api/payments/tickets` rechaza compras (`409 Conflict`) si el operador cerró ventas o ya ejecutó el sorteo.
- ✅ **RLS total** definido en `supabase/complete_setup.sql`.

---

## 6. Checklist Técnico para el Ingeniero Contratado (Paso a Nivel Coljuegos)

Estas son las tareas prioritarias que el ingeniero humano debe auditar, completar y certificar antes de operar ventas masivas:

1. **Unificación de directorios (`app/` vs `src/app/`):**
   - Actualmente el proyecto mantiene espejos entre raíz (`app/`, `lib/`, `components/`) y `src/` por compatibilidad histórica. Conviene consolidar en una sola fuente de verdad (preferiblemente `app/` en raíz) y eliminar la duplicación para reducir errores de mantenimiento.
2. **Eliminación de datos demo y sincronización 100% DB:**
   - Retirar rifas/comercios de demostración hardcodeados en `app/page.tsx` y garantizar que toda lectura/escritura (rifas, favoritos, perfiles) provenga exclusivamente de PostgreSQL.
3. **Pruebas de concurrencia y carga en compra de boletas:**
   - Ejecutar pruebas de estrés simulando compras simultáneas sobre la misma boleta (`tickets` con `SELECT ... FOR UPDATE` / índices únicos) para certificar **cero doble venta**.
4. **Observabilidad, Monitoreo y Alertas 24/7:**
   - Integrar **Sentry** (errores frontend/backend), alertas de fallos de webhook Wompi y respaldos automáticos diarios (PITR) en Supabase Pro.
5. **Rotación de credenciales históricas:**
   - Rotar `WOMPI_INTEGRITY_SECRET`, `WOMPI_EVENTS_SECRET` y `GOOGLE_CLIENT_SECRET` antes del lanzamiento masivo (ya que existieron en commits históricos previos del MVP).
6. **Cumplimiento regulatorio y certificación Coljuegos:**
   - Coordinar con asesoría jurídica colombiana (ver `docs/plan-preparacion-regulatoria.md`) para validar modalidad de autorización, si el mecanismo de sorteo usa lotería oficial o GNA certificado ante laboratorio acreditado (ej. ISO/IEC 17025 / GLI / BMM), y retención legal de actas inmutables.
7. **Compilación y publicación en tiendas (si aplica):**
   - Actualizar `capacitor.config.ts` al dominio definitivo (`elganador.com.co`), firmar `.aab` (Google Play) y proyecto Xcode (App Store).

---

## 7. Guía Rápida para Contratar al Ingeniero (Para SOLVIO)

- **Perfil recomendado:** Ingeniero Full-Stack Senior en **TypeScript + Next.js (App Router) + PostgreSQL/Supabase + Pasarelas de pago (Wompi/Stripe)** con experiencia en seguridad web.
- **Cómo cotizar sin sobrecostos:** Entregarle acceso de solo lectura inicial a este repositorio junto con este documento (`docs/ENTREGA_INGENIERO.md`) y pedir cotización cerrada por los 6 puntos de la Sección 6 (estimado típico de auditoría y endurecimiento sobre una base ya construida: **2 a 4 semanas**, no meses desde cero).
- **Preguntas clave en entrevista:**
  1. ¿Cómo evitarías la doble venta de una boleta si dos usuarios pagan el mismo número en el mismo milisegundo? *(Debe hablar de transacciones ACID, `SELECT FOR UPDATE` / locks optimistas o restricción `UNIQUE` en Postgres).*
  2. ¿Cómo validarías que un webhook de Wompi no sea falsificado ni procesado dos veces? *(Checksum SHA-256 + idempotencia por `transaction_id` + validación de monto/moneda).*
  3. ¿Qué riesgos ves en tener `app/` y `src/app/` duplicados y cómo los consolidarías sin romper rutas?
