import { canvasEditableStateSchema,type CanvasEditableState } from '@/lib/brand-launch/canvas-editable-state';
import type { BrandArtwork } from '@/lib/branding/brand-artwork-history';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns2,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Loader2,
  Plus,
  Redo2,
  RefreshCw,
  RotateCw,
  Save,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { loadEditedCanvasStateFn,saveEditedCanvasAssetFn } from '@/lib/brand-launch/brand-launch.functions';
import {
  MAX_IMAGE_VARIATIONS,
  TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
  VARIATION_LIMIT_REACHED_MESSAGE,
} from '@/lib/branding/branding-entitlements';
import { authorizeBrandingDownloadFn } from '@/lib/branding/branding-entitlements.functions';

export type CanvasLayerKind = 'text' | 'image' | 'shape';

export type CanvasLayer = {
  id: string;
  kind: CanvasLayerKind;
  name: string;
  x: number; // % (0..100)
  y: number; // % (0..100)
  width: number; // % (5..100)
  height: number; // % (5..100)
  rotation: number; // deg
  opacity: number; // 0..1
  // Text props
  text?: string;
  fontFamily?: string;
  fontSize?: number; // px relative to 960px canvas
  fontWeight?: number;
  color?: string;
  letterSpacing?: number;
  // Image props
  src?: string;
  // Shape props
  fill?: string;
  borderRadius?: number;
};

export type BrandCanvasEditorProps = {
  open: boolean;
  onClose: () => void;
  projectId: string;
  mockupId?: string;
  artworkId?: string;
  campaignAssetId?: string;
  title: string;
  brandName: string;
  brandSlogan?: string;
  initialHeadline?: string;
  preserveFinishedArtwork?: boolean;
  initialCta?: string;
  brandPalette: string[];
  brandLogoUrl?: string;
  initialBackgroundUrl?: string;
  previousImageUrl?: string;
  initialBackgroundColor?: string;
  aspectRatio?: '16:9' | '1:1' | '9:16' | '3:2' | '4:5';
  variationCount?: number;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  onSaved?: (newUrl: string, assetId?: string) => void | Promise<void>;
  onArtworkSaved?: (artwork: BrandArtwork) => void;
  onDuplicateArt?: () => void;
  onRegenerateArt?: () => Promise<string | null | void>;
  onApprovalChange?: (status: 'approved' | 'rejected') => void;
};

const CANVAS_DIMENSIONS: Record<NonNullable<BrandCanvasEditorProps['aspectRatio']>, { w: number; h: number }> = {
  '16:9': { w: 1280, h: 720 },
  '3:2': { w: 1200, h: 800 },
  '1:1': { w: 1080, h: 1080 },
  '4:5': { w: 1080, h: 1350 },
  '9:16': { w: 1080, h: 1920 },
};

const FONT_OPTIONS = [
  'Inter',
  'Space Grotesk',
  'Playfair Display',
  'Cormorant Garamond',
  'Plus Jakarta Sans',
  'DM Sans',
  'Georgia',
];

function makeInitialLayers(props: BrandCanvasEditorProps): CanvasLayer[] {
  const layers: CanvasLayer[] = [];
  if (props.preserveFinishedArtwork && props.initialBackgroundUrl) return layers;
  if (props.brandLogoUrl) {
    layers.push({
      id: 'layer-logo',
      kind: 'image',
      name: `Logo ${props.brandName}`,
      x: 50,
      y: 36,
      width: 24,
      height: 24,
      rotation: 0,
      opacity: 1,
      src: props.brandLogoUrl,
    });
  }
  layers.push({
    id: 'layer-title',
    kind: 'text',
    name: 'Título da Marca',
    x: 50,
    y: props.brandLogoUrl ? 62 : 45,
    width: 72,
    height: 14,
    rotation: 0,
    opacity: 1,
    text: props.initialHeadline ?? props.brandName,
    fontFamily: 'Space Grotesk',
    fontSize: 54,
    fontWeight: 700,
    color: '#FFFFFF',
    letterSpacing: 2,
  });
  if (props.brandSlogan) {
    layers.push({
      id: 'layer-slogan',
      kind: 'text',
      name: 'Slogan / Subtítulo',
      x: 50,
      y: props.brandLogoUrl ? 73 : 58,
      width: 70,
      height: 10,
      rotation: 0,
      opacity: 0.9,
      text: props.brandSlogan,
      fontFamily: 'Inter',
      fontSize: 22,
      fontWeight: 400,
      color: '#E4E4E7',
      letterSpacing: 0.5,
    });
  }
  return layers;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar uma imagem da peça. Tente novamente.'));
    img.src = src;
  });
}

