import { useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FolderOpen,
  Image as ImageIcon,
  LoaderCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  ALBUM_RETENTION_DAYS,
  getAlbumDaysRemaining,
  getAlbumStatusLabel,
  type UserAlbumRecord,
} from '@/lib/studio/user-albums';

interface MyAlbumsHistoryProps {
  albums: UserAlbumRecord[];
  loading: boolean;
  loadError?: boolean;
  onRetry?: () => void;
  startingDisabled?: boolean;
  activeViewingAlbumId: string | null;
  downloadingAlbumId: string | null;
  deletingAlbumId: string | null;
  onViewAlbum: (album: UserAlbumRecord) => void;
  onDownloadAlbum: (album: UserAlbumRecord) => void;
  onDeleteAlbum: (album: UserAlbumRecord) => void;
  onStartNewAlbum: () => void;
}

function formatDatePtBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Agora';
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadgeClass(status: UserAlbumRecord['status']): string {
  switch (status) {
    case 'completed':
      return 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300';
    case 'partial':
      return 'border-amber-400/30 bg-amber-500/15 text-amber-200';
    case 'preview':
      return 'border-sky-400/30 bg-sky-500/15 text-sky-200';
    case 'creating':
    case 'queued':
    case 'processing':
      return 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200';
    case 'cancelled':
      return 'border-zinc-400/30 bg-zinc-500/15 text-zinc-300';
    case 'failed':
    default:
      return 'border-red-400/30 bg-red-500/15 text-red-200';
  }
}

export function MyAlbumsHistory({
  albums,
  loading,
  loadError = false,
  onRetry,
  startingDisabled = false,
  activeViewingAlbumId,
  downloadingAlbumId,
  deletingAlbumId,
  onViewAlbum,
  onDownloadAlbum,
  onDeleteAlbum,
  onStartNewAlbum,
}: MyAlbumsHistoryProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <section
      className="mb-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white"
      role="region"
      aria-label="Meus Álbuns"
      data-testid="my-albums-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white">
            <FolderOpen size={15} />
          </span>
          <div>
            <h3 className="text-sm font-semibold tracking-wide text-white">
              Meus álbuns ({albums.length})
            </h3>
            <p className="text-[11px] text-white/60">
              Seus álbuns ficam salvos automaticamente por {ALBUM_RETENTION_DAYS} dias. Excluir um álbum não altera seus créditos.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onStartNewAlbum}
          disabled={startingDisabled}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-white/90"
        >
          <Plus size={13} />
          Novo álbum
        </button>
      </div>

      {loadError && !loading && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
          <span>Não foi possível atualizar seus álbuns. Nenhum álbum foi apagado por esta consulta.</span>
          {onRetry && <button type="button" className="min-h-11 rounded-lg border border-white/20 px-3 font-medium" onClick={onRetry}>Tentar novamente</button>}
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-white/65">
          <LoaderCircle size={15} className="animate-spin" />
          Carregando seus álbuns salvos…
        </div>
      ) : albums.length === 0 && !loadError ? (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
          <ImageIcon size={22} className="text-white/35" />
          <p className="text-xs font-medium text-white/75">Nenhum álbum salvo ainda.</p>
          <p className="max-w-sm text-[11px] text-white/50">
            Assim que você gerar seu primeiro álbum, ele aparecerá automaticamente aqui por {ALBUM_RETENTION_DAYS} dias para visualizar ou baixar quando quiser.
          </p>
        </div>
      ) : albums.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((album) => {
            const processing = ['creating', 'queued', 'processing'].includes(album.status);
            const isViewing = activeViewingAlbumId === album.id;
            const isDownloading = downloadingAlbumId === album.id;
            const isDeleting = deletingAlbumId === album.id;
            const daysLeft = getAlbumDaysRemaining(album);
            const isConfirming = confirmDeleteId === album.id;

            return (
              <article
                key={album.id}
                data-testid={`saved-album-card-${album.id}`}
                className={`flex flex-col overflow-hidden rounded-xl border transition-colors ${
                  isViewing
                    ? 'border-white/40 bg-white/[0.08]'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/50">
                  {album.thumbnailUrl ? (
                    <img
                      src={album.thumbnailUrl}
                      alt={album.productName}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/30">
                      <ImageIcon size={26} />
                    </div>
                  )}
                  <span
                    className={`absolute left-2.5 top-2.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(album.status)}`}
                  >
                    {getAlbumStatusLabel(album.status)}
                    {album.status !== 'preview' && (album.isPaid || album.images.every((i) => !i.watermarked))
                      ? ' · Pago'
                      : ''}
                  </span>
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-medium text-white/90">
                    {album.imageCount} {album.imageCount === 1 ? 'foto' : 'fotos'}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div>
                    <strong className="block truncate text-xs font-semibold text-white">
                      {album.productName}
                    </strong>
                    <span className="block truncate text-[11px] text-white/60">
                      {album.title}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-white/55">
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={11} />
                      {formatDatePtBr(album.createdAt)}
                    </span>
                    <span>Expira em {daysLeft}d</span>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
                    <button
                      type="button"
                      onClick={() => onViewAlbum(album)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-black transition-colors hover:bg-white/90"
                    >
                      <Eye size={12} />
                      {isViewing ? 'Visualizando' : 'Visualizar'}
                    </button>
                    <button
                      type="button"
                      disabled={isDownloading || album.images.length === 0 || album.status === 'preview' || (processing && startingDisabled)}
                      onClick={() => onDownloadAlbum(album)}
                      title={
                        processing ? 'Baixar somente fotos já salvas se o lote foi interrompido' : album.status === 'preview'
                          ? 'Libere o álbum para baixar sem marca d’água'
                          : 'Baixar todas as imagens (.ZIP)'
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/10 disabled:opacity-40"
                    >
                      {isDownloading ? (
                        <LoaderCircle size={12} className="animate-spin" />
                      ) : (
                        <Download size={12} />
                      )}
                      {processing ? (startingDisabled ? 'Processando' : 'Fotos salvas') : 'Baixar'}
                    </button>
                    {isConfirming ? (
                      <button
                        type="button"
                        disabled={isDeleting || startingDisabled || processing}
                        data-testid="confirm-delete-album-btn"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeleteAlbum(album);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-400/50 bg-red-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-red-100 hover:bg-red-500/35 disabled:opacity-50"
                      >
                        {isDeleting ? <LoaderCircle size={12} className="animate-spin" /> : 'Confirmar'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isDeleting || startingDisabled || processing}
                        onClick={() => setConfirmDeleteId(album.id)}
                        aria-label={`Excluir álbum ${album.productName}`}
                        title="Excluir álbum (não altera seus créditos)"
                        className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 p-1.5 text-white/70 transition-colors hover:border-red-400/40 hover:bg-red-500/15 hover:text-red-200 disabled:opacity-40"
                      >
                        {isDeleting ? <LoaderCircle size={12} className="animate-spin" /> : <Trash2 size={12} />}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
