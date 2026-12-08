import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenLine, Type } from 'lucide-react';

export interface SignaturePadProps {
  signerName: string;
  onConfirm: (dataUrl: string, rubrica?: string) => void;
  onCancel?: () => void;
}

const CURSIVE_STYLES = [
  {
    id: 'classica',
    label: 'Clássica',
    canvasFont: 'italic 46px "Brush Script MT", "Segoe Script", "Snell Roundhand", "Apple Chancery", Georgia, cursive',
    cssFont: '"Brush Script MT", "Segoe Script", "Snell Roundhand", Georgia, cursive',
  },
  {
    id: 'executiva',
    label: 'Executiva',
    canvasFont: 'italic 40px "Snell Roundhand", "Lucida Handwriting", "Segoe Script", Georgia, serif',
    cssFont: '"Snell Roundhand", "Lucida Handwriting", "Segoe Script", Georgia, serif',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    canvasFont: 'italic 600 36px Georgia, "Times New Roman", serif',
    cssFont: 'Georgia, "Times New Roman", serif',
  },
] as const;

function buildInitialsRubrica(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(w.toLowerCase()));
  if (parts.length === 0) return 'A.S.';
  return parts
    .slice(0, 3)
    .map((p) => `${p[0].toUpperCase()}.`)
    .join('');
}

export function SignaturePad({ signerName, onConfirm, onCancel }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [mode, setMode] = useState<'draw' | 'cursive'>('draw');
  const [hasStroke, setHasStroke] = useState(false);
  const [typedName, setTypedName] = useState(signerName || '');
  const [cursiveStyleId, setCursiveStyleId] = useState<(typeof CURSIVE_STYLES)[number]['id']>('classica');
  const [rubrica, setRubrica] = useState(() => buildInitialsRubrica(signerName));

  useEffect(() => {
    if (signerName.trim()) {
      setTypedName((prev) => (prev.trim() ? prev : signerName));
      setRubrica((prev) => (prev.trim() ? prev : buildInitialsRubrica(signerName)));
    }
  }, [signerName]);

  const activeStyle = CURSIVE_STYLES.find((s) => s.id === cursiveStyleId) ?? CURSIVE_STYLES[0];

  const resetWhiteCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Subtle signature baseline
    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, canvas.height - 34);
    ctx.lineTo(canvas.width - 40, canvas.height - 34);
    ctx.stroke();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return ctx;
  };

  useEffect(() => {
    const ctx = resetWhiteCanvas();
    if (!ctx || !canvasRef.current) return;

    if (mode === 'cursive') {
      const text = typedName.trim();
      if (text) {
        ctx.fillStyle = '#09090b';
        ctx.font = activeStyle.canvasFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, canvasRef.current.width / 2, canvasRef.current.height / 2 - 4, canvasRef.current.width - 64);

        // Stamp rubrica in bottom-right corner
        if (rubrica.trim()) {
          ctx.fillStyle = '#52525b';
          ctx.font = 'italic 16px Georgia, serif';
          ctx.textAlign = 'right';
          ctx.fillText(`Rubrica: ${rubrica.trim()}`, canvasRef.current.width - 40, canvasRef.current.height - 16);
        }
        setHasStroke(true);
      } else {
        setHasStroke(false);
      }
    } else {
      setHasStroke(false);
    }
  }, [mode, typedName, cursiveStyleId, rubrica, activeStyle.canvasFont]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPoint(e);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw' || !drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    if (mode === 'cursive') {
      setTypedName('');
      setHasStroke(false);
      return;
    }
    resetWhiteCanvas();
    setHasStroke(false);
  };

  const handleSave = () => {
    if (!hasStroke || !canvasRef.current) return;
    const canvas = canvasRef.current;
    // If drawn manually and rubrica is filled, stamp discreet rubrica in bottom-right before exporting PNG
    if (mode === 'draw' && rubrica.trim()) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#52525b';
        ctx.font = 'italic 16px Georgia, serif';
        ctx.textAlign = 'right';
        ctx.fillText(`Rubrica: ${rubrica.trim()}`, canvas.width - 40, canvas.height - 16);
      }
    }
    onConfirm(canvas.toDataURL('image/png'), rubrica.trim() || undefined);
  };

  return (
    <div className="rounded-2xl border border-white/12 bg-[#0B0B0F] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E8E97]">
            Assinatura eletrônica &amp; Rubrica
          </span>
          <h4 className="mt-0.5 text-sm font-semibold text-white">Assinar como {signerName}</h4>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode switcher: Desenhar vs Cursiva */}
          <div className="inline-flex rounded-full border border-white/15 bg-black/40 p-0.5">
            <button
              type="button"
              onClick={() => setMode('draw')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                mode === 'draw' ? 'bg-white text-[#050507]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <PenLine className="h-3 w-3" /> Desenhar
            </button>
            <button
              type="button"
              onClick={() => setMode('cursive')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                mode === 'cursive' ? 'bg-white text-[#050507]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Type className="h-3 w-3" /> Cursiva
            </button>
          </div>

          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:border-white/35 hover:text-white"
          >
            <Eraser className="h-3.5 w-3.5" /> Limpar
          </button>
        </div>
      </div>

      {/* Cursive controls */}
      {mode === 'cursive' && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <label className="block sm:col-span-6">
            <span className="text-[11px] text-zinc-400">Nome na assinatura cursiva</span>
            <input
              type="text"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="Digite seu nome completo"
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
            />
          </label>
          <div className="sm:col-span-6">
            <span className="block text-[11px] text-zinc-400">Estilo caligráfico</span>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {CURSIVE_STYLES.map((st) => {
                const active = st.id === cursiveStyleId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setCursiveStyleId(st.id)}
                    className={`rounded-xl border px-2 py-2 text-center text-xs transition-colors ${
                      active
                        ? 'border-white/60 bg-white/15 text-white'
                        : 'border-white/10 bg-black/30 text-zinc-400 hover:border-white/30 hover:text-white'
                    }`}
                    style={{ fontFamily: st.cssFont, fontStyle: 'italic' }}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Rubrica (initials) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] text-zinc-400">Rubrica das cláusulas:</span>
          <input
            type="text"
            value={rubrica}
            onChange={(e) => setRubrica(e.target.value.slice(0, 12))}
            placeholder="Ex.: A.P.M."
            className="w-24 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-center text-xs italic text-white focus:border-white/40 focus:outline-none"
            style={{ fontFamily: activeStyle.cssFont }}
          />
        </div>
        <span className="font-mono text-[10.5px] text-zinc-500">
          Aplicada automaticamente nas cláusulas e no comprovante
        </span>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-white/15 bg-white">
        <canvas
          ref={canvasRef}
          width={640}
          height={180}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`h-[150px] w-full touch-none ${mode === 'draw' ? 'cursor-crosshair' : 'cursor-default'}`}
        />
      </div>
      <p className="mt-2 text-[11px] text-[#7A7A85]">
        {mode === 'draw'
          ? 'Desenhe sua assinatura acima com o mouse ou o dedo. Será registrado timestamp + rubrica + hash criptográfico SHA-256.'
          : 'Assinatura cursiva gerada em tempo real no canvas oficial com rubrica + timestamp + hash criptográfico SHA-256.'}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!hasStroke}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-5 py-2 text-xs font-semibold text-[#050507] transition-colors hover:bg-white disabled:opacity-45"
        >
          <Check className="h-3.5 w-3.5" /> Confirmar assinatura
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-white/15 px-4 py-2 text-xs text-zinc-300 hover:text-white"
          >
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
}