/**
 * Real Interactive Visual Layer Canvas Editor (rendered through document.body portal).
 * Supports drag-to-move, resize, rotate, text/font/color editing, background swap,
 * layer reordering, Undo/Redo, high-res PNG/JPG export and direct project persistence.
 */
export function BrandCanvasEditor(props: BrandCanvasEditorProps) {
  const {
    open,
    onClose,
    projectId,
    mockupId,
    artworkId,
    title,
    brandName,
    brandPalette,
    brandLogoUrl,
    onSaved,
    onDuplicateArt,
    onRegenerateArt,
    onApprovalChange,
  } = props;
  const saveAsset = useServerFn(saveEditedCanvasAssetFn);
  const loadEditable=useServerFn(loadEditedCanvasStateFn);
  const authorizeDownload = useServerFn(authorizeBrandingDownloadFn);

  const ratio = props.aspectRatio ?? '3:2';
  const dim = CANVAS_DIMENSIONS[ratio];

  const [bgUrl, setBgUrl] = useState<string>(props.initialBackgroundUrl || '');
  const [bgColor, setBgColor] = useState<string>(props.initialBackgroundColor || brandPalette[0] || '#111114');
  const [layers, setLayers] = useState<CanvasLayer[]>(() => makeInitialLayers(props));
  const [selectedId, setSelectedId] = useState<string | null>(() => layers[0]?.id ?? null);
  const [past, setPast] = useState<CanvasLayer[][]>([]);
  const [future, setFuture] = useState<CanvasLayer[][]>([]);
  const [saving, setSaving] = useState(false);
  const [restoring,setRestoring]=useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [ctaText, setCtaText] = useState(props.initialCta || 'Saiba mais');
  const [approval, setApproval] = useState<'pending' | 'approved' | 'rejected'>(props.approvalStatus ?? 'pending');
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  const stageRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const regenLockRef = useRef(false);
  const saveLockRef=useRef(false);
  const restoreLock=useRef(false);
  const canvasSession=useRef(0);

  const usedVariations = Math.max(0, Math.min(MAX_IMAGE_VARIATIONS, props.variationCount ?? 0));
  const variationLimitReached = usedVariations >= MAX_IMAGE_VARIATIONS;

  useEffect(() => {
    canvasSession.current++;
    if (!open) return;
    const init = makeInitialLayers(props);
    if (props.initialCta && !props.preserveFinishedArtwork) {
      init.push({
        id: 'layer-cta',
        kind: 'text',
        name: 'Botão CTA',
        x: 50,
        y: 86,
        width: 56,
        height: 10,
        rotation: 0,
        opacity: 1,
        text: props.initialCta,
        fontFamily: 'Inter',
        fontSize: 28,
        fontWeight: 700,
        color: brandPalette[2] || '#FFFFFF',
        letterSpacing: 1,
      });
    }
    setBgUrl(props.initialBackgroundUrl || '');
    setBgColor(props.initialBackgroundColor || brandPalette[0] || '#111114');
    setLayers(init);
    setSelectedId(init[0]?.id ?? null);
    setPast([]);
    setFuture([]);
    setComparing(false);
    setCtaText(props.initialCta || 'Saiba mais');
    setApproval(props.approvalStatus ?? 'pending');
    setSavedNotice('');
    setError('');
  }, [open, props.initialBackgroundUrl, props.mockupId, props.artworkId, props.campaignAssetId, props.title, props.initialCta, props.approvalStatus]);

  const commitLayers = useCallback((next: CanvasLayer[]) => {
    setLayers((prev) => {
      setPast((p) => [...p.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const updateLayer = useCallback(
    (id: string, patch: Partial<CanvasLayer>, recordHistory = true) => {
      setLayers((prev) => {
        if (recordHistory) {
          setPast((p) => [...p.slice(-24), prev]);
          setFuture([]);
        }
        return prev.map((l) => (l.id === id ? { ...l, ...patch } : l));
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1]!;
      setLayers((curr) => {
        setFuture((f) => [curr, ...f.slice(0, 24)]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0]!;
      setLayers((curr) => {
        setPast((p) => [...p.slice(-24), curr]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  // Keyboard Undo/Redo
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleUndo, handleRedo]);

  const handlePointerDown = (e: React.PointerEvent, layer: CanvasLayer) => {
    e.stopPropagation();
    setSelectedId(layer.id);
    setPast((p) => [...p.slice(-24), layers]);
    setFuture([]);
    dragState.current = {
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragState.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const nx = Math.max(0, Math.min(100, drag.origX + dxPct));
    const ny = Math.max(0, Math.min(100, drag.origY + dyPct));
    setLayers((prev) => prev.map((l) => (l.id === drag.id ? { ...l, x: nx, y: ny } : l)));
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const addTextLayer = () => {
    const id = `txt-${Date.now().toString(36)}`;
    const next: CanvasLayer = {
      id,
      kind: 'text',
      name: 'Novo Texto',
      x: 50,
      y: 50,
      width: 60,
      height: 12,
      rotation: 0,
      opacity: 1,
      text: 'Clique para editar',
      fontFamily: 'Inter',
      fontSize: 36,
      fontWeight: 600,
      color: '#FFFFFF',
      letterSpacing: 0,
    };
    commitLayers([...layers, next]);
    setSelectedId(id);
  };

  const addShapeLayer = () => {
    const id = `shp-${Date.now().toString(36)}`;
    const next: CanvasLayer = {
      id,
      kind: 'shape',
      name: 'Selo / Cartão',
      x: 50,
      y: 50,
      width: 34,
      height: 16,
      rotation: 0,
      opacity: 0.85,
      fill: brandPalette[2] || '#FFFFFF',
      borderRadius: 18,
    };
    commitLayers([...layers, next]);
    setSelectedId(id);
  };

  const addLogoLayer = () => {
    if (!brandLogoUrl) return;
    const id = `img-${Date.now().toString(36)}`;
    const next: CanvasLayer = {
      id,
      kind: 'image',
      name: `Logo ${brandName}`,
      x: 50,
      y: 50,
      width: 24,
      height: 24,
      rotation: 0,
      opacity: 1,
      src: brandLogoUrl,
    };
    commitLayers([...layers, next]);
    setSelectedId(id);
  };

  const handleUploadImage = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const id = `upload-${Date.now().toString(36)}`;
      commitLayers([
        ...layers,
        {
          id,
          kind: 'image',
          name: file.name.slice(0, 22),
          x: 50,
          y: 50,
          width: 30,
          height: 30,
          rotation: 0,
          opacity: 1,
          src: reader.result,
        },
      ]);
      setSelectedId(id);
    };
    reader.readAsDataURL(file);
  };

  const moveLayerOrder = (id: string, delta: -1 | 1) => {
    const idx = layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= layers.length) return;
    const next = [...layers];
    const [item] = next.splice(idx, 1);
    next.splice(targetIdx, 0, item!);
    commitLayers(next);
  };

  const removeLayer = (id: string) => {
    const next = layers.filter((l) => l.id !== id);
    commitLayers(next);
    if (selectedId === id) setSelectedId(next[next.length - 1]?.id ?? null);
  };

  /** Renders all layers onto an offscreen high-res HTML5 canvas for real PNG/JPG export & persistence. */
  const renderToDataUrl = async (format: 'image/png' | 'image/jpeg' = 'image/png'): Promise<string> => {
    const canvas = document.createElement('canvas');
    canvas.width = dim.w;
    canvas.height = dim.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');

    // Background fill
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, dim.w, dim.h);

    // Background image (cover)
    if (bgUrl) {
      try {
        const bgImg = await loadImg(bgUrl);
        const scale = Math.max(dim.w / bgImg.width, dim.h / bgImg.height);
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        ctx.drawImage(bgImg, (dim.w - dw) / 2, (dim.h - dh) / 2, dw, dh);
      } catch {
        throw new Error('A imagem de fundo não carregou. Nenhuma versão incompleta foi salva.');
      }
    }

    // Draw each layer in z-order
    for (const layer of layers) {
      const cx = (layer.x / 100) * dim.w;
      const cy = (layer.y / 100) * dim.h;
      const lw = (layer.width / 100) * dim.w;
      const lh = (layer.height / 100) * dim.h;

      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.translate(cx, cy);
      ctx.rotate((layer.rotation * Math.PI) / 180);

      if (layer.kind === 'shape') {
        ctx.fillStyle = layer.fill || '#FFFFFF';
        const r = layer.borderRadius ?? 12;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(-lw / 2, -lh / 2, lw, lh, r);
        } else {
          ctx.rect(-lw / 2, -lh / 2, lw, lh);
        }
        ctx.fill();
      } else if (layer.kind === 'image' && layer.src) {
        try {
          const img = await loadImg(layer.src);
          const scale = Math.min(lw / img.width, lh / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        } catch {
          throw new Error('Uma camada de imagem não carregou. Nenhuma versão incompleta foi salva.');
        }
      } else if (layer.kind === 'text' && layer.text) {
        const scaledSize = Math.round(((layer.fontSize ?? 40) / 960) * dim.w);
        ctx.font = `${layer.fontWeight ?? 600} ${scaledSize}px "${layer.fontFamily || 'Inter'}", sans-serif`;
        ctx.fillStyle = layer.color || '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(layer.text, 0, 0, lw);
      }

      ctx.restore();
    }

    try {
      return canvas.toDataURL(format, 0.94);
    } catch {
      throw new Error('Não foi possível exportar esta imagem externa por restrição de CORS do navegador.');
    }
  };

  const handleExport = async (ext: 'png' | 'jpg') => {
    setError('');
    try {
      const filename = `${brandName.toLowerCase().replace(/\s+/g, '-')}-${title.toLowerCase().replace(/\s+/g, '-')}.${ext}`;
      const auth = await authorizeDownload({
        data: { projectId, assetType: 'canvas_export', assetId: mockupId, filename },
      });
      if (!auth.allowed) {
        setError(auth.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE);
        return;
      }
      const dataUrl = await renderToDataUrl(ext === 'jpg' ? 'image/jpeg' : 'image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.click();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao exportar arquivo.');
    }
  };

  const handleSwapBackground = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBgUrl(reader.result);
        setSavedNotice('Imagem de fundo trocada (0 créditos).');
      }
    };
    reader.readAsDataURL(file);
  };

  const applyCtaLayer = (nextText: string) => {
    setCtaText(nextText);
    const existing = layers.find((l) => l.id === 'layer-cta');
    if (existing) {
      commitLayers(layers.map((l) => (l.id === 'layer-cta' ? { ...l, text: nextText } : l)));
      setSelectedId('layer-cta');
    } else {
      commitLayers([
        ...layers,
        {
          id: 'layer-cta',
          kind: 'text',
          name: 'Botão CTA',
          x: 50,
          y: 86,
          width: 58,
          height: 10,
          rotation: 0,
          opacity: 1,
          text: nextText,
          fontFamily: 'Inter',
          fontSize: 28,
          fontWeight: 700,
          color: brandPalette[2] || '#FFFFFF',
          letterSpacing: 1,
        },
      ]);
      setSelectedId('layer-cta');
    }
  };

  const handleRegenerateSelectedOnly = async () => {
    if (!onRegenerateArt || regenLockRef.current||saveLockRef.current||restoreLock.current) return;
    if (variationLimitReached) {
      setError(VARIATION_LIMIT_REACHED_MESSAGE);
      return;
    }
    regenLockRef.current = true;
    setRegenerating(true);
    setError('');
    setSavedNotice('');
    try {
      const nextUrl = await onRegenerateArt();
      if (typeof nextUrl === 'string' && nextUrl) {
        setBgUrl(nextUrl);
        setSavedNotice('Somente esta arte foi regenerada com sucesso.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao regenerar esta arte.');
    } finally {
      regenLockRef.current = false;
      setRegenerating(false);
    }
  };

  // Store actual raster sources, not expiring signed URLs or blob URLs.
  const freezeImage=async(src:string):Promise<string>=>{
    if(!src)return '';
    if(src.length<=3_500_000&&/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(src))return src;
    const img=await loadImg(src);
    const scale=Math.min(1,2048/Math.max(img.naturalWidth||img.width,img.naturalHeight||img.height));
    const c=document.createElement('canvas');
    c.width=Math.max(1,Math.round((img.naturalWidth||img.width)*scale));c.height=Math.max(1,Math.round((img.naturalHeight||img.height)*scale));
    const ctx=c.getContext('2d');if(!ctx)throw new Error('Não foi possível preservar as camadas.');
    ctx.drawImage(img,0,0,c.width,c.height);
    const png=c.toDataURL('image/png');
    return png.length<=3_500_000?png:c.toDataURL('image/webp',0.95);
  };
  const captureEditable=async():Promise<CanvasEditableState>=>{
    const background=await freezeImage(bgUrl);
    const preserved:CanvasLayer[]=[];
    for(const layer of layers){preserved.push(layer.kind==='image'?{...layer,src:await freezeImage(layer.src||'')}:layer);}
    const state=canvasEditableStateSchema.safeParse({version:1,ratio,background,backgroundColor:bgColor,layers:preserved});
    if(!state.success)throw new Error('A edição ultrapassou o limite de camadas ou imagens. Reduza a quantidade ou o tamanho das imagens.');
    return state.data;
  };
  const restoreEditable=async()=>{
    if(restoreLock.current||saveLockRef.current||regenLockRef.current)return;
    restoreLock.current=true;setRestoring(true);setError('');setSavedNotice('');
    const session=canvasSession.current;
    try{
      const result=await loadEditable({data:{projectId,mockupId,artworkId,campaignAssetId:props.campaignAssetId}});
      if(session!==canvasSession.current)return;
      if(!result.state){setSavedNotice('Esta versão não possui camadas salvas. Você ainda pode editar a imagem original.');return;}
      if(result.state.ratio!==ratio){setError('O formato salvo é diferente do formato atual. A imagem original não foi alterada.');return;}
      if(!window.confirm('Reabrir as camadas salvas? As alterações ainda não salvas nesta edição serão substituídas.'))return;
      setBgUrl(result.state.background);setBgColor(result.state.backgroundColor);setLayers(result.state.layers);setSelectedId(result.state.layers[0]?.id??null);setPast([]);setFuture([]);setComparing(false);setSavedNotice('Camadas restauradas. Edite textos, formas e imagens separadamente.');
    }catch(e){if(session===canvasSession.current)setError(e instanceof Error?e.message:'Não foi possível reabrir as camadas.');}
    finally{restoreLock.current=false;setRestoring(false);}
  };

  const handleSaveToProject = async () => {
    if(saveLockRef.current||regenLockRef.current||restoreLock.current)return;
    saveLockRef.current=true;
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const dataUrl = await renderToDataUrl('image/png');
      const hasTarget=Boolean(mockupId||artworkId||props.campaignAssetId);
      const editableState=hasTarget?await captureEditable():undefined;
      if(editableState&&dataUrl.length+JSON.stringify(editableState).length>11_000_000)throw new Error('A versão é muito grande para salvar com todas as camadas. Reduza as imagens e tente novamente.');
      const res = await saveAsset({
        data: { projectId, mockupId, artworkId, campaignAssetId:props.campaignAssetId, dataUrl, label: title.slice(0,120),editableState },
      });
      if(hasTarget&&res.editableSaved===false)window.alert('A imagem foi salva no projeto, mas não foi possível armazenar as camadas editáveis desta versão.');
      await onSaved?.(res.url,res.assetId);
      setSavedNotice(res.editableSaved?'Versão e camadas salvas no projeto!':'Imagem salva no projeto.');
      if (res.artwork) props.onArtworkSaved?.(res.artwork);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar edição no projeto.');
    } finally {
      saveLockRef.current=false;
      setSaving(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const selected = layers.find((l) => l.id === selectedId) ?? null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Editor Visual — ${title}`}
    >
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] bg-[#0B0B0E] text-white shadow-2xl ring-1 ring-white/15">
        {/* Top Studio Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.08] ring-1 ring-white/10">
              <Layers size={15} />
            </span>
            <div>
              <strong className="block text-sm font-semibold">Editor Visual · {title}</strong>
              <span className="text-[11px] text-white/45">
                {props.preserveFinishedArtwork?'Imagem original preservada · adicione elementos sem gerar novamente':'Edite somente esta peça'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={past.length === 0}
              onClick={handleUndo}
              title="Desfazer (Ctrl+Z)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/15 disabled:opacity-30"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={handleRedo}
              title="Refazer (Ctrl+Shift+Z)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/80 hover:bg-white/15 disabled:opacity-30"
            >
              <Redo2 size={14} />
            </button>
            {onDuplicateArt && (
              <button
                type="button"
                onClick={() => {
                  onDuplicateArt();
                  setSavedNotice('Arte duplicada na campanha.');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/10 hover:bg-white/15"
              >
                <Copy size={12} /> Duplicar arte
              </button>
            )}
            {onRegenerateArt && (
              <button
                type="button"
                disabled={regenerating || variationLimitReached||saving||restoring}
                onClick={() => void handleRegenerateSelectedOnly()}
                className="inline-flex items-center gap-1 rounded-full bg-[#E5484D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d13b40] disabled:opacity-45"
              >
                {regenerating ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                {variationLimitReached ? 'Limite de 2 variações' : 'Refazer só esta arte'}
              </button>
            )}
            {props.previousImageUrl && (
              <button
                type="button"
                onClick={() => setComparing((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ${
                  comparing
                    ? 'bg-sky-500/20 text-sky-100 ring-sky-400/40'
                    : 'bg-white/[0.07] text-white/90 ring-white/10 hover:bg-white/15'
                }`}
              >
                <Columns2 size={12} /> {comparing ? 'Voltar ao Canvas' : 'Comparar versões'}
              </button>
            )}
            {onApprovalChange && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setApproval('approved');
                    onApprovalChange('approved');
                    setSavedNotice('Arte marcada como aprovada.');
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium ring-1 ${
                    approval === 'approved'
                      ? 'bg-emerald-500/25 text-emerald-100 ring-emerald-400/50'
                      : 'bg-white/[0.06] text-white/80 ring-white/10 hover:bg-white/15'
                  }`}
                >
                  <ThumbsUp size={12} /> Aprovar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApproval('rejected');
                    onApprovalChange('rejected');
                    setSavedNotice('Arte marcada como rejeitada.');
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium ring-1 ${
                    approval === 'rejected'
                      ? 'bg-red-500/25 text-red-100 ring-red-400/50'
                      : 'bg-white/[0.06] text-white/80 ring-white/10 hover:bg-white/15'
                  }`}
                >
                  <ThumbsDown size={12} /> Rejeitar
                </button>
              </>
            )}
            {(mockupId||artworkId||props.campaignAssetId)&&<button type="button" disabled={restoring||saving||regenerating} onClick={()=>void restoreEditable()} className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/10 disabled:opacity-40">{restoring?<Loader2 size={12} className="animate-spin"/>:<Layers size={12}/>} Reabrir camadas</button>}
            <button
              type="button"
              onClick={() => void handleExport('png')}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/10 hover:bg-white/15"
            >
              <Download size={12} /> PNG
            </button>
            <button
              type="button"
              onClick={() => void handleExport('jpg')}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/10 hover:bg-white/15"
            >
              <Download size={12} /> JPG
            </button>
            <button
              type="button"
              disabled={saving||restoring||regenerating}
              onClick={() => void handleSaveToProject()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#0A0A0C] hover:bg-white/90 disabled:opacity-45"
            >
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
              Salvar versão
            </button>
            <button
              type="button"
              disabled={saving||regenerating||restoring}
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/70 hover:bg-white/15 hover:text-white"
              aria-label="Fechar editor"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {(error || savedNotice || variationLimitReached) && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2 text-xs ${
              error
                ? 'bg-red-500/15 text-red-200'
                : savedNotice
                  ? 'bg-emerald-500/15 text-emerald-200'
                  : 'bg-amber-500/15 text-amber-100'
            }`}
          >
            <span className="flex items-center gap-2">
              {savedNotice && !error && <Check size={13} />}
              {error || savedNotice || VARIATION_LIMIT_REACHED_MESSAGE}
            </span>
            {error && error === TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE && (
              <a href="/pricing" className="rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-semibold text-black">
                Assinar plano
              </a>
            )}
          </div>
        )}

        {comparing && props.previousImageUrl && (
          <div className="grid grid-cols-2 gap-3 border-b border-white/10 bg-black/50 p-4">
            <div className="space-y-1 text-center">
              <span className="text-xs font-semibold text-white/70">Versão anterior</span>
              <img src={props.previousImageUrl} alt="Versão anterior" className="mx-auto max-h-48 rounded-xl object-contain" />
            </div>
            <div className="space-y-1 text-center">
              <span className="text-xs font-semibold text-emerald-300">Versão atual</span>
              {bgUrl ? (
                <img src={bgUrl} alt="Versão atual" className="mx-auto max-h-48 rounded-xl object-contain" />
              ) : (
                <p className="text-xs text-white/50">Fundo sólido atual</p>
              )}
            </div>
          </div>
        )}

        {/* Main Studio Body: Left Layers | Center Interactive Stage | Right Inspector */}
        <div className="grid min-h-0 flex-1 grid-cols-1 content-start overflow-y-auto lg:content-stretch lg:overflow-hidden lg:grid-cols-[220px_1fr_270px]">
          {/* Left: Add Elements + Layers List */}
          <div className="order-2 lg:order-1 flex flex-col gap-3 lg:overflow-y-auto border-b border-white/[0.08] bg-white/[0.02] p-3 lg:border-b-0 lg:border-r">
            <div className="space-y-1.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/45">
                Adicionar ou trocar
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={addTextLayer}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-2.5 py-2 text-[11px] font-medium hover:bg-white/12"
                >
                  <Type size={12} /> Texto
                </button>
                <button
                  type="button"
                  onClick={addShapeLayer}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-2.5 py-2 text-[11px] font-medium hover:bg-white/12"
                >
                  <Square size={12} /> Forma
                </button>
                {brandLogoUrl && (
                  <button
                    type="button"
                    onClick={addLogoLayer}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-2.5 py-2 text-[11px] font-medium hover:bg-white/12"
                  >
                    <Plus size={12} /> Logo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-2.5 py-2 text-[11px] font-medium hover:bg-white/12"
                >
                  <ImagePlus size={12} /> Imagem
                </button>
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-2.5 py-2 text-[11px] font-medium hover:bg-white/12"
                >
                  <Sparkles size={12} /> Trocar imagem de fundo
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadImage(e.target.files?.[0])}
                />
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleSwapBackground(e.target.files?.[0])}
                />
              </div>
            </div>

            {/* Quick CTA Editor */}
            <div className="space-y-1">
              <label htmlFor="canvas-cta-input" className="text-[10.5px] font-semibold uppercase tracking-wider text-white/45">
                Texto do CTA
              </label>
              <input
                id="canvas-cta-input"
                value={ctaText}
                onChange={(e) => applyCtaLayer(e.target.value)}
                placeholder="Ex.: Agende pelo WhatsApp"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/45">
                Camadas ({layers.length})
              </span>
              <div className="space-y-1">
                {[...layers].reverse().map((l) => {
                  const active = l.id === selectedId;
                  return (
                    <div
                      key={l.id}
                      onClick={() => setSelectedId(l.id)}
                      className={`flex cursor-pointer items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-xs transition ${
                        active ? 'bg-white text-[#0A0A0C] font-semibold' : 'bg-white/[0.04] text-white/80 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span className="truncate">{l.name}</span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayerOrder(l.id, 1);
                          }}
                          className="rounded p-0.5 opacity-70 hover:opacity-100"
                          title="Trazer para frente"
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayerOrder(l.id, -1);
                          }}
                          className="rounded p-0.5 opacity-70 hover:opacity-100"
                          title="Enviar para trás"
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeLayer(l.id);
                          }}
                          className="rounded p-0.5 opacity-70 hover:opacity-100"
                          title="Remover camada"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Background selector */}
            <div className="space-y-1.5 border-t border-white/[0.07] pt-3">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/45">
                Fundo da arte
              </span>
              <div className="flex flex-wrap gap-1.5">
                {brandPalette.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBgColor(hex)}
                    className="h-6 w-6 rounded-full ring-1 ring-white/25"
                    style={{ background: hex }}
                    title={`Fundo ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent"
                  title="Cor personalizada"
                />
              </div>
              {bgUrl && (
                <button
                  type="button"
                  onClick={() => setBgUrl('')}
                  className="mt-1 text-[11px] text-white/55 underline hover:text-white"
                >
                  Usar apenas cor sólida (remover foto de fundo)
                </button>
              )}
            </div>
          </div>

          {/* Center: Interactive Drag & Drop Canvas Stage */}
          <div
            className="order-1 lg:order-2 flex min-h-[240px] items-center justify-center overflow-auto bg-[#060608] p-4 sm:p-6"
            onClick={() => setSelectedId(null)}
          >
            <div
              ref={stageRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                aspectRatio: `${dim.w} / ${dim.h}`,
                backgroundColor: bgColor,
                backgroundImage: bgUrl ? `url("${bgUrl}")` : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
              className="relative w-full max-w-[720px] select-none overflow-hidden rounded-2xl shadow-2xl ring-1 ring-white/15"
            >
              {layers.map((layer) => {
                const isSelected = layer.id === selectedId;
                return (
                  <div
                    key={layer.id}
                    onPointerDown={(e) => handlePointerDown(e, layer)}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      left: `${layer.x}%`,
                      top: `${layer.y}%`,
                      width: `${layer.width}%`,
                      height: layer.kind === 'text' ? 'auto' : `${layer.height}%`,
                      transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                      opacity: layer.opacity,
                    }}
                    className={`absolute cursor-grab active:cursor-grabbing ${
                      isSelected ? 'ring-2 ring-sky-400 ring-offset-1 ring-offset-black/40' : 'hover:ring-1 hover:ring-white/40'
                    }`}
                  >
                    {layer.kind === 'shape' && (
                      <div
                        className="h-full w-full"
                        style={{
                          backgroundColor: layer.fill || '#FFFFFF',
                          borderRadius: `${layer.borderRadius ?? 12}px`,
                        }}
                      />
                    )}
                    {layer.kind === 'image' && layer.src && (
                      <img
                        src={layer.src}
                        alt={layer.name}
                        draggable={false}
                        className="h-full w-full object-contain pointer-events-none"
                      />
                    )}
                    {layer.kind === 'text' && (
                      <div
                        style={{
                          fontFamily: `"${layer.fontFamily || 'Inter'}", sans-serif`,
                          fontSize: `clamp(12px, ${(layer.fontSize ?? 36) / 16}vw, ${layer.fontSize ?? 36}px)`,
                          fontWeight: layer.fontWeight ?? 600,
                          color: layer.color || '#FFFFFF',
                          letterSpacing: `${layer.letterSpacing ?? 0}px`,
                          lineHeight: 1.15,
                        }}
                        className="px-2 py-1 text-center"
                      >
                        {layer.text}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Properties Inspector */}
          <div className="order-3 lg:overflow-y-auto border-t border-white/[0.08] bg-white/[0.02] p-3.5 lg:border-l lg:border-t-0">
            {!selected ? (
              <p className="py-10 text-center text-xs text-white/45">
                Selecione uma camada ou adicione texto, logo e formas. Elementos incorporados à imagem original não são camadas separadas.
              </p>
            ) : (
              <div className="space-y-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <strong className="text-xs font-semibold">{selected.name}</strong>
                  <button
                    type="button"
                    onClick={() => removeLayer(selected.id)}
                    className="rounded-lg bg-red-500/15 px-2 py-1 text-[10.5px] text-red-200 hover:bg-red-500/25"
                  >
                    Remover
                  </button>
                </div>

                {selected.kind === 'text' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-white/55">Texto</span>
                      <input
                        value={selected.text ?? ''}
                        onChange={(e) => updateLayer(selected.id, { text: e.target.value }, false)}
                        className="w-full rounded-xl bg-white/[0.06] px-3 py-1.5 text-xs text-white ring-1 ring-white/10"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-white/55">Fonte</span>
                      <select
                        value={selected.fontFamily ?? 'Inter'}
                        onChange={(e) => updateLayer(selected.id, { fontFamily: e.target.value })}
                        className="w-full rounded-xl bg-[#141418] px-3 py-1.5 text-xs text-white ring-1 ring-white/10"
                      >
                        {FONT_OPTIONS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/55">Tamanho ({selected.fontSize}px)</span>
                        <input
                          type="range"
                          min={14}
                          max={120}
                          value={selected.fontSize ?? 36}
                          onChange={(e) => updateLayer(selected.id, { fontSize: Number(e.target.value) }, false)}
                          className="w-full"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] text-white/55">Cor do texto</span>
                        <input
                          type="color"
                          value={selected.color || '#FFFFFF'}
                          onChange={(e) => updateLayer(selected.id, { color: e.target.value }, false)}
                          className="h-7 w-full cursor-pointer rounded-lg border-0 bg-transparent"
                        />
                      </label>
                    </div>
                  </>
                )}

                {selected.kind === 'shape' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-white/55">Cor da forma</span>
                      <input
                        type="color"
                        value={selected.fill || '#FFFFFF'}
                        onChange={(e) => updateLayer(selected.id, { fill: e.target.value }, false)}
                        className="h-7 w-full cursor-pointer rounded-lg border-0 bg-transparent"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-white/55">Raio ({selected.borderRadius ?? 12}px)</span>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={selected.borderRadius ?? 12}
                        onChange={(e) => updateLayer(selected.id, { borderRadius: Number(e.target.value) }, false)}
                        className="w-full"
                      />
                    </label>
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] text-white/55">Largura ({Math.round(selected.width)}%)</span>
                  <input
                    type="range"
                    min={8}
                    max={95}
                    value={selected.width}
                    onChange={(e) => {
                      const nextW = Number(e.target.value);
                      updateLayer(
                        selected.id,
                        selected.kind === 'image' ? { width: nextW, height: nextW } : { width: nextW },
                        false,
                      );
                    }}
                    className="w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="flex items-center gap-1 text-[11px] text-white/55">
                    <RotateCw size={11} /> Rotação ({selected.rotation}°)
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selected.rotation}
                    onChange={(e) => updateLayer(selected.id, { rotation: Number(e.target.value) }, false)}
                    className="w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-white/55">Opacidade ({Math.round(selected.opacity * 100)}%)</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(selected.opacity * 100)}
                    onChange={(e) => updateLayer(selected.id, { opacity: Number(e.target.value) / 100 }, false)}
                    className="w-full"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
