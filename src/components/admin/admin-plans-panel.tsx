import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Building2,
  Check,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  getAdminPricingCatalog,
  removeAdminPlan,
  saveAdminPlan,
  saveSingleAlbumPricing,
} from '@/lib/billing/plans-store.functions';
import type {
  DynamicPlanSpec,
  DynamicPricingCatalog,
  PlanBillingType,
  PlanVisibilityStatus,
} from '@/lib/billing/plans-store.server';

function makeBlankPlan(preset: 'standard' | 'enterprise'): DynamicPlanSpec {
  if (preset === 'enterprise') {
    return {
      id: `enterprise-${Date.now().toString(36).slice(-4)}`,
      name: 'Enterprise',
      studioName: 'Enterprise Dedicado',
      tagline: 'Operação sob medida para grandes marcas, redes de lojas e agências com SLA dedicado.',
      billingType: 'custom_enterprise',
      monthlyPriceBrl: 1497,
      annualPriceBrl: 1197,
      customPriceLabel: 'Sob consulta',
      tokensLimit: 30_000_000,
      approxPhotos: 600,
      creditsIncluded: 80,
      approxAlbumVideos: 40,
      approxInfluencerVideos: 25,
      highlighted: false,
      status: 'active',
      badge: 'Enterprise',
      ctaLabel: 'Falar com vendas',
      ctaUrl: 'https://wa.me/5511999999999?text=Quero%20um%20plano%20Enterprise%20Clauthor',
      features: [
        'Volume sob medida de fotos de estúdio sem marca d’água',
        'Gerente de conta dedicado, SLA prioritário e onboarding guiado',
        'Múltiplos usuários, marcas e álbuns privados personalizados',
        'Faturamento corporativo (boleto, Pix ou nota fiscal PJ)',
      ],
      studioFeatures: [
        'Volume sob medida de fotos e vídeos de estúdio',
        'Álbuns exclusivos criados para a identidade da marca',
        'Atendimento dedicado e fila prioritária',
      ],
      sortOrder: 90,
    };
  }
  return {
    id: `plano-${Date.now().toString(36).slice(-4)}`,
    name: 'Novo Plano',
    studioName: 'Novo Plano',
    tagline: 'Descrição curta do que este plano entrega.',
    billingType: 'subscription',
    monthlyPriceBrl: 147,
    annualPriceBrl: 117,
    tokensLimit: 2_000_000,
    approxPhotos: 40,
    creditsIncluded: 5,
    approxAlbumVideos: 2,
    approxInfluencerVideos: 1,
    highlighted: false,
    status: 'active',
    badge: '',
    ctaLabel: 'Assinar agora',
    features: [
      'Até 40 fotos de estúdio sem marca d’água/mês',
      'Créditos de vídeo incluídos',
      'Suporte prioritário',
    ],
    studioFeatures: [],
    sortOrder: 50,
  };
}

