/* QUÉ APP ES ESTA (17 dic 2026). El mismo código sale como dos apps de iPhone:
     · «Training Lab» (`com.traininglabapp.app`): la pública. Es la de siempre y la de la web.
     · «TL Completa» (`com.traininglabapp.pruebas`): la de Andrés para probar lo de cada día. Solo por TestFlight, nunca a la App Store.
   La de pruebas se arma con `VITE_APP_ID=com.traininglabapp.pruebas` (lo pone `.github/workflows/ios-tl-pruebas.yml`). Sin esa variable es Training Lab.
   Ver `CLAUDE.md` (raíz del repositorio). */

export const ID_TRAINING_LAB = 'com.traininglabapp.app';
export const ID_TL_PRUEBAS = 'com.traininglabapp.pruebas';

export const APP_ID = import.meta.env?.VITE_APP_ID === ID_TL_PRUEBAS ? ID_TL_PRUEBAS : ID_TRAINING_LAB;

/** 17 dic 2026 (Andrés: «necesito que las dos apps sean réplicas idénticas»): por dentro son la misma app, con Apple y Google incluidos.
    Solo cambian el nombre, el ícono, adónde llegan los avisos y que los links de app.traininglabapp.com abren Training Lab. */
export const ES_TL_PRUEBAS = APP_ID === ID_TL_PRUEBAS;
