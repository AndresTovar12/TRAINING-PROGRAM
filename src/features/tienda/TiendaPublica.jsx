import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { KP } from '@/lib/theme';
import { guardaPlanPorEmpezar, leePlanPublico, olvidaPlanPorEmpezar, rutaDeTienda, tocoEmpezar } from '@/lib/tiendaApi';
import { Aviso, Marco } from './PiezasDeTienda';
import CompraLista from './CompraLista';
import EmpezarGratis from './EmpezarGratis';
import PaginaDelCoach from './PaginaDelCoach';
import PaginaDelPlan from './PaginaDelPlan';
import Pago from './Pago';

/* LA TIENDA EN LA WEB (`/@usuario`, `/@usuario/plan`, `/compra/lista`). Reescrita para «Compra y dinero» (26 nov 2026): la página del coach, la del plan, el pago dentro de la
   página y «Compra confirmada». En el pago solo se paga: la cuenta, «¿Cuándo empiezas?» y la app van después (`CompraLista`).
   Un plan gratis no pasa por el pago (21 dic 2026): tocar «Empezar gratis» abre `EmpezarGratis` en `?empezar=1`. Abrir esa liga sin haberlo tocado enseña la página del plan
   (22 dic 2026, `tocoEmpezar`).
   Dentro de la app del iPhone esta tienda NO se usa: las páginas del coach y del plan se abren desde Explorar, sin pagar fuera (regla de Apple). Las ligas `/@…` y `/compra…`
   abren en Safari aunque la app esté instalada (`public/.well-known/apple-app-site-association`). */

/** `pagina`: la del plan, para una liga de pago de un plan que ahora es gratis: se empieza desde ahí. */
function PagoDelPlan({ usuario, slug, alVolver, pagina }) {
  const [plan, setPlan] = useState(undefined);
  useEffect(() => {
    let vivo = true;
    leePlanPublico(usuario, slug).then((p) => { if (vivo) setPlan(p); }).catch(() => { if (vivo) setPlan(null); });
    return () => { vivo = false; };
  }, [usuario, slug]);
  if (plan === undefined) return <Marco><div role="status" style={{ display: 'flex', justifyContent: 'center', padding: 48, color: KP.ink2 }}><Loader2 size={22} className="spin" /></div></Marco>;
  // Sin precio a la vista (todo gratis, o ya no está) aquí no hay nada que pagar.
  if (plan === null || plan.con_precio) return <Aviso titulo="Este plan ya no está disponible" texto="Puede que su coach lo haya quitado." boton="Ir a Training Lab" alTocar={() => window.location.assign('/')} />;
  if (plan.gratis) return pagina;
  return <Pago plan={plan} usuario={usuario} slug={slug} alVolver={alVolver} />;
}

/** `ruta`: lo que devuelve `rutaDeTienda`. */
export default function TiendaPublica({ ruta }) {
  const leeLugar = () => {
    const r = rutaDeTienda(window.location.pathname);
    const q = new URLSearchParams(window.location.search);
    const slug = r?.tipo === 'plan' ? r.slug : null;
    const empieza = slug && q.get('empezar') === '1' && tocoEmpezar(r.usuario, slug);
    return { slug, paso: empieza ? 'empezar' : q.get('pagar') === '1' ? 'pagar' : null };
  };
  const [lugar, setLugar] = useState(() => ({ slug: ruta.slug, paso: leeLugar().paso }));
  // Llegó con `?empezar=1` sin haberlo tocado: ve la página del plan y la dirección queda como la de esa página.
  const sobraElPaso = !!lugar.slug && !lugar.paso && window.location.search.includes('empezar=1');
  useEffect(() => { if (sobraElPaso) window.history.replaceState({}, '', window.location.pathname); }, [sobraElPaso]);
  const ve = (slug, paso = null) => {
    window.history.pushState({}, '', slug ? `/@${ruta.usuario}/${slug}${paso ? `?${paso}=1` : ''}` : `/@${ruta.usuario}`);
    setLugar({ slug, paso });
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const alRetroceder = () => {
      if (!window.location.search.includes('empezar=1')) olvidaPlanPorEmpezar(); // la flecha del navegador también es «Volver»
      setLugar(leeLugar());
    };
    window.addEventListener('popstate', alRetroceder);
    return () => window.removeEventListener('popstate', alRetroceder);
  }, []);

  if (ruta.tipo === 'invalida') return <Aviso titulo="No encontramos esa liga" texto="Parece que le falta o le sobra algo. Pídele a quien te la mandó que te la comparta otra vez." boton="Ir a Training Lab" alTocar={() => window.location.assign('/')} />;
  if (ruta.tipo === 'lista') return <CompraLista />;
  // `/compra/cancelada`: ligas viejas de la página de Stripe.
  if (ruta.tipo === 'cancelada') return <Aviso titulo="No se hizo ningún cobro" texto="Cuando quieras, vuelve a intentarlo desde la página del plan." boton="Ir a Training Lab" alTocar={() => window.location.assign('/')} />;
  const empieza = (slug) => { guardaPlanPorEmpezar(ruta.usuario, slug); ve(slug, 'empezar'); };
  if (lugar.slug && lugar.paso === 'empezar') return <EmpezarGratis usuario={ruta.usuario} slug={lugar.slug} alVolver={() => { olvidaPlanPorEmpezar(); ve(lugar.slug); }} />;
  if (lugar.slug) {
    const pagina = <PaginaDelPlan usuario={ruta.usuario} slug={lugar.slug} alEmpezar={() => empieza(lugar.slug)} alComprar={() => ve(lugar.slug, 'pagar')} alVerCoach={() => ve(null)} alVolver={() => ve(null)} />;
    return lugar.paso === 'pagar' ? <PagoDelPlan usuario={ruta.usuario} slug={lugar.slug} pagina={pagina} alVolver={() => ve(lugar.slug)} /> : pagina;
  }
  return <PaginaDelCoach usuario={ruta.usuario} alAbrirPlan={(s) => ve(s)} alEmpezar={empieza} alComprar={(s) => ve(s, 'pagar')} />;
}
