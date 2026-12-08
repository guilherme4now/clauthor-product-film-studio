import { useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  History,
  Share2,
  X,
} from 'lucide-react';
import type { ExecutionArtifact } from '@/lib/solutions/execution-store';

export interface ArtifactCardProps {
  artifact: ExecutionArtifact;
  onSaveEdit?: (artifactId: string, newContent: string) => void;
}

export function ArtifactCard({ artifact, onSaveEdit }: ArtifactCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [draft, setDraft] = useState(artifact.content);
  const [copied, setCopied] = useState(false);

  const handleExport = () => {
    const blob = new Blob([artifact.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = artifact.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/(^-|-$)/g, '');
    a.href = url;
    a.download = `${safeName || 'entregavel'}-v${artifact.version}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(artifact.content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <article className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-5 text-zinc-100">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-[10.5px] font-semibold text-zinc-200">
              <FileText className="h-3 w-3 text-[#E5484D]" /> {artifact.type}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                artifact.status === 'Aprovado'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : artifact.status === 'Pronto para uso'
                    ? 'bg-white/10 text-white'
                    : 'bg-amber-500/15 text-amber-200'
              }`}
            >
              {artifact.status}
            </span>
            <span className="text-[11px] font-mono text-zinc-400">v{artifact.version}</span>
          </div>
          <h4 className="mt-2 text-base font-semibold text-white">{artifact.name}</h4>
          <p className="mt-0.5 text-xs text-zinc-500">
            Criado em {new Date(artifact.createdAt).toLocaleString('pt-BR')} · Execução #{artifact.executionId.slice(-8)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setExpanded((prev) => !prev);
              setEditing(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1]"
          >
            <Eye className="h-3.5 w-3.5" /> {expanded ? 'Ocultar' : 'Visualizar'}
          </button>
          {onSaveEdit && (
            <button
              type="button"
              onClick={() => {
                setDraft(artifact.content);
                setEditing((prev) => !prev);
                setExpanded(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/35 hover:text-white"
            >
              <Edit3 className="h-3.5 w-3.5" /> Editar
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/35 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" /> Exportar
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/35 hover:text-white"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
            {copied ? 'Copiado' : 'Compartilhar'}
          </button>
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/35 hover:text-white"
          >
            <History className="h-3.5 w-3.5" /> Histórico ({artifact.history.length})
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 border-t border-white/[0.08] pt-4">
          {editing && onSaveEdit ? (
            <div className="space-y-3">
              <textarea
                rows={10}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#050508] p-3.5 font-mono text-xs leading-relaxed text-zinc-100 focus:border-[#E5484D] focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveEdit(artifact.id, draft);
                    setEditing(false);
                  }}
                  className="rounded-full bg-[#E5484D] px-4 py-2 text-xs font-bold text-white hover:bg-[#d33a40]"
                >
                  Salvar nova versão (v{artifact.version + 1})
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3.5 py-2 text-xs text-zinc-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" /> Cancelar
                </button>
              </div>
            </div>
          ) : (
            <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl border border-white/[0.08] bg-[#050508] p-4 font-sans text-sm leading-relaxed text-zinc-200">
              {artifact.content}
            </pre>
          )}
        </div>
      )}

      {showHistory && (
        <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#07070A] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Histórico de versões
          </div>
          <ul className="mt-2 space-y-2 text-xs">
            {artifact.history.map((rev) => (
              <li
                key={rev.version}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2 last:border-b-0 last:pb-0"
              >
                <span>
                  <strong className="text-white">v{rev.version}</strong> · {rev.note}
                </span>
                <span className="text-zinc-500">{new Date(rev.updatedAt).toLocaleString('pt-BR')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
