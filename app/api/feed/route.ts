// src/app/api/feed/route.ts
import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { isRaffleConcludedByDrawDay } from '@/lib/raffleLifecycle';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const now = new Date().toISOString();

  let supabaseRaffles: any[] = [];
  try {
    const { data, error } = await supabase
      .from('raffles')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      const expiredIds: string[] = [];
      const activeRows = data.filter((r: any) => {
        const concluded = isRaffleConcludedByDrawDay(r);
        if (concluded && r?.id && String(r.status || '').toLowerCase() !== 'concluded' && String(r.status || '').toLowerCase() !== 'deleted') {
          expiredIds.push(String(r.id));
        }
        return !concluded;
      });
      if (expiredIds.length > 0) {
        void supabase
          .from('raffles')
          .update({ status: 'concluded' })
          .in('id', expiredIds)
          .then(() => undefined, () => undefined);
      }
      supabaseRaffles = activeRows.map((r: any) => {
        const price = Number(r.ticket_price || 25000);
        const total = Number(r.total_tickets || 1000);
        let img = '/galeria-premios-el-ganador-realista.jpg';
        if (r.payment_receipt_url && (r.payment_receipt_url.includes('.jpg') || r.payment_receipt_url.includes('.jpeg') || r.payment_receipt_url.includes('.png') || r.payment_receipt_url.includes('storage'))) {
          img = r.payment_receipt_url;
        }
        let timeDisplay = '⏳ Próximamente';
        if (r.draw_date) {
          try {
            timeDisplay = `🗓️ ${new Date(r.draw_date).toLocaleDateString('es-CO')}`;
          } catch {}
        }
        return {
          id: r.id,
          title: r.title || 'Gran Sorteo Oficial',
          merchant: r.city ? `Comercio ${r.city}` : 'Comercio Oficial',
          city: r.city || 'Colombia',
          priceCop: `$ ${price.toLocaleString('es-CO')}`,
          ticket_price: price,
          total_tickets: total,
          soldPercent: 0,
          timeLabel: timeDisplay,
          category: 'vehiculos',
          image: img,
          stage: 'upcoming',
          description: r.description || 'Sorteo oficial respaldado por El Ganador.',
          ballotGrid: total,
          radicado_number: r.radicado_number,
          resolution_pdf_url: r.resolution_pdf_url,
          payment_receipt_url: r.payment_receipt_url,
          draw_date: r.draw_date || null,
          drawDate: r.draw_date || null,
          status: r.status,
          legalVerified: true,
        };
      });
    }
  } catch (err) {
    console.warn('Error fetching Supabase feed raffles:', err);
  }

  // Base de datos en vivo (conecta aquí tu consulta real a PostgreSQL / SQLite)
  const payload = {
    updatedAt: now,
    stories: [
      {
        id: 'story-motos',
        merchant: 'Motos Caribe Oficial',
        shortName: 'Motos Caribe',
        icon: '🏍️',
        avatar: '/galeria-premios-el-ganador-realista.jpg',
        storyImage: '/galeria-premios-el-ganador-realista.jpg',
        headline: '¡Llegó la Yamaha MT-09 0 km a vitrina!',
        caption: 'Ya estamos entregando boletas con matrícula incluida en Barranquilla y envíos a toda Colombia.',
        timeAgo: 'Hace 18 min',
        ctaText: 'Apartar boleta de esta moto →',
      },
      {
        id: 'story-joyas',
        merchant: 'Joyas & Diamantes ABC',
        shortName: 'Joyas ABC',
        icon: '💎',
        avatar: '/reloj-alta-gama.jpg',
        storyImage: '/reloj-alta-gama.jpg',
        headline: 'Certificado notarial listo para el sábado',
        caption: 'Cronógrafo suizo y cadena de oro 18K verificados. ¡Quedan pocos números disponibles!',
        timeAgo: 'Hace 1 h',
        ctaText: 'Ver números disponibles →',
      },
      {
        id: 'story-tech',
        merchant: 'TechStore Colombia',
        shortName: 'TechStore',
        icon: '⚡',
        avatar: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
        storyImage: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
        headline: '¡92% vendido! Hoy juega en Sala 3D',
        caption: 'No te quedes por fuera del combo Smartphone 5G Pro Max + Smartwatch Ultra.',
        timeAgo: 'Hace 2 h',
        ctaText: 'Últimas boletas aquí →',
      },
      {
        id: 'story-autos',
        merchant: 'AutoPremier Colombia 4x4',
        shortName: 'AutoPremier',
        icon: '🚙',
        avatar: '/galeria-premios-el-ganador-realista.jpg',
        storyImage: '/galeria-premios-el-ganador-realista.jpg',
        headline: 'Próximo gran lanzamiento 4x4 en Cali',
        caption: 'Prepárate para nuestro próximo sorteo certificado con transmisión en vivo.',
        timeAgo: 'Hace 3 h',
        ctaText: 'Explorar vitrina →',
      },
      {
        id: 'story-moda',
        merchant: 'Boutique & Calzado Elegance',
        shortName: 'Elegance',
        icon: '👠',
        avatar: '/zapatos-sandalias-dama.jpg',
        storyImage: '/zapatos-sandalias-dama.jpg',
        headline: 'Nueva colección VIP con envío nacional',
        caption: 'Participa por este bono exclusivo de diseñador desde $ 15.000 COP.',
        timeAgo: 'Hace 4 h',
        ctaText: 'Participar ahora →',
      },
      {
        id: 'story-optica',
        merchant: 'Óptica Visión VIP',
        shortName: 'Visión VIP',
        icon: '🕶️',
        avatar: '/gafas-dama-hombre.jpg',
        storyImage: '/gafas-dama-hombre.jpg',
        headline: 'Gafas polarizadas de alta gama',
        caption: 'Envíos asegurados a todo el país para nuestros ganadores.',
        timeAgo: 'Hace 5 h',
        ctaText: 'Ver sorteos activos →',
      },
    ],
    liveRooms: [
      {
        id: 'live-motos',
        title: 'Yamaha MT-09 0 km',
        merchant: 'Motos Caribe Oficial',
        viewers: '1.240 viendo',
        mode: 'Balotera 3D',
        image: '/galeria-premios-el-ganador-realista.jpg',
      },
      {
        id: 'live-joyas',
        title: 'Cronógrafo & Oro 18K',
        merchant: 'Joyas & Diamantes ABC',
        viewers: '890 viendo',
        mode: 'Ruleta 50',
        image: '/reloj-alta-gama.jpg',
      },
      {
        id: 'live-tech',
        title: 'Combo Smartphone 5G',
        merchant: 'TechStore Colombia',
        viewers: '645 viendo',
        mode: 'Balotera 3D',
        image: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
      },
      {
        id: 'live-hilux',
        title: 'Toyota Hilux 4x4 Diésel',
        merchant: 'AutoPremier Colombia 4x4',
        viewers: '2.180 viendo',
        mode: 'Balotera 3D',
        image: '/galeria-premios-el-ganador-realista.jpg',
      },
    ],
    raffles: [
      ...supabaseRaffles,
      {
        id: 'combo-flagship-5g',
        title: 'Smartphone 5G Pro Max + Smartwatch',
        merchant: 'TechStore Colombia',
        city: 'Bogotá',
        priceCop: '$ 25.000',
        soldPercent: 92,
        timeLabel: '⏳ En 2h 15m',
        category: 'tech',
        image: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
        stage: 'closing_soon',
      },
      {
        id: 'yamaha-mt09-caribe',
        title: 'Yamaha MT-09 0 km + Matrícula',
        merchant: 'Motos Caribe Oficial',
        city: 'Barranquilla',
        priceCop: '$ 35.000',
        soldPercent: 88,
        timeLabel: '⏳ En 4h 40m',
        category: 'motos',
        image: '/galeria-premios-el-ganador-realista.jpg',
        stage: 'closing_soon',
      },
      {
        id: 'rolex-oro-18k',
        title: 'Cronógrafo & Cadena Oro 18K',
        merchant: 'Joyas & Diamantes ABC',
        city: 'Cartagena',
        priceCop: '$ 50.000',
        soldPercent: 64,
        timeLabel: '🗓️ Sáb 9:00 PM',
        category: 'joyas',
        image: '/reloj-alta-gama.jpg',
        stage: 'upcoming',
      },
      {
        id: 'bono-vip-moda',
        title: 'Calzado Diseñador + Gafas VIP',
        merchant: 'Boutique Elegance & Óptica VIP',
        city: 'Medellín',
        priceCop: '$ 15.000',
        soldPercent: 52,
        timeLabel: '🗓️ Dom 7:00 PM',
        category: 'moda',
        image: '/zapatos-sandalias-dama.jpg',
        stage: 'upcoming',
      },
  {
    id: 'toyota-hilux-caribe',
    title: 'Toyota Hilux 4x4 Diésel 2026',
    merchant: 'AutoPremier Colombia 4x4',
    city: 'Cali',
    priceCop: '$ 50.000',
    soldPercent: 78,
    timeLabel: '⏳ En 6h 30m',
    category: 'vehiculos',
    image: '/galeria-premios-el-ganador-realista.jpg',
    stage: 'closing_soon',
  },
  {
    id: 'ps5-pro-bundle',
    title: 'PlayStation 5 Pro + 2 Mandos DualSense',
    merchant: 'TechStore Colombia',
    city: 'Bogotá',
    priceCop: '$ 20.000',
    soldPercent: 86,
    timeLabel: '⏳ En 3h 15m',
    category: 'gaming',
    image: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
    stage: 'closing_soon',
  },
  {
    id: 'viaje-cancun-vip',
    title: 'Viaje a Cancún All-Inclusive (2 Personas)',
    merchant: 'Viajes & Sueños VIP',
    city: 'Medellín',
    priceCop: '$ 25.000',
    soldPercent: 58,
    timeLabel: '🗓️ Sáb 8:00 PM',
    category: 'viajes',
    image: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
    stage: 'upcoming',
  },
  {
    id: 'combo-smart-hogar',
    title: 'Smart TV 65" 4K + Barra de Sonido',
    merchant: 'Hogar & Confort VIP',
    city: 'Barranquilla',
    priceCop: '$ 18.000',
    soldPercent: 62,
    timeLabel: '🗓️ Dom 6:00 PM',
    category: 'hogar',
    image: '/galeria-premios-hogar-moda-viajes-portrait.jpg',
    stage: 'upcoming',
  },
  {
    id: 'gafas-polarizadas-vip',
    title: 'Gafas de Sol Polarizadas + Montura VIP',
    merchant: 'Óptica Visión VIP',
    city: 'Bucaramanga',
    priceCop: '$ 12.000',
    soldPercent: 44,
    timeLabel: '🗓️ Lun 7:00 PM',
    category: 'optica',
    image: '/gafas-dama-hombre.jpg',
    stage: 'upcoming',
  },
    ],
  };

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
}
