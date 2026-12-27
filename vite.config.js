import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { readFileSync, writeFileSync } from 'node:fs'
import { DOCUMENTOS, textoParaLasApps } from './src/lib/documentosLegales.js'

/* LAS DOS APPS SE ARMAN SIN COBROS (versión 1, 21 dic 2026; ver `docs/version-1-todo-gratis.md`). Con `VITE_SIN_COBROS=1` —lo ponen los dos workflows de iOS— estos
   archivos no entran: en su lugar queda uno vacío. En la web (sin la variable) entran todos, como siempre. `scripts/revisa-sin-cobros.mjs` comprueba lo armado.
   Al agregar una pantalla de cobro, agrégala aquí. */
const SIN_COBROS = process.env.VITE_SIN_COBROS === '1'
const NADA = 'export default function Nada() { return null }\n'
const FUERA_DE_LAS_APPS = {
  // La tienda de la web entera (el pago con Stripe, «Compra confirmada»): las ligas `/@…` abren en el navegador, nunca en la app.
  'src/features/tienda/TiendaPublica.jsx': NADA,
  'src/features/tienda/Pago.jsx': NADA,
  'src/features/tienda/CompraLista.jsx': NADA,
  'src/features/tienda/PrecioYCompra.jsx': `${NADA}export const PrecioEnLinea = Nada, PrecioGrande = Nada, BotonDeCompra = Nada, LoQueTeLlevas = Nada, TuFechaDespues = Nada\n`,
  'src/features/tienda/CompraConApple.jsx': `${NADA}export const CabezaDeCompra = Nada\n`,
  'src/lib/compraConApple.js': 'export const compraConApple = null, restauraComprasDeApple = null\n',
  'src/features/profile/MisCobros.jsx': NADA,
  'src/features/admin/Monetizacion.jsx': NADA,
  'src/features/admin/SinLugares.jsx': NADA,
  'src/features/vitrina/CuantoCuesta.jsx': NADA,
  'src/features/vitrina/AvisosDeCobro.jsx': NADA,
  'src/features/profile/PagosDelAtleta.jsx': `${NADA}export const HojaDeMembresia = Nada\n`,
  'src/features/training/PlanesPorRenovar.jsx': NADA,
  // El catálogo interno de piezas (una página de trabajo, con ejemplos de cobro).
  'src/features/catalogo/Catalogo.jsx': NADA,
  'src/lib/compraAppleNativa.js': 'export const CompraApple = null\n',
}
let salida = null
const sinCobros = () => ({
  name: 'sin-cobros',
  enforce: 'pre',
  load(id) {
    const archivo = path.relative(__dirname, id.split('?')[0]).split(path.sep).join('/')
    return Object.hasOwn(FUERA_DE_LAS_APPS, archivo) ? { code: FUERA_DE_LAS_APPS[archivo], moduleType: 'js' } : null
  },
  // Los textos legales, sin lo que solo es de la web (los pagos).
  configResolved(c) { salida = path.resolve(c.root, c.build.outDir) },
  closeBundle() {
    for (const { archivo } of Object.values(DOCUMENTOS)) {
      const f = path.join(salida, archivo)
      writeFileSync(f, textoParaLasApps(readFileSync(f, 'utf8')))
    }
  },
})

// https://vite.dev/config/
export default defineConfig({
  define: { __SIN_COBROS__: JSON.stringify(SIN_COBROS) },
  plugins: [...(SIN_COBROS ? [sinCobros()] : []), react(), tailwindcss()],
  // Los Workers (la lectura de archivos de entrenos) se arman como módulos: así pueden cargar por partes el lector de FIT.
  worker: { format: 'es' },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
