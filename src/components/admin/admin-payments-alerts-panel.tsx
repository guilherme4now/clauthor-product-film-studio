import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  RefreshCw,
  User,
} from 'lucide-react';
import {
  getAdminPaymentsAndAlerts,
  getAdminMpReconciliation,
  setAdminNotificationStatus,
} from '@/lib/admin/admin-ops.functions';
import { isConfirmedPayment, type reconcileMpPayments } from '@/lib/billing/mercadopago-finance';
import type {
  NormalizedPaymentStatus,
  PaymentLedgerRecord,
} from '@/lib/billing/payments-ledger.server';
import type {
  AdminNotificationItem,
  AdminNotificationStatus,
} from '@/lib/admin/admin-notifications.server';
import type { NfseIssuerConfigStatus } from '@/lib/billing/nfse.server';

const STATUS_LABELS: Record<NormalizedPaymentStatus, { label: string; color: string }> = {
  approved: { label: 'Aprovado', color: '#10b981' },
  pending: { label: 'Pendente', color: '#f59e0b' },
  in_process: { label: 'Em processamento', color: '#3b82f6' },
  rejected: { label: 'Recusado', color: '#ef4444' },
  cancelled: { label: 'Cancelado', color: '#71717a' },
  refunded: { label: 'Estornado', color: '#a855f7' },
};

const CATEGORY_LABELS: Record<string, string> = {
  quota_exceeded: 'Limite de créditos',
  generation_error: 'Erro na geração',
  api_failure: 'Falha de API',
  payment_failure: 'Falha de pagamento',
  processing_error: 'Erro de processamento',
  support_request: 'Suporte',
};

