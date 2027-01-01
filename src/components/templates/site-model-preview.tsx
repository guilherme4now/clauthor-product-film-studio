import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, LayoutTemplate, Loader2 } from 'lucide-react';
import { importedSiteUrl, type ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';

const DESKTOP_WIDTH = 1280;
const DESKTOP_HEIGHT = 800;

/**
 * Render the original local HTML/CSS, not its hero photograph. A card is a
 * static, script-free desktop preview; the separate full preview is interactive.
 * Mount the document only near the viewport, and release it when scrolled away
 * so a catalog of 87 models does not keep 87 live pages in memory.
 */
export function SiteModelPreview({ template, onOpen, paused = false }: {
  template: ImportedSiteTemplate;
  onOpen: () => void;
  paused?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const measure = () => setWidth(node.getBoundingClientRect().width);
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    resize?.observe(node);
    if (!resize) window.addEventListener('resize', measure);
    const check = () => {
      const box = node.getBoundingClientRect();
      // Fallback for browsers without IntersectionObserver.
      setNear(box.width > 0 && box.bottom >= -120 && box.top <= window.innerHeight + 120);
    };
    const intersection = typeof IntersectionObserver === 'undefined' ? undefined :
      new IntersectionObserver(([entry]) => {
        if (entry) setNear(entry.isIntersecting);
      }, { rootMargin: '120px 0px', threshold: 0 });
    if (intersection) intersection.observe(node);
    else {
      check();
      window.addEventListener('scroll', check, true);
      window.addEventListener('resize', check);
    }
    return () => {
      intersection?.disconnect();
      resize?.disconnect();
      if (!resize) window.removeEventListener('resize', measure);
      if (!intersection) {
        window.removeEventListener('scroll', check, true);
        window.removeEventListener('resize', check);
      }
    };
  }, []);

  return (
    <div ref={host} title={`Miniatura de ${template.name}`} className="relative aspect-[16/10] overflow-hidden bg-[#202025]">
      {!paused && near && width > 0
        ? <RenderedModel key={template.id} template={template} scale={width / DESKTOP_WIDTH} />
        : <div className="absolute inset-0 grid place-items-center text-zinc-400" aria-hidden="true"><LayoutTemplate size={28}/></div>}
      <button type="button" aria-label={`Abrir site ${template.name}`} onClick={onOpen}
        className="group absolute inset-0 z-10 flex items-end justify-end p-2 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-red-400">
        <span className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#101012]/90 px-3 py-2 text-xs font-medium text-white shadow-sm group-hover:bg-[#101012]">
          Ver site <ArrowUpRight size={14} aria-hidden="true"/>
        </span>
      </button>
    </div>
  );
}

function RenderedModel({ template, scale }: { template: ImportedSiteTemplate; scale: number }) {
  const [state, setState] = useState<'loading'|'ready'|'error'>('loading');
  useEffect(() => {
    if (state !== 'loading') return;
    // Slow or failed static assets must not leave a perpetual spinner. The
    // full-site action remains available even when the thumbnail times out.
    const timer = window.setTimeout(() => setState(current => current === 'loading' ? 'error' : current), 12000);
    return () => window.clearTimeout(timer);
  }, [state]);
  return <>
    {state !== 'error' && <iframe
      title={`Layout de ${template.name}`}
      src={importedSiteUrl(template.id)}
      // Same-origin permits verifying the actual document loaded. Scripts,
      // forms, popups and navigation are NOT allowed in a gallery thumbnail.
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      tabIndex={-1}
      aria-hidden="true"
      onLoad={event => {
        try {
          const document = event.currentTarget.contentDocument;
          if (!document?.body?.querySelector('main, header, h1')) {
            setState('error');
            return;
          }
          setState('ready');
        } catch { setState('error'); }
      }}
      onError={() => setState('error')}
      className="pointer-events-none absolute left-0 top-0 block origin-top-left border-0 bg-white"
      style={{ width: DESKTOP_WIDTH, height: DESKTOP_HEIGHT, transform: `scale(${scale})`, opacity: state === 'ready' ? 1 : 0 }}
    />}
    {state === 'loading' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#202025] text-xs text-zinc-300" aria-hidden="true">
      <Loader2 size={24} className="animate-spin motion-reduce:animate-none" /> Carregando layout…
    </div>}
    {state === 'error' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center text-sm text-zinc-300">
      <LayoutTemplate size={28} aria-hidden="true"/><span>Abra o site para visualizar o layout.</span>
    </div>}
  </>;
}
