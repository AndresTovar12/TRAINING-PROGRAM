/* El link de la app en el App Store y el botón oficial de Apple, en un solo lugar (7 dic 2026): los usan la presentación (botón y QR), la tarjeta
   «Lleva la app en tu iPhone» del coach y «Descarga la app» después de comprar un plan. El link sale de `VITE_APP_STORE_URL`; sin ella, la búsqueda. */
export const URL_APP_STORE = import.meta.env.VITE_APP_STORE_URL || 'https://apps.apple.com/mx/search?term=Training%20Lab';

/** La imagen oficial «Descárgalo en el App Store» de Apple (negra, es-mx). Va tal cual: Apple no deja cambiarle nada. */
export const INSIGNIA_APP_STORE = 'https://tools.applemarketingtools.com/api/badges/download-on-the-app-store/black/es-mx';