function formatBrl(v?: number): string {
  return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function AdminPaymentsAlertsPanel({
  mode,
  onOpenUser,
}: {
  mode: 'payments' | 'notifications';
  onOpenUser?: (userId: string) => void;
}) {
  const fetchOps = useServerFn(getAdminPaymentsAndAlerts);
  const fetchReconciliation = useServerFn(getAdminMpReconciliation);
  const [report, setReport] = useState<ReturnType<typeof reconcileMpPayments> | null>(null);
  const [reportError, setReportError] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const loadReport = async () => {
    setReport(null); setReportError(''); setReportLoading(true);
    try { const result = await fetchReconciliation(); if (result.ok) setReport(result.report); else setReportError(result.error); }
    catch { setReportError('Consulta ao Mercado Pago indisponível.'); }
    finally { setReportLoading(false); }
  };
  const updateNotif = useServerFn(setAdminNotificationStatus);

  const [ledgerState, setLedgerState] = useState<{complete:boolean;message:string|null} | null>(null);
  const [payments, setPayments] = useState<PaymentLedgerRecord[]>([]);
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);
  const [nfseStatus, setNfseStatus] = useState<NfseIssuerConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | NormalizedPaymentStatus>('all');
  const [notifFilter, setNotifFilter] = useState<'all' | AdminNotificationStatus>('unread');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLedgerState(null);
    setError('');
    try {
      const res = await fetchOps();
      if (!res.ok) {
        setError(res.error);
      } else {
        setPayments(res.payments);
        setLedgerState({complete:res.ledgerComplete,message:res.ledgerMessage});
        setNotifications(res.notifications);
        setNfseStatus(res.nfseStatus);
      }
    } catch {
      setError('Não foi possível carregar os dados financeiros/notificações.');
    } finally {
      setLoading(false);
    }
  }, [fetchOps]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredPayments = useMemo(() => {
    if (statusFilter === 'all') return payments;
    return payments.filter((p) => p.status === statusFilter);
  }, [payments, statusFilter]);

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'all') return notifications;
    return notifications.filter((n) => n.status === notifFilter);
  }, [notifications, notifFilter]);

  const handleNotifStatus = async (id: string, status: AdminNotificationStatus) => {
    try {
      const res = await updateNotif({ data: { id, status } });
      if (res.ok) setNotifications(res.notifications);
    } catch {
      // ignore
    }
  };

  if (mode === 'notifications') {
    const unreadCount = notifications.filter((n) => n.status === 'unread').length;
    return (
      <div className="ds-card" style={{ padding: 18, marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={16} />
            <strong style={{ fontSize: 14 }}>Central de Notificações &amp; Alertas</strong>
            {unreadCount > 0 && (
              <span style={{ borderRadius: 999, background: '#ef4444', color: '#fff', fontSize: 11, fontWeight: 700, padding: '2px 8px' }}>
                {unreadCount} não {unreadCount === 1 ? 'lida' : 'lidas'}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['unread', 'read', 'resolved', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`ds-btn ds-btn-sm ${notifFilter === st ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
                onClick={() => setNotifFilter(st)}
              >
                {st === 'unread' ? 'Não lidas' : st === 'read' ? 'Lidas' : st === 'resolved' ? 'Resolvidas' : 'Todas'}
              </button>
            ))}
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => void loadData()} disabled={loading}>
              <RefreshCw size={12} /> Atualizar
            </button>
          </div>
        </div>

        {error && <p style={{ color: '#ef4444', fontSize: 12, marginTop: 10 }}>{error}</p>}

        {filteredNotifications.length === 0 ? (
          <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 12 }}>
            {loading ? 'Carregando alertas…' : 'Nenhuma notificação nesta categoria.'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
            {filteredNotifications.slice(0, 50).map((n) => (
              <div
                key={n.id}
                style={{
                  borderRadius: 12,
                  border: '1px solid var(--border-1)',
                  background: 'var(--surface-2)',
                  padding: '10px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 220 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                    <AlertTriangle size={13} color={n.severity === 'error' ? '#ef4444' : '#f59e0b'} />
                    <strong>{CATEGORY_LABELS[n.category] ?? n.category}</strong>
                    <span style={{ color: 'var(--text-3)' }}>· {n.feature}</span>
                    {n.errorCode && (
                      <code style={{ fontSize: 10.5, padding: '1px 6px', borderRadius: 6, background: 'var(--surface-1)' }}>
                        {n.errorCode}
                      </code>
                    )}
                    <span style={{ color: 'var(--text-3)' }}>· {new Date(n.createdAt).toLocaleString('pt-BR')}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--text-1)', lineHeight: 1.45 }}>{n.message}</p>
                  {(n.userEmail || n.userId) && (
                    <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                      Usuário: {n.userEmail || n.userId}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {n.userId && onOpenUser && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      onClick={() => onOpenUser(n.userId!)}
                    >
                      <User size={12} /> Abrir perfil
                    </button>
                  )}
                  {n.status === 'unread' && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={() => void handleNotifStatus(n.id, 'read')}
                    >
                      <Check size={12} /> Marcar lida
                    </button>
                  )}
                  {n.status !== 'resolved' && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={() => void handleNotifStatus(n.id, 'resolved')}
                    >
                      <CheckCircle2 size={12} /> Resolver
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Payments Ledger mode
  const approvedTotal = payments
    .filter((p) => isConfirmedPayment(p))
    .reduce((acc, p) => acc + p.amountBrl, 0);

  return (
    <div className="ds-card" style={{ padding: 18, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CreditCard size={16} />
            <strong style={{ fontSize: 14 }}>Pagamentos &amp; Compras (Mercado Pago · Stripe legado)</strong>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-3)' }}>
            Valor bruto aprovado confirmado{ledgerState?.complete === false ? ' (parcial)' : ''}: <strong>{ledgerState && (ledgerState.complete || approvedTotal > 0) ? formatBrl(approvedTotal) : 'A conferir'}</strong> · {payments.filter(p => isConfirmedPayment(p)).length} confirmações · {payments.filter(p => p.status === 'approved' && !isConfirmedPayment(p)).length} a conferir
            {nfseStatus && (
              <>
                {' '}· NFS-e Simples Nacional:{' '}
                <strong style={{ color: nfseStatus.configured ? '#10b981' : '#f59e0b' }}>
                  {nfseStatus.configured ? `Ativa (${nfseStatus.provider})` : 'Aguardando emissor externo'}
                </strong>
              </>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(['all', 'approved', 'pending', 'in_process', 'rejected', 'cancelled', 'refunded'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`ds-btn ds-btn-sm ${statusFilter === st ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? 'Todos' : STATUS_LABELS[st].label}
            </button>
          ))}
          <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw size={12} /> Atualizar
          </button>
        </div>
      </div>

      {error && <p style={{ color: '#ef4444', fontSize: 12, marginTop: 10 }}>{error}</p>}

      {ledgerState?.message && <p role="alert" style={{ color: '#f59e0b', fontSize: 12, marginTop: 10 }}>{ledgerState.message} O histórico exibido é parcial e não representa a receita total.</p>}

      <section style={{ marginTop: 16, padding: 12, border: '1px solid var(--border-1)', borderRadius: 12 }}>
        <strong>Conciliação Mercado Pago · últimos 30 dias</strong>
        <p style={{ fontSize: 12 }}>Consulta somente leitura, por data de criação, até 250 pagamentos da conta. Só valores vinculados por ID ao histórico Clauthor entram nos totais. Não representa saldo bancário disponível.</p>
        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={reportLoading} onClick={() => void loadReport()}>{reportLoading ? 'Consultando…' : 'Conferir no Mercado Pago'}</button>
        {reportError && <p style={{ color: '#ef4444' }}>{reportError}</p>}
        {report && <div style={{ fontSize: 12 }}>
          <p>{report.complete ? 'Consulta concluída' : 'Consulta parcial — revise o período no Mercado Pago'} · {new Date(report.end).toLocaleString('pt-BR')}</p>
          <p>Bruto aprovado: {formatBrl(report.grossCents / 100)} ({report.approved} pagamentos) · Líquido informado: {formatBrl(report.netCents / 100)} ({report.netMissing} sem informação) · Tarifas informadas: {formatBrl(report.feeCents / 100)} ({report.feeMissing} sem informação)</p>
          <p>Estornos informados: {formatBrl(report.refundCents / 100)} ({report.refundMissing} sem informação) · {report.unmatched} pagamentos sem vínculo identificado · {report.details.filter(p => p.difference).length} divergências · {report.missing.length} IDs locais não encontrados na consulta.</p>
          {report.missing.length > 0 && <p>IDs locais não encontrados: {report.missing.join(', ')}</p>}
          <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', fontSize: 12 }}>
            <thead><tr><th>ID Mercado Pago</th><th>Status</th><th>Líquido</th><th>Tarifas</th><th>Estorno</th><th>Liberação informada</th><th>Conferência</th></tr></thead>
            <tbody>{report.details.map(p => <tr key={p.id}><td>{p.id}</td><td>{p.status}</td><td>{p.netCents === null ? '—' : formatBrl(p.netCents / 100)}</td><td>{p.feeCents === null ? '—' : formatBrl(p.feeCents / 100)}</td><td>{p.refundCents === null ? '—' : formatBrl(p.refundCents / 100)}</td><td>{p.releaseDate ? new Date(p.releaseDate).toLocaleDateString('pt-BR') : '—'} · {p.releaseStatus === 'released' ? 'Liberado' : p.releaseStatus === 'pending' ? 'Pendente' : 'Não informado'}</td><td>{p.difference ? 'A conferir' : 'Correspondente'}</td></tr>)}</tbody>
          </table></div>
        </div>}
      </section>

      {filteredPayments.length === 0 ? (
        <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 12 }}>
          {loading ? 'Carregando pagamentos…' : 'Nenhum pagamento encontrado para este filtro.'}
        </p>
      ) : (
        <div style={{ overflowX: 'auto', marginTop: 12 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-1)', color: 'var(--text-3)' }}>
                <th style={{ padding: '8px 6px' }}>Cliente</th>
                <th style={{ padding: '8px 6px' }}>Álbum / ID</th>
                <th style={{ padding: '8px 6px' }}>Valor / Parcelas</th>
                <th style={{ padding: '8px 6px' }}>Forma / Provedor</th>
                <th style={{ padding: '8px 6px' }}>Status</th>
                <th style={{ padding: '8px 6px' }}>Nota Fiscal</th>
                <th style={{ padding: '8px 6px' }}>Data</th>
              </tr>
            </thead>
            <tbody>
              {filteredPayments.map((p) => {
                const st = p.status === 'approved' && !isConfirmedPayment(p) ? { label: 'A conferir', color: '#b45309' } : STATUS_LABELS[p.status] ?? { label: p.status, color: '#71717a' };
                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-1)' }}>
                    <td style={{ padding: '8px 6px' }}>
                      <strong>{p.userName || 'Cliente'}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{p.userEmail || p.userId}</div>
                    </td>
                    <td style={{ padding: '8px 6px' }}>
                      <div>{p.albumTitle || p.albumId || 'Álbum 2K'}</div>
                      <code style={{ fontSize: 10.5, color: 'var(--text-3)' }}>{p.externalId}</code>
                    </td>
                    <td style={{ padding: '8px 6px' }}>
                      <strong>{formatBrl(p.totalPaidBrl ?? p.amountBrl)}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                        {p.installments > 1
                          ? `${p.installments}x${p.installmentAmountBrl ? ` de ${formatBrl(p.installmentAmountBrl)}` : ''}`
                          : 'À vista (1x)'}
                      </div>
                    </td>
                    <td style={{ padding: '8px 6px' }}>
                      <div>{p.paymentMethod}</div>
                      <span style={{ fontSize: 10.5, color: 'var(--text-3)', textTransform: 'uppercase' }}>{p.provider}</span>
                    </td>
                    <td style={{ padding: '8px 6px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          color: '#fff',
                          background: st.color,
                        }}
                      >
                        {st.label}
                      </span>
                      {p.history.length > 0 && (
                        <div style={{ fontSize: 10.5, color: 'var(--text-3)', marginTop: 3 }}>
                          {p.history[p.history.length - 1]?.detail}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '8px 6px', fontSize: 11 }}>
                      {p.fiscal ? (
                        <div>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                            <FileText size={11} /> {p.fiscal.personType.toUpperCase()} · {p.fiscal.cpf || p.fiscal.cnpj}
                          </span>
                          <div style={{ color: 'var(--text-3)' }}>
                            {p.nfseNumber ? `NFS-e #${p.nfseNumber}` : 'Dados salvos (aguardando emissor)'}
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-3)' }}>Não solicitada</span>
                      )}
                    </td>
                    <td style={{ padding: '8px 6px', fontSize: 11, color: 'var(--text-3)' }}>
                      {new Date(p.createdAt).toLocaleString('pt-BR')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

