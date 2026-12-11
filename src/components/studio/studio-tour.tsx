import { useCallback, useEffect, useState } from 'react';

type TourStep = { selector: string; title: string; text: string; missing: string };

const STEPS: TourStep[] = [
  { selector: '[data-tour="album-options"]', title: 'Escolha o seu álbum', text: 'Comece aqui: toque no tipo de álbum que você quer criar (Mulher, Homem, Família, Pets…).', missing: '' },
  { selector: '#galeria', title: 'Escolha as imagens', text: 'Agora escolha as cenas que vão entrar no seu álbum. Toque nas fotos que você gostou.', missing: 'Primeiro escolha o tipo de álbum no passo 1 — as imagens aparecem logo depois.' },
  { selector: '#etapa-sua-foto', title: 'Envie a sua foto', text: 'Aqui você envia a sua foto (ou do seu produto). Ela fica salva, não precisa enviar de novo.', missing: 'Esta área aparece depois que você escolhe o álbum no passo 1.' },
  { selector: '[data-tour="generate"]', title: 'Gere o seu álbum', text: 'Por último, confira tudo e toque para gerar. Pronto, seu álbum é criado!', missing: 'Este botão aparece depois que você envia a sua foto no passo 3.' },
];

const SEEN_KEY = 'clauthor-studio-tour-seen';

export function StudioTour() {
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(SEEN_KEY)) return;
    const t = window.setTimeout(() => setIndex(0), 900);
    return () => window.clearTimeout(t);
  }, []);

  const step = index === null ? null : STEPS[index];

  const getTarget = useCallback(() => {
    if (!step) return null;
    // On phones, point at an actual scene, not the multi-screen gallery.
    if (index === 1 && window.innerWidth < 640) {
      return document.querySelector('#galeria [role="button"][aria-pressed]')
        ?? document.querySelector('#galeria h2');
    }
    return document.querySelector(step.selector);
  }, [index, step]);

  const measure = useCallback(() => {
    if (!step) return setRect(null);
    const el = getTarget();
    const bounds = el?.getBoundingClientRect();
    if (bounds && index === 1 && window.innerWidth < 640) {
      const top = Math.max(bounds.top, 72);
      const bottom = Math.min(bounds.bottom, window.innerHeight - 256);
      setRect(bottom > top ? new DOMRect(bounds.left, top, bounds.width, bottom - top) : null);
      return;
    }
    setRect(bounds ?? null);
  }, [step, index, getTarget]);

  useEffect(() => {
    if (!step) return;
    const el = getTarget();
    if (el && index === 1 && window.innerWidth < 640) {
      window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 88, behavior: 'smooth' });
    } else {
      el?.scrollIntoView({ behavior: 'smooth', block: el.getBoundingClientRect().height > window.innerHeight * 0.6 ? 'start' : 'center' });
    }
    measure();
    const id = window.setInterval(measure, 250);
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [step, measure, index, getTarget]);

  const close = () => {
    window.localStorage.setItem(SEEN_KEY, '1');
    setIndex(null);
  };

  if (index === null || !step) {
    return (
      <button
        type="button"
        onClick={() => setIndex(0)}
        className="fixed bottom-20 left-4 z-40 inline-flex sm:bottom-5 items-center gap-2 rounded-full border border-[#111111]/10 bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] shadow-[0_12px_30px_-12px_rgba(17,17,17,0.45)] sm:text-sm"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#E5484D] text-[11px] font-bold text-white">?</span>
        Tour guiado
      </button>
    );
  }

  const pad = 8;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const visible = rect && rect.bottom > 0 && rect.top < vh;
  const below = !rect || rect.top < vh / 2;
  const cardW = Math.min(340, vw - 24);
  const anchorX = rect ? Math.min(Math.max(rect.left + rect.width / 2, 12 + cardW / 2), vw - 12 - cardW / 2) : vw / 2;
  const mobileImagesStep = index === 1 && vw < 640;
  const top = mobileImagesStep ? undefined : !visible || !rect ? vh / 2 - 90 : below ? Math.min(rect.bottom + 22, vh - 200) : undefined;
  const bottom = mobileImagesStep ? 16 : visible && rect && !below ? Math.max(vh - rect.top + 22, 12) : undefined;

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Tour guiado do álbum">
      {visible && rect ? (
        <div
          className="pointer-events-none fixed rounded-[22px] ring-4 ring-[#E5484D] transition-all duration-300"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px rgba(10,10,12,0.62)' }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(10,10,12,0.62)]" />
      )}
      <div
        className="fixed rounded-2xl bg-white p-5 text-[#111111] shadow-2xl"
        style={{ width: cardW, left: anchorX - cardW / 2, top, bottom }}
      >
        {visible && (
          <span aria-hidden="true" className={`absolute left-1/2 -translate-x-1/2 animate-bounce text-3xl text-[#E5484D] ${below ? '-top-9' : '-bottom-9 rotate-180'}`}>▲</span>
        )}
        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#E5484D]">Passo {index + 1} de {STEPS.length}</p>
        <h3 className="mt-1 text-lg font-bold">{rect ? `👉 ${step.title}` : step.title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[#444]">{rect ? step.text : step.missing}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" onClick={close} className="text-xs font-semibold text-[#666] underline-offset-2 hover:underline">Pular tour</button>
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(index - 1)} className="rounded-full border border-[#ddd] px-4 py-2 text-xs font-semibold">Voltar</button>
            )}
            <button
              type="button"
              onClick={() => (index + 1 < STEPS.length ? setIndex(index + 1) : close())}
              className="rounded-full bg-[#111111] px-4 py-2 text-xs font-bold text-white"
            >
              {index + 1 < STEPS.length ? 'Próximo →' : 'Entendi!'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
