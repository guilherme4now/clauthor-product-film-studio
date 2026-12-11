import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const steps = [
  { selector: '.seas-album-bar [role="tab"]', title: 'Escolha o álbum', text: 'Selecione o álbum de homem, mulher, casal, produto ou pet que combina com sua foto.' },
  { selector: '.seas-showcase-photo', title: 'Escolha as cenas', text: 'Marque até 15 cenas. As fotos aqui são referências de cenário, não o seu resultado.' },
  { selector: '[data-album-tour="photo"]', title: 'Envie sua foto', text: 'Use uma foto nítida, sem filtro, com o rosto visível. Confira a categoria e troque a foto se necessário.' },
  { selector: '[data-album-tour="continue"]', title: 'Prévia e pagamento', text: 'A primeira prévia é grátis. Confira a semelhança antes de pagar. Para liberar o álbum, toque em “Liberar álbum”. Só um pagamento confirmado libera as fotos.' },
];

export function PanelAlbumTour({ active, onClose }: { active: boolean; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [bounds, setBounds] = useState<DOMRect | null>(null);
  const step = steps[index];
  useEffect(() => {
    if (!active || !step) return;
    const target = document.querySelector(step.selector);
    target?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    const measure = () => setBounds(target?.getBoundingClientRect() ?? null);
    measure();
    const timer = window.setInterval(measure, 150);
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', escape);
    return () => { window.clearInterval(timer); window.removeEventListener('keydown', escape); };
  }, [active, step, onClose]);
  useEffect(() => { if (!active) setIndex(0); }, [active]);
  if (!active || !step) return null;
  const top = bounds ? Math.max(120, bounds.top) : 0;
  const bottom = bounds ? Math.min(window.innerHeight - 290, bounds.bottom) : 0;
  return createPortal(
    <div className="seas-panel-tour" role="dialog" aria-modal="false" aria-label="Tour do álbum no painel">
      {bounds && bottom > top && <div className="seas-panel-tour-focus" style={{ left: Math.max(8, bounds.left - 4), top, width: Math.min(bounds.width + 8, window.innerWidth - 16), height: bottom - top }} />}
      <section className="seas-panel-tour-card">
        <header><span>Passo {index + 1} de {steps.length}</span><Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar tour do álbum"><X /></Button></header>
        <h3><ArrowDown size={18} /> {step.title}</h3>
        <p>{step.text}</p>
        <footer>
          <Button variant="ghost" size="sm" onClick={onClose}>Pular</Button>
          <div>{index > 0 && <Button variant="outline" size="sm" onClick={() => setIndex(index - 1)}>Voltar</Button>}<Button size="sm" onClick={() => index === steps.length - 1 ? onClose() : setIndex(index + 1)}>{index === steps.length - 1 ? 'Entendi' : 'Próximo'}<ArrowRight /></Button></div>
        </footer>
      </section>
    </div>, document.body,
  );
}