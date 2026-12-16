import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const steps = [
  {
    selector: '.seas-album-bar [role="tab"]',
    title: 'Escolha o álbum',
    text: 'Selecione o álbum de homem, mulher, casal, produto ou pet que combina com sua foto.',
    missing: 'A barra de álbuns aparece no topo do Estúdio assim que você volta para a galeria.',
  },
  {
    selector: '.seas-showcase-card',
    title: 'Escolha as cenas',
    text: 'Marque até 15 cenas. As fotos aqui são referências de cenário, não o seu resultado.',
    missing: 'As cenas de referência aparecem logo abaixo da seleção de álbum.',
  },
  {
    selector: '[data-album-tour="photo"]',
    title: 'Envie sua foto',
    text: 'Use uma foto nítida, sem filtro, com o rosto visível. Confira a categoria e troque a foto se necessário.',
    missing: 'Depois de selecionar as cenas, avance para a etapa de envio de foto para ver esta área.',
  },
  {
    selector: '[data-album-tour="continue"]',
    title: 'Prévia e pagamento',
    text: 'A primeira prévia é grátis. Confira a semelhança antes de pagar. Para liberar o álbum, toque em “Liberar álbum”. Só um pagamento confirmado libera as fotos.',
    missing: 'Os botões de prévia e liberação do álbum ficam fixos na barra superior do Estúdio.',
  },
];

export function PanelAlbumTour({ active, onClose }: { active: boolean; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [bounds, setBounds] = useState<DOMRect | null>(null);
  const step = steps[index];

  useEffect(() => {
    if (!active || !step) return;

    const queryVisibleTarget = () => {
      const el = document.querySelector(step.selector);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 ? el : null;
    };

    const initial = queryVisibleTarget();
    initial?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });

    const measure = () => {
      const liveEl = queryVisibleTarget();
      setBounds(liveEl ? liveEl.getBoundingClientRect() : null);
    };

    measure();
    const timer = window.setInterval(measure, 180);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    window.addEventListener('resize', measure);
    window.addEventListener('keydown', escape);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('resize', measure);
      window.removeEventListener('keydown', escape);
    };
  }, [active, step, onClose]);

  useEffect(() => {
    if (!active) setIndex(0);
  }, [active]);

  if (!active || !step || typeof document === 'undefined') return null;

  const vh = window.innerHeight || 800;
  const vw = window.innerWidth || 1280;
  const top = bounds ? Math.max(8, bounds.top - 4) : 0;
  const bottom = bounds ? Math.min(vh - 200, bounds.bottom + 4) : 0;
  const left = bounds ? Math.max(8, bounds.left - 4) : 0;
  const right = bounds ? Math.min(vw - 8, bounds.right + 4) : 0;
  const hasVisibleFocus = Boolean(bounds && bounds.bottom > 0 && bounds.top < vh && bottom > top && right > left);

  return createPortal(
    <div className="seas-panel-tour" role="dialog" aria-modal="false" aria-label="Tour do álbum no painel">
      {hasVisibleFocus && (
        <div
          className="seas-panel-tour-focus"
          style={{
            left,
            top,
            width: right - left,
            height: bottom - top,
          }}
        />
      )}
      <section className="seas-panel-tour-card">
        <header>
          <span>
            Passo {index + 1} de {steps.length}
          </span>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar tour do álbum">
            <X />
          </Button>
        </header>
        <h3>
          <ArrowDown size={18} /> {step.title}
        </h3>
        <p>{bounds ? step.text : step.missing}</p>
        <footer>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Pular
          </Button>
          <div>
            {index > 0 && (
              <Button variant="outline" size="sm" onClick={() => setIndex(index - 1)}>
                Voltar
              </Button>
            )}
            <Button size="sm" onClick={() => (index === steps.length - 1 ? onClose() : setIndex(index + 1))}>
              {index === steps.length - 1 ? 'Entendi' : 'Próximo'}
              <ArrowRight />
            </Button>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}