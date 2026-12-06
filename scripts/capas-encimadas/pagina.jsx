/* eslint-disable react-refresh/only-export-components -- página de prueba, no de la app */
/* La página de `scripts/prueba-capas-encimadas.mjs` (6 dic 2026, «Compartir no hace nada»). Monta las piezas REALES, sin datos: la página del entreno
   con su hoja de stickers abierta en el MISMO render (lo que hace `conStickers`), y lo que se abre de igual forma encima de otra ventana.
   `?caso=stickers | actividad | anidadas`. No es parte de la app: solo la sirve Vite mientras corre la prueba. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/index.css';
import PaginaDelEntreno from '@/features/libre/PaginaDelEntreno';
import HojaDeStickers from '@/features/stickers/HojaDeStickers';
import ElegirActividad from '@/features/libre/ElegirActividad';
import PantallaCompleta from '@/components/PantallaCompleta';

const caso = new URLSearchParams(window.location.search).get('caso') ?? 'stickers';
const sinDatos = async () => null;

function ConStickers() {
  // Como `ResumenDeSesion` / `ResumenLibre` con `conStickers`: la hoja abierta desde el primer render.
  const [ver, setVer] = useState(true);
  return (
    <PaginaDelEntreno nombre="Fuerza A" meta="Hoy" alCerrar={() => {}} alCompartir={() => setVer(true)}
      encima={ver && <HojaDeStickers cargar={sinDatos} titulo="Comparte tu entreno" nombre="Fuerza A" onCerrar={() => setVer(false)} />}
    >
      <p>Lo que hiciste</p>
    </PaginaDelEntreno>
  );
}

function ConActividad() {
  return (
    <PaginaDelEntreno nombre="Correr" meta="Hoy" alCerrar={() => {}} alCompartir={() => {}}
      encima={<ElegirActividad abierta filas={[]} propias={[]} alElegir={() => {}} alCrear={() => {}} alCerrar={() => {}} />}
    >
      <p>Lo que hiciste</p>
    </PaginaDelEntreno>
  );
}

function Anidadas() {
  // Tres ventanas una dentro de otra, cada una en su portal, todas en el mismo render.
  const [tocada, setTocada] = useState('');
  return (
    <PantallaCompleta capa="ventana" enPortal zonas="ninguna" style={{ background: '#eee' }}>
      <button type="button" onClick={() => setTocada('afuera')} style={{ width: '100%', height: 300 }}>Afuera</button>
      <PantallaCompleta capa="ventana" enPortal zonas="ninguna" style={{ top: 100, background: '#ccd' }}>
        <button type="button" onClick={() => setTocada('enmedio')} style={{ width: '100%', height: 200 }}>En medio</button>
        <PantallaCompleta capa="ventana" enPortal zonas="ninguna" style={{ top: 150, background: '#cdc' }}>
          <button type="button" data-tocada={tocada} onClick={() => setTocada('adentro')} style={{ width: '100%', height: 200 }}>Adentro</button>
        </PantallaCompleta>
      </PantallaCompleta>
    </PantallaCompleta>
  );
}

const Caso = { stickers: ConStickers, actividad: ConActividad, anidadas: Anidadas }[caso] ?? ConStickers;
createRoot(document.getElementById('root')).render(<Caso />);
