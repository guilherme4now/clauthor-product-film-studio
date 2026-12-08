import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  Send,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { PendingApproval } from '@/lib/solutions/execution-store';

export interface ApprovalCardProps {
  approval: PendingApproval;
  onApprove: (approvalId: string) => void;
  onEditAndApprove: (approvalId: string, editedContent: string) => void;
  onReject: (approvalId: string, reason?: string) => void;
}

export function ApprovalCard({
  approval,
  onApprove,
  onEditAndApprove,
  onReject,
}: ApprovalCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftContent, setDraftContent] = useState(approval.contentPreview);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const isPending = approval.status === 'pendente';

  return (
    <div
      className={`rounded-2xl border p-5 transition-all ${
        isPending
          ? 'border-amber-500/40 bg-gradient-to-b from-amber-500/[0.09] to-[#0B0B0F]'
          : approval.status === 'recusada'
            ? 'border-red-500/30 bg-red-500/[0.04]'
            : 'border-emerald-500/30 bg-emerald-500/[0.05]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${
              isPending
                ? 'border border-amber-500/40 bg-amber-500/15 text-amber-200'
                : approval.status === 'recusada'
                  ? 'border border-red-500/35 bg-red-500/15 text-red-200'
                  : 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {isPending ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5" /> Aprovação humana obrigatória
              </>
            ) : approval.status === 'recusada' ? (
              <>
                <XCircle className="h-3.5 w-3.5" /> Recusada pelo responsável
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />{' '}
                {approval.status === 'editada_e_aprovada' ? 'Editada e aprovada' : 'Aprovada e registrada'}
              </>
            )}
          </span>
          <h4 className="mt-2.5 text-base font-semibold text-white">{approval.exactAction}</h4>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
          <Clock className="h-3.5 w-3.5" /> {approval.validUntil}
        </span>
      </div>

      {/* Explicit metadata grid */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-white/[0.08] bg-[#060609] p-3.5 text-xs sm:grid-cols-2">
        <div>
          <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Send className="h-3 w-3" /> Destino
          </span>
          <p className="mt-1 text-zinc-100">{approval.destination}</p>
        </div>
        <div>
          <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <UserCheck className="h-3 w-3" /> Quem está solicitando
          </span>
          <p className="mt-1 text-zinc-100">{approval.requestedBy}</p>
        </div>
        <div>
          <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Database className="h-3 w-3" /> Dados utilizados
          </span>
          <p className="mt-1 text-zinc-300">{approval.dataUsed}</p>
        </div>
        <div>
          <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <ShieldAlert className="h-3 w-3" /> Permissão solicitada
          </span>
          <p className="mt-1 text-zinc-300">{approval.permissionRequested}</p>
        </div>
      </div>

      {/* Exact content preview or inline edit */}
      <div className="mt-4">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Conteúdo exato que será liberado
        </span>
        {editing ? (
          <textarea
            rows={4}
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-amber-400/50 bg-[#050508] p-3 text-sm text-white focus:outline-none"
          />
        ) : (
          <div className="mt-1.5 whitespace-pre-wrap rounded-xl border border-white/10 bg-[#050508] p-3.5 text-sm leading-relaxed text-zinc-200">
            {approval.contentPreview}
          </div>
        )}
      </div>

      {rejecting && isPending && (
        <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/[0.06] p-3">
          <label className="block text-xs font-medium text-red-200">
            Motivo da recusa (registrado no histórico de auditoria):
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex.: Ajustar tom de voz antes de aprovar"
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#060609] px-3 py-2 text-xs text-white focus:outline-none"
            />
          </label>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onReject(approval.id, rejectReason);
                setRejecting(false);
              }}
              className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
            >
              Confirmar recusa
            </button>
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-300 hover:text-white"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Decision buttons */}
      {isPending && !rejecting && (
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onEditAndApprove(approval.id, draftContent);
                  setEditing(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" /> Salvar edição e aprovar
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftContent(approval.contentPreview);
                  setEditing(false);
                }}
                className="rounded-full border border-white/15 px-4 py-2.5 text-xs font-medium text-zinc-300 hover:text-white"
              >
                Cancelar edição
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onApprove(approval.id)}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" /> Aprovar
              </button>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.1]"
              >
                <Edit3 className="h-3.5 w-3.5" /> Editar
              </button>
              <button
                type="button"
                onClick={() => setRejecting(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-200 hover:bg-red-500/20"
              >
                <XCircle className="h-3.5 w-3.5" /> Recusar
              </button>
            </>
          )}
        </div>
      )}

      {!isPending && approval.decidedAt && (
        <p className="mt-3 text-xs text-zinc-400">
          Decisão registrada em {new Date(approval.decidedAt).toLocaleString('pt-BR')}
          {approval.decisionNote ? ` · Nota: ${approval.decisionNote}` : ''}
        </p>
      )}
    </div>
  );
}