export function AdminPlansPanel() {
  const fetchCatalog = useServerFn(getAdminPricingCatalog);
  const savePlanFn = useServerFn(saveAdminPlan);
  const removePlanFn = useServerFn(removeAdminPlan);
  const saveAlbumFn = useServerFn(saveSingleAlbumPricing);

  const [catalog, setCatalog] = useState<DynamicPricingCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Single-album editor state
  const [albumPrice, setAlbumPrice] = useState('50');
  const [albumPosts, setAlbumPosts] = useState('15');
  const [albumInstallments, setAlbumInstallments] = useState('5');

  // Plan modal / inline editor state
  const [editingPlan, setEditingPlan] = useState<DynamicPlanSpec | null>(null);
  const [featuresText, setFeaturesText] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCatalog();
      if (res.ok) {
        setCatalog(res.catalog);
        setAlbumPrice(String(res.catalog.singleAlbumOffer.priceBrl));
        setAlbumPosts(String(res.catalog.singleAlbumOffer.postsCount));
        setAlbumInstallments(String(res.catalog.singleAlbumOffer.installmentsCount));
      } else {
        setError(res.error);
      }
    } catch {
      setError('Não foi possível carregar o catálogo de planos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openEditor = (plan: DynamicPlanSpec) => {
    setEditingPlan({ ...plan });
    setFeaturesText(plan.features.join('\n'));
    setFeedback(null);
    setError(null);
  };

  const handleSaveSingleAlbum = async () => {
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await saveAlbumFn({
        data: {
          priceBrl: Math.max(1, Number(albumPrice) || 50),
          postsCount: Math.max(1, Math.round(Number(albumPosts) || 15)),
          installmentsCount: Math.max(1, Math.min(12, Math.round(Number(albumInstallments) || 5))),
        },
      });
      if (res.ok) {
        setCatalog(res.catalog);
        setFeedback('Preço do álbum avulso atualizado e sincronizado com o site e checkout!');
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao salvar preço do álbum avulso.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePlan = async () => {
    if (!editingPlan) return;
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const features = featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await savePlanFn({
        data: {
          id: editingPlan.id,
          name: editingPlan.name,
          studioName: editingPlan.studioName || editingPlan.name,
          tagline: editingPlan.tagline,
          billingType: editingPlan.billingType,
          monthlyPriceBrl: Number(editingPlan.monthlyPriceBrl) || 0,
          annualPriceBrl: Number(editingPlan.annualPriceBrl) || 0,
          customPriceLabel: editingPlan.customPriceLabel?.trim() || undefined,
          tokensLimit: Math.round(Number(editingPlan.tokensLimit) || 0),
          approxPhotos: Math.round(Number(editingPlan.approxPhotos) || 0),
          creditsIncluded: Math.round(Number(editingPlan.creditsIncluded) || 0),
          approxAlbumVideos: Math.round(Number(editingPlan.approxAlbumVideos) || 0),
          approxInfluencerVideos: Math.round(Number(editingPlan.approxInfluencerVideos) || 0),
          highlighted: Boolean(editingPlan.highlighted),
          status: editingPlan.status,
          badge: editingPlan.badge?.trim() || undefined,
          ctaLabel: editingPlan.ctaLabel?.trim() || undefined,
          ctaUrl: editingPlan.ctaUrl?.trim() || undefined,
          stripeMonthlyPriceId: editingPlan.stripeMonthlyPriceId?.trim() || undefined,
          stripeAnnualPriceId: editingPlan.stripeAnnualPriceId?.trim() || undefined,
          features: features.length > 0 ? features : ['Acesso completo à plataforma Clauthor'],
          studioFeatures: features.length > 0 ? features : ['Acesso completo ao Estúdio Clauthor'],
          sortOrder: Number(editingPlan.sortOrder) || 50,
        },
      });
      if (res.ok) {
        setCatalog(res.catalog);
        setEditingPlan(null);
        setFeedback(`Plano "${editingPlan.name}" salvo e sincronizado com o site e Admin!`);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao salvar o plano. Verifique os campos obrigatórios.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlan = async (plan: DynamicPlanSpec) => {
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await removePlanFn({ data: { planId: plan.id } });
      if (res.ok) {
        setCatalog(res.catalog);
        setFeedback(
          plan.isBuiltIn
            ? `Plano "${plan.name}" ocultado do site.`
            : `Plano "${plan.name}" removido.`,
        );
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao remover plano.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ds-card" style={{ padding: 20, marginBottom: 18 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Tag size={16} /> Planos, Preços &amp; Enterprise (Sincronizado em tempo real)
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-3)' }}>
            Qualquer preço ou plano criado aqui atualiza automaticamente o site, o checkout e o faturamento do Admin.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw size={12} /> Atualizar
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={() => openEditor(makeBlankPlan('enterprise'))}
          >
            <Building2 size={12} /> + Criar Enterprise
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => openEditor(makeBlankPlan('standard'))}
          >
            <Plus size={12} /> Novo Plano
          </button>
        </div>
      </div>

      {feedback && (
        <div
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: '#047857',
            fontSize: 12.5,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Check size={14} /> {feedback}
        </div>
      )}

      {error && (
        <div
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#b91c1c',
            fontSize: 12.5,
          }}
        >
          {error}
        </div>
      )}

      {/* Single Album Offer Live Pricing */}
      <div
        style={{
          padding: 14,
          borderRadius: 12,
          border: '1px solid var(--border-1)',
          background: 'var(--bg-2)',
          marginBottom: 16,
        }}
      >
        <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={14} /> Álbum Avulso (Mercado Pago Pix + Cartão)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
            Preço à vista (R$)
            <input
              type="number"
              min={1}
              step="1"
              className="ds-input"
              style={{ width: 120 }}
              value={albumPrice}
              onChange={(e) => setAlbumPrice(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
            Qtd. de fotos/postagens
            <input
              type="number"
              min={1}
              max={200}
              className="ds-input"
              style={{ width: 140 }}
              value={albumPosts}
              onChange={(e) => setAlbumPosts(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
            Máx. parcelas cartão
            <input
              type="number"
              min={1}
              max={12}
              className="ds-input"
              style={{ width: 130 }}
              value={albumInstallments}
              onChange={(e) => setAlbumInstallments(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            disabled={saving}
            onClick={() => void handleSaveSingleAlbum()}
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Salvar álbum avulso
          </button>
        </div>
      </div>

      {/* Plans Grid */}
      {loading && !catalog ? (
        <div style={{ padding: 20, textAlign: 'center', fontSize: 12.5, color: 'var(--text-3)' }}>
          Carregando planos...
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 12,
          }}
        >
          {(catalog?.plans ?? []).map((plan) => (
            <div
              key={plan.id}
              style={{
                borderRadius: 14,
                border: plan.highlighted ? '1.5px solid #111111' : '1px solid var(--border-1)',
                padding: 14,
                background: 'var(--bg-1)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
                opacity: plan.status === 'hidden' ? 0.55 : 1,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: 14 }}>{plan.name}</strong>
                  <span
                    className={`ds-badge ${
                      plan.status === 'active'
                        ? 'ds-badge-success'
                        : plan.status === 'coming_soon'
                          ? 'ds-badge-warn'
                          : ''
                    }`}
                  >
                    {plan.status === 'active'
                      ? 'Ativo'
                      : plan.status === 'coming_soon'
                        ? 'Em breve'
                        : 'Oculto'}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
                  ID: <code>{plan.id}</code> ·{' '}
                  {plan.billingType === 'custom_enterprise'
                    ? 'Enterprise'
                    : plan.billingType === 'one_time'
                      ? 'Avulso'
                      : 'Assinatura'}
                </div>
                <div style={{ marginTop: 10, fontSize: 18, fontWeight: 700 }}>
                  {plan.customPriceLabel
                    ? plan.customPriceLabel
                    : `R$ ${plan.monthlyPriceBrl.toLocaleString('pt-BR')}/mês`}
                </div>
                {!plan.customPriceLabel && plan.annualPriceBrl > 0 && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                    Anual: R$ {plan.annualPriceBrl.toLocaleString('pt-BR')}/mês
                  </div>
                )}
                <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-2)' }}>
                  {plan.approxPhotos} fotos · {(plan.tokensLimit / 1_000_000).toFixed(1)}M tokens ·{' '}
                  {plan.creditsIncluded} créd. vídeo
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => openEditor(plan)}
                >
                  <Edit3 size={12} /> Editar
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleDeletePlan(plan)}
                  title={plan.isBuiltIn ? 'Ocultar plano' : 'Excluir plano'}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inline Editor Drawer/Form */}
      {editingPlan && (
        <div
          style={{
            marginTop: 18,
            padding: 18,
            borderRadius: 16,
            border: '1.5px solid #111111',
            background: 'var(--bg-2)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <strong style={{ fontSize: 15 }}>
              Editando plano: {editingPlan.name || editingPlan.id}
            </strong>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => setEditingPlan(null)}
            >
              <X size={13} /> Fechar
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 10,
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              ID / Slug (único)
              <input
                className="ds-input"
                value={editingPlan.id}
                disabled={Boolean(editingPlan.isBuiltIn)}
                onChange={(e) => setEditingPlan({ ...editingPlan, id: e.target.value })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Nome do plano
              <input
                className="ds-input"
                value={editingPlan.name}
                onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Tipo de cobrança
              <select
                className="ds-select"
                value={editingPlan.billingType}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, billingType: e.target.value as PlanBillingType })
                }
              >
                <option value="subscription">Assinatura recorrente</option>
                <option value="one_time">Pagamento único</option>
                <option value="custom_enterprise">Enterprise / Sob consulta</option>
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Visibilidade no site
              <select
                className="ds-select"
                value={editingPlan.status}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, status: e.target.value as PlanVisibilityStatus })
                }
              >
                <option value="active">Ativo</option>
                <option value="coming_soon">Em breve</option>
                <option value="hidden">Oculto</option>
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Preço mensal (R$)
              <input
                type="number"
                min={0}
                className="ds-input"
                value={editingPlan.monthlyPriceBrl}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, monthlyPriceBrl: Number(e.target.value) || 0 })
                }
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Preço anual / mês (R$)
              <input
                type="number"
                min={0}
                className="ds-input"
                value={editingPlan.annualPriceBrl}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, annualPriceBrl: Number(e.target.value) || 0 })
                }
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Texto de preço customizado (opcional, ex.: Sob consulta)
              <input
                className="ds-input"
                placeholder="Deixe vazio para mostrar R$"
                value={editingPlan.customPriceLabel ?? ''}
                onChange={(e) => setEditingPlan({ ...editingPlan, customPriceLabel: e.target.value })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Fotos incluídas
              <input
                type="number"
                min={0}
                className="ds-input"
                value={editingPlan.approxPhotos}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, approxPhotos: Number(e.target.value) || 0 })
                }
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Limite de tokens
              <input
                type="number"
                min={0}
                step={50000}
                className="ds-input"
                value={editingPlan.tokensLimit}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, tokensLimit: Number(e.target.value) || 0 })
                }
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Créditos de vídeo
              <input
                type="number"
                min={0}
                className="ds-input"
                value={editingPlan.creditsIncluded}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, creditsIncluded: Number(e.target.value) || 0 })
                }
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Texto do botão (CTA)
              <input
                className="ds-input"
                placeholder="Ex.: Começar agora / Falar com vendas"
                value={editingPlan.ctaLabel ?? ''}
                onChange={(e) => setEditingPlan({ ...editingPlan, ctaLabel: e.target.value })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Link externo (opcional, ex.: WhatsApp Enterprise)
              <input
                className="ds-input"
                placeholder="https://wa.me/..."
                value={editingPlan.ctaUrl ?? ''}
                onChange={(e) => setEditingPlan({ ...editingPlan, ctaUrl: e.target.value })}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Stripe Price ID Mensal (opcional)
              <input
                className="ds-input"
                placeholder="price_..."
                value={editingPlan.stripeMonthlyPriceId ?? ''}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, stripeMonthlyPriceId: e.target.value })
                }
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
              Stripe Price ID Anual (opcional)
              <input
                className="ds-input"
                placeholder="price_..."
                value={editingPlan.stripeAnnualPriceId ?? ''}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, stripeAnnualPriceId: e.target.value })
                }
              />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, marginTop: 10 }}>
            Subtítulo / Descrição curta
            <input
              className="ds-input"
              value={editingPlan.tagline}
              onChange={(e) => setEditingPlan({ ...editingPlan, tagline: e.target.value })}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, marginTop: 10 }}>
            Benefícios incluídos (1 por linha)
            <textarea
              className="ds-input"
              rows={4}
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
            />
          </label>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              marginTop: 14,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(editingPlan.highlighted)}
                onChange={(e) => setEditingPlan({ ...editingPlan, highlighted: e.target.checked })}
              />
              Destacar como plano recomendado
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setEditingPlan(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={saving}
                onClick={() => void handleSavePlan()}
              >
                {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Salvar e publicar no site
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
