import { useEffect, useRef, useState } from 'react';
import { Check, Eraser } from 'lucide-react';

export interface SignaturePadProps {
  signerName: string;
  onConfirm: (dataUrl: string) => void;
  onCancel?: () => void;
}

export function SignaturePad({ signerName, onConfirm, onCancel }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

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
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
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
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSave = () => {
    if (!hasStroke || !canvasRef.current) return;
    onConfirm(canvasRef.current.toDataURL('image/png'));
  };

  return (
    <div className="rounded-2xl border border-white/12 bg-[#0B0B0F] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E8E97]">
            Assinatura eletrônica
          </span>
          <h4 className="mt-0.5 text-sm font-semibold text-white">Assinar como {signerName}</h4>
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:border-white/35 hover:text-white"
        >
          <Eraser className="h-3.5 w-3.5" /> Limpar
        </button>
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
          className="h-[150px] w-full cursor-crosshair touch-none"
        />
      </div>
      <p className="mt-2 text-[11px] text-[#7A7A85]">
        Desenhe sua assinatura acima com o mouse ou o dedo. Será registrado timestamp + hash criptográfico SHA-256.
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
