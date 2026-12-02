// Carga bajo demanda del widget oficial de Wompi (evita frenar el arranque en Android)

let wompiLoadPromise: Promise<boolean> | null = null;

export function loadWompiWidgetScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as unknown as { WidgetCheckout?: unknown }).WidgetCheckout) {
    return Promise.resolve(true);
  }
  if (wompiLoadPromise) return wompiLoadPromise;

  wompiLoadPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.wompi.co/widget.js"]'
    );
    if (existing) {
      if ((window as unknown as { WidgetCheckout?: unknown }).WidgetCheckout) {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(Boolean((window as unknown as { WidgetCheckout?: unknown }).WidgetCheckout)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      setTimeout(() => resolve(Boolean((window as unknown as { WidgetCheckout?: unknown }).WidgetCheckout)), 4000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.wompi.co/widget.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as unknown as { WidgetCheckout?: unknown }).WidgetCheckout));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return wompiLoadPromise;
}
