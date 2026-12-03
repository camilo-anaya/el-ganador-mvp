# 🏆 EL GANADOR (SOLVIO) — Dossier para Socio Inversionista y Aliado Comercial

**Demo en vivo (funcional en celular y PC):** https://el-ganador-mvp.vercel.app  
**Organización:** SOLVIO  
**Estado actual:** Producto MVP Avanzado (~85%–90% construido) · Pasarela Wompi probada en vivo

---

## 1. La Oportunidad de Negocio
En Colombia se mueven cientos de millones de pesos diariamente en rifas y sorteos promocionales organizados por comercios e influenciadores de forma informal por WhatsApp y transferencias manuales, generando tres problemas críticos:
1. Desconfianza del comprador (dudas sobre transparencia del sorteo y manipulación).
2. Caos operativo para el comercio (control manual en Excel, comprobantes falsos, sin CRM de clientes).
3. Falta de trazabilidad y formalidad frente a medios de pago y requisitos regulatorios.

**EL GANADOR** resuelve los tres problemas en una sola plataforma móvil (Web + PWA + base Android/iOS): un **Marketplace + SaaS de sorteos digitales verificables** con pagos regulados por **Wompi (PSE, Nequi, Bancolombia, tarjetas)**, **Balotera 3D auditable con sello criptográfico SHA-256** y **Panel de Control de Operador**.

---

## 2. Activo Tecnológico Ya Construido
- **Plataforma completa (34+ pantallas y 40+ APIs)** en Next.js 16, TypeScript, Supabase PostgreSQL y Vercel.
- **Pagos reales con Wompi Colombia:** validado en vivo; incluye verificación criptográfica de webhooks, bloqueo de simulaciones en producción y **escudo antifraude** (cédula obligatoria, IP/dispositivo sellado con SHA-256 y bloqueo anti card-testing).
- **Motor de Sorteo Transparente:** Balotera 3D 60 FPS en móvil, CSPRNG en servidor, pre-compromiso SHA-256 y verificador público (`/verificar` y `/certificado-matematico`).
- **Portal de Comercios + Herramientas Virales:** creación de rifas, Historias 24h estilo Instagram, comprobantes automáticos a WhatsApp y correo (Resend), Google OAuth directo y chat persistente de entrega.
- **Panel de Operador SOLVIO (`/admin/operador`):** aprobación de rifas y comercios (KYB), cierre congelado de ventas y bitácora inmutable SHA-256.

---

## 3. Modelo de Ingresos (4 Motores Escalables)
1. **Suscripciones SaaS Mensuales (Comercios):** planes escalonados (Básico, Pro, Empresarial).
2. **Comisión / Fee de Gestión por Sorteo:** porcentaje por operación, recaudo y certificación tecnológica.
3. **Publicidad VIP en Vitrina:** banners patrocinados y espacios destacados.
4. **Licenciamiento Marca Blanca (White-Label):** alquiler de la tecnología a operadores autorizados o grandes marcas.

---

## 4. Propuesta para Socio Inversionista (Ronda Piloto: $60M – $120M COP)
- **35% Ingeniería Senior y Auditoría:** auditoría de seguridad/concurrencia, unificación del código, monitoreo 24/7 y soporte en vivo.
- **30% Marco Legal y Permisos:** asesoría jurídica especialista (Ley 643 / permiso municipal inicial y ruta Coljuegos) + registro de marca SIC.
- **25% Marketing y Lanzamiento Piloto:** pauta digital para vender el 100% de los primeros 3–5 sorteos con el Comercio Ancla.
- **10% Infraestructura y Reserva:** dominio oficial (`elganador.com.co`), Supabase Pro, Resend y reserva operativa.
- **Esquema de referencia:** valoración Pre-Money $180M – $350M COP · participación sugerida 15% – 25% por hitos.

---

## 5. Propuesta para Aliado Comercial Ancla
- **Perfil ideal:** concesionario de motos/vehículos, tienda de tecnología, joyería o comercio reconocido localmente.
- **Beneficios:** venta digital de inventario con cobro Wompi, 0 inversión tecnológica, exposición masiva en vitrina y base de datos CRM de todos los compradores.
- **Oferta de Lanzamiento:** Plan Empresarial + Banner VIP gratis 3 meses a cambio de 1 a 3 premios ancla y difusión en sus canales oficiales.

---

## 6. Guiones Listos para WhatsApp

### Para Socio Inversionista
> Hola [Nombre], ¿cómo estás? Te escribo porque llevo meses construyendo **El Ganador**, una plataforma digital en Colombia para formalizar sorteos y rifas de comercios con pagos reales por Wompi (PSE/Nequi), balotera 3D y verificación criptográfica SHA-256. La app ya está 85% construida y funcionando en vivo en celular (https://el-ganador-mvp.vercel.app). Hoy estoy buscando un socio estratégico para inyectar la última milla (auditoría con ingeniero senior, formalización legal del piloto y lanzamiento comercial). ¿Te gustaría que nos tomemos un café o una llamada de 15 minutos esta semana para mostrártela funcionando?

### Para Comercio Aliado Ancla
> Hola [Nombre], ¿cómo vas? Soy [Tu Nombre], creador de **El Ganador** (https://el-ganador-mvp.vercel.app), una plataforma digital de sorteos verificados con pagos por PSE/Nequi y auditoría transparente SHA-256. Estamos seleccionando un solo comercio aliado ancla en la ciudad para nuestro lanzamiento oficial: [Nombre del Comercio] saldría como patrocinador principal con espacio VIP gratis por 3 meses, vendería inventario 100% digital y se quedaría con la base de datos de clientes interesados. ¿Tienes 10 minutos esta semana para mostrarte la app en mi celular y evaluar la alianza?
