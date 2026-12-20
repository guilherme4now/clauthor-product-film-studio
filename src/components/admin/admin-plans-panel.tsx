import { ALBUM_TEST_EMAILS } from '@/lib/billing/album-test-pricing';
import { TOKEN_PACKS, VIDEO_CREDIT_PACKS } from '@/lib/billing/token-packs';
import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Building2,
  Check,
  CreditCard,
  Edit3,
  Layers,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  getAdminPricingCatalog,
  removeAdminEcosystemAddon,
  removeAdminPlan,
  saveAdminEcosystemAddon,
  saveAdminPaymentConfig,
  saveAdminPlan,
  saveSingleAlbumPricing,
  saveAdminTestAndPackPrices,
} from '@/lib/billing/plans-store.functions';
import type {
  DynamicEcosystemAddon,
  DynamicPaymentConfig,
  DynamicPlanSpec,
  DynamicPricingCatalog,
  PaymentGatewayId,
  PaymentMethodOption,
  PlanBillingType,
  PlanVisibilityStatus,
} from '@/lib/billing/plans-store.server';

function makeBlankAddon(): DynamicEcosystemAddon {
  return {
    id: `modulo-${Date.now().toString(36).slice(-4)}`,
    label: 'Novo Módulo / Add-on (Mensal)',
    description: 'Descreva o que o cliente libera ao contratar este módulo.',
    priceBrl: 49,
    tokens: 250_000,
    credits: 0,
    billingCycle: 'monthly',
    active: true,
    badge: '',
    paymentGateway: 'mercado_pago',
    allowedMethods: ['pix', 'card'],
    sortOrder: 60,
  };
}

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
      ctaUrl: '',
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
  const saveAddonFn = useServerFn(saveAdminEcosystemAddon);
  const removeAddonFn = useServerFn(removeAdminEcosystemAddon);
  const savePaymentCfgFn = useServerFn(saveAdminPaymentConfig);
  const saveAlbumFn = useServerFn(saveSingleAlbumPricing);
  const saveTestAndPacksFn = useServerFn(saveAdminTestAndPackPrices);

  const [catalog, setCatalog] = useState<DynamicPricingCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Payment gateway config state
  const [paymentCfg, setPaymentCfg] = useState<DynamicPaymentConfig>({
    officialGateway: 'mercado_pago',
    pixEnabled: true,
    cardEnabled: true,
    subscriptionEnabled: true,
    stripeFallbackEnabled: false,
    statementDescriptor: 'CLAUTHOR',
  });

  // Single-album editor state
  const [albumPrice, setAlbumPrice] = useState('50');
  const [albumPosts, setAlbumPosts] = useState('15');
  const [albumInstallments, setAlbumInstallments] = useState('5');
  const [testEnabled, setTestEnabled] = useState(true);
  const [testPrice, setTestPrice] = useState('1');
  const [packPrices, setPackPrices] = useState<Record<string, string>>({});

  // Plan modal / inline editor state
  const [editingPlan, setEditingPlan] = useState<DynamicPlanSpec | null>(null);
  const [featuresText, setFeaturesText] = useState('');

  // Ecosystem add-on editor state
  const [editingAddon, setEditingAddon] = useState<DynamicEcosystemAddon | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCatalog();
      if (res.ok) {
        setCatalog(res.catalog);
        setPaymentCfg(res.catalog.paymentConfig);
        setAlbumPrice(String(res.catalog.singleAlbumOffer.priceBrl));
        setAlbumPosts(String(res.catalog.singleAlbumOffer.postsCount));
        setAlbumInstallments(String(res.catalog.singleAlbumOffer.installmentsCount));
        setTestEnabled(res.catalog.albumTestPricing.enabled);
        setTestPrice(String(res.catalog.albumTestPricing.priceBrl));
        setPackPrices(Object.fromEntries(Object.entries(res.catalog.packPrices).map(([id, amount]) => [id, String(amount)])));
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
    setEditingAddon(null);
    setEditingPlan({
      ...plan,
      paymentGateway: plan.paymentGateway ?? 'mercado_pago',
      allowedMethods: plan.allowedMethods?.length ? plan.allowedMethods : ['pix', 'card'],
    });
    setFeaturesText(plan.features.join('\n'));
    setFeedback(null);
    setError(null);
  };

  const openAddonEditor = (addon: DynamicEcosystemAddon) => {
    setEditingPlan(null);
    setEditingAddon({
      ...addon,
      allowedMethods: addon.allowedMethods?.length ? [...addon.allowedMethods] : ['pix', 'card'],
    });
    setFeedback(null);
    setError(null);
  };

  const handleSavePaymentConfig = async () => {
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await savePaymentCfgFn({ data: paymentCfg });
      if (res.ok) {
        setCatalog(res.catalog);
        setPaymentCfg(res.catalog.paymentConfig);
        setFeedback('Configuração oficial de pagamentos (Mercado Pago) salva e aplicada ao checkout!');
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao salvar configuração de meio de pagamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAddon = async () => {
    if (!editingAddon) return;
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const methods: PaymentMethodOption[] =
        editingAddon.allowedMethods.length > 0 ? editingAddon.allowedMethods : ['pix', 'card'];
      const res = await saveAddonFn({
        data: {
          id: editingAddon.id,
          label: editingAddon.label,
          description: editingAddon.description || editingAddon.label,
          priceBrl: Math.max(1, Number(editingAddon.priceBrl) || 49),
          tokens: Math.max(0, Math.round(Number(editingAddon.tokens) || 0)),
          credits: Math.max(0, Math.round(Number(editingAddon.credits) || 0)),
          billingCycle: editingAddon.billingCycle,
          active: editingAddon.active,
          badge: editingAddon.badge?.trim() || undefined,
          paymentGateway: editingAddon.paymentGateway,
          allowedMethods: methods,
          sortOrder: Number(editingAddon.sortOrder) || 50,
        },
      });
      if (res.ok) {
        setCatalog(res.catalog);
        setEditingAddon(null);
        setFeedback(`Módulo "${editingAddon.label}" salvo! Novo preço R$ ${editingAddon.priceBrl} já está ativo no checkout Mercado Pago.`);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao salvar módulo/add-on. Verifique os campos obrigatórios.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAddon = async (addon: DynamicEcosystemAddon) => {
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await removeAddonFn({ data: { addonId: addon.id } });
      if (res.ok) {
        setCatalog(res.catalog);
        setFeedback(
          addon.isBuiltIn
            ? `Módulo "${addon.label}" pausado (não aparecerá para novas vendas).`
            : `Módulo "${addon.label}" removido.`,
        );
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao remover módulo.');
    } finally {
      setSaving(false);
    }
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

  const handleSaveTestAndPacks = async () => {
    setError(null); setFeedback(null);
    const price = Number(testPrice);
    const values = Object.fromEntries(Object.entries(packPrices).map(([id, value]) => [id, Number(value)]));
    if (!Number.isFinite(price) || price < 1 || price > 50_000 || [...TOKEN_PACKS, ...VIDEO_CREDIT_PACKS].some(p => !Number.isFinite(values[p.id]) || values[p.id] < 1 || values[p.id] > 500_000)) { setError('Informe valores válidos a partir de R$ 1.'); return; }
    setSaving(true);
    try {
      const res = await saveTestAndPacksFn({ data: { albumTestPricing: { enabled: testEnabled, priceBrl: price }, packPrices: values } });
      if (res.ok) { setCatalog(res.catalog); setFeedback('Preços salvos. O checkout usa os novos valores nas próximas compras.'); }
      else setError(res.error);
    } catch { setError('Não foi possível salvar os preços.'); }
    finally { setSaving(false); }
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
          paymentGateway: editingPlan.paymentGateway ?? 'mercado_pago',
          allowedMethods: editingPlan.allowedMethods?.length ? editingPlan.allowedMethods : ['pix', 'card'],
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
        setFeedback(`Plano "${editingPlan.name}" salvo e sincronizado com o site e checkout Mercado Pago!`);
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

      {/* Official Payment Gateway Configuration (Mercado Pago) */}
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          border: '1.5px solid rgba(0, 158, 227, 0.35)',
          background: 'linear-gradient(135deg, rgba(0, 158, 227, 0.06), rgba(16, 185, 129, 0.04))',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
              <ShieldCheck size={15} style={{ color: '#009ee3' }} />
              Meio de Pagamento Oficial
              <span
                className="ds-badge ds-badge-success"
                style={{ fontSize: 10.5, fontWeight: 700 }}
              >
                {paymentCfg.officialGateway === 'mercado_pago' ? 'Mercado Pago · Oficial' : 'Stripe'}
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 11.5, color: 'var(--text-3)' }}>
              Todos os planos, sites, CRM, ERP e pacotes usam o gateway oficial abaixo. O Access Token fica protegido em <strong>Admin → APIs → Mercado Pago</strong>.
            </p>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            disabled={saving}
            onClick={() => void handleSavePaymentConfig()}
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Salvar meios de pagamento
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: 10,
            alignItems: 'end',
          }}
        >
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
            Gateway Oficial
            <select
              className="ds-select"
              value={paymentCfg.officialGateway}
              onChange={(e) =>
                setPaymentCfg({
                  ...paymentCfg,
                  officialGateway: e.target.value as PaymentGatewayId,
                })
              }
            >
              <option value="mercado_pago">Mercado Pago (Oficial — Brasil)</option>
              <option value="stripe">Stripe (Internacional)</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
            Nome na fatura do cartão
            <input
              className="ds-input"
              maxLength={16}
              value={paymentCfg.statementDescriptor}
              onChange={(e) =>
                setPaymentCfg({
                  ...paymentCfg,
                  statementDescriptor: e.target.value.toUpperCase(),
                })
              }
            />
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 12,
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid var(--border-1)',
              background: 'var(--bg-1)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={paymentCfg.pixEnabled}
              onChange={(e) => setPaymentCfg({ ...paymentCfg, pixEnabled: e.target.checked })}
            />
            <QrCode size={13} style={{ color: '#059669' }} />
            <span>Pix instantâneo</span>
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 12,
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid var(--border-1)',
              background: 'var(--bg-1)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={paymentCfg.cardEnabled}
              onChange={(e) => setPaymentCfg({ ...paymentCfg, cardEnabled: e.target.checked })}
            />
            <CreditCard size={13} style={{ color: '#009ee3' }} />
            <span>Cartão (Checkout Pro)</span>
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 12,
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid var(--border-1)',
              background: 'var(--bg-1)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={paymentCfg.subscriptionEnabled}
              onChange={(e) =>
                setPaymentCfg({ ...paymentCfg, subscriptionEnabled: e.target.checked })
              }
            />
            <span>Assinatura recorrente</span>
          </label>
        </div>
      </div>

      {/* Ecosystem Add-ons (Site Publicação, CRM, Prospecção, ERP, Combo) */}
      <div
        style={{
          padding: 16,
          borderRadius: 14,
          border: '1px solid var(--border-1)',
          background: 'var(--bg-2)',
          marginBottom: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Layers size={15} /> Planos Brand Launch, Site, CRM &amp; ERP (Add-ons)
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 11.5, color: 'var(--text-3)' }}>
              Altere o preço de publicação do site, CRM, Prospecção WhatsApp, ERP ou Combo. O novo valor vale na hora no chat e no Mercado Pago.
            </p>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => openAddonEditor(makeBlankAddon())}
          >
            <Plus size={12} /> + Novo módulo / add-on
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 10,
          }}
        >
          {(catalog?.ecosystemAddons ?? []).map((addon) => (
            <div
              key={addon.id}
              style={{
                borderRadius: 12,
                border: '1px solid var(--border-1)',
                padding: 12,
                background: 'var(--bg-1)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                opacity: addon.active ? 1 : 0.55,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: 13, lineHeight: 1.3 }}>{addon.label}</strong>
                  <span className={`ds-badge ${addon.active ? 'ds-badge-success' : ''}`}>
                    {addon.active ? 'Ativo' : 'Pausado'}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
                  ID: <code>{addon.id}</code>
                </div>
                <div style={{ marginTop: 8, fontSize: 17, fontWeight: 700 }}>
                  R$ {addon.priceBrl.toLocaleString('pt-BR')}
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-3)' }}>
                    {addon.billingCycle === 'monthly' ? '/mês' : ' único'}
                  </span>
                </div>
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-2)' }}>
                  {addon.paymentGateway === 'mercado_pago' ? 'Mercado Pago' : 'Stripe'} ·{' '}
                  {addon.allowedMethods.map((m) => (m === 'pix' ? 'Pix' : 'Cartão')).join(' + ')}
                </div>
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-3)' }}>
                  +{(addon.tokens / 1000).toLocaleString('pt-BR')}k tokens
                  {addon.credits > 0 ? ` · +${addon.credits} vídeos` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => openAddonEditor(addon)}
                >
                  <Edit3 size={12} /> Editar preço
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleDeleteAddon(addon)}
                  title={addon.isBuiltIn ? 'Pausar módulo' : 'Excluir módulo'}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Inline Editor for Ecosystem Add-on */}
        {editingAddon && (
          <div
            style={{
              marginTop: 14,
              padding: 16,
              borderRadius: 14,
              border: '1.5px solid #111111',
              background: 'var(--bg-1)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <strong style={{ fontSize: 14 }}>
                Editando módulo: {editingAddon.label || editingAddon.id}
              </strong>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setEditingAddon(null)}
              >
                <X size={13} /> Fechar
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 10,
              }}
            >
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                ID do módulo (slug)
                <input
                  className="ds-input"
                  value={editingAddon.id}
                  disabled={Boolean(editingAddon.isBuiltIn)}
                  onChange={(e) => setEditingAddon({ ...editingAddon, id: e.target.value })}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Nome exibido ao cliente
                <input
                  className="ds-input"
                  value={editingAddon.label}
                  onChange={(e) => setEditingAddon({ ...editingAddon, label: e.target.value })}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Preço (R$)
                <input
                  type="number"
                  min={1}
                  step="1"
                  className="ds-input"
                  value={editingAddon.priceBrl}
                  onChange={(e) =>
                    setEditingAddon({ ...editingAddon, priceBrl: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Ciclo de cobrança
                <select
                  className="ds-select"
                  value={editingAddon.billingCycle}
                  onChange={(e) =>
                    setEditingAddon({
                      ...editingAddon,
                      billingCycle: e.target.value as 'monthly' | 'one_time',
                    })
                  }
                >
                  <option value="monthly">Mensal</option>
                  <option value="one_time">Pagamento único</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Gateway de pagamento
                <select
                  className="ds-select"
                  value={editingAddon.paymentGateway}
                  onChange={(e) =>
                    setEditingAddon({
                      ...editingAddon,
                      paymentGateway: e.target.value as PaymentGatewayId,
                    })
                  }
                >
                  <option value="mercado_pago">Mercado Pago (Oficial)</option>
                  <option value="stripe">Stripe</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Tokens bônus incluídos
                <input
                  type="number"
                  min={0}
                  step={50000}
                  className="ds-input"
                  value={editingAddon.tokens}
                  onChange={(e) =>
                    setEditingAddon({ ...editingAddon, tokens: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Créditos de vídeo bônus
                <input
                  type="number"
                  min={0}
                  className="ds-input"
                  value={editingAddon.credits}
                  onChange={(e) =>
                    setEditingAddon({ ...editingAddon, credits: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                Selo / Badge (opcional)
                <input
                  className="ds-input"
                  placeholder="Ex.: Mais vendido"
                  value={editingAddon.badge ?? ''}
                  onChange={(e) => setEditingAddon({ ...editingAddon, badge: e.target.value })}
                />
              </label>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, marginTop: 10 }}>
              Descrição curta
              <input
                className="ds-input"
                value={editingAddon.description}
                onChange={(e) => setEditingAddon({ ...editingAddon, description: e.target.value })}
              />
            </label>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginTop: 12,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editingAddon.allowedMethods.includes('pix')}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? Array.from(new Set([...editingAddon.allowedMethods, 'pix' as const]))
                        : editingAddon.allowedMethods.filter((m) => m !== 'pix');
                      setEditingAddon({
                        ...editingAddon,
                        allowedMethods: next.length ? next : ['card'],
                      });
                    }}
                  />
                  Aceitar Pix
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editingAddon.allowedMethods.includes('card')}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? Array.from(new Set([...editingAddon.allowedMethods, 'card' as const]))
                        : editingAddon.allowedMethods.filter((m) => m !== 'card');
                      setEditingAddon({
                        ...editingAddon,
                        allowedMethods: next.length ? next : ['pix'],
                      });
                    }}
                  />
                  Aceitar Cartão
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editingAddon.active}
                    onChange={(e) => setEditingAddon({ ...editingAddon, active: e.target.checked })}
                  />
                  Módulo ativo para venda
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => setEditingAddon(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={saving}
                  onClick={() => void handleSaveAddon()}
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Salvar módulo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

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
            disabled={saving || loading || !catalog}
            onClick={() => void handleSaveSingleAlbum()}
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Salvar álbum avulso
          </button>
        </div>
      </div>

      {catalog && <section className="ds-card" style={{ padding: 16, marginBottom: 16 }}>
        <strong>Modo de teste · contas de teste</strong>
        <p style={{ fontSize: 12, color: 'var(--text-3)' }}>Somente os e-mails de teste confirmados recebem este preço: {ALBUM_TEST_EMAILS.join(', ')}. Demo1, demo2 e demo3 seguem as permissões dos clientes comuns. Não altera o valor público nem pagamentos anteriores. Pix real; cartão à vista.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, margin: '10px 0 18px' }}>
          <label><input type="checkbox" checked={testEnabled} onChange={e => setTestEnabled(e.target.checked)} /> Ativar preço de teste</label>
          <label>Preço de teste (R$) <input className="ds-input" type="number" min={1} max={50000} step="0.01" value={testPrice} onChange={e => setTestPrice(e.target.value)} style={{ width: 110 }} /></label>
        </div>
        <strong>Preços dos pacotes extras (Mercado Pago)</strong>
        <p style={{ fontSize: 12, color: 'var(--text-3)' }}>Os preços não liberam recursos marcados como em breve. Quantidades e créditos dos pacotes existentes continuam preservados.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, margin: '10px 0' }}>
          {[...TOKEN_PACKS, ...VIDEO_CREDIT_PACKS].map(pack => <label key={pack.id} style={{ display: 'grid', gap: 4, fontSize: 12 }}>{pack.label} (R$)
            <input className="ds-input" type="number" min={1} max={500000} step="0.01" value={packPrices[pack.id] ?? ''} onChange={e => setPackPrices(previous => ({ ...previous, [pack.id]: e.target.value }))} />
          </label>)}
        </div>
        <button type="button" className="ds-btn ds-btn-primary" disabled={saving || loading} onClick={() => void handleSaveTestAndPacks()}>Salvar preço de teste e pacotes</button>
      </section>}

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
              Meio de pagamento do plano
              <select
                className="ds-select"
                value={editingPlan.paymentGateway ?? 'mercado_pago'}
                onChange={(e) =>
                  setEditingPlan({
                    ...editingPlan,
                    paymentGateway: e.target.value as PaymentGatewayId,
                  })
                }
              >
                <option value="mercado_pago">Mercado Pago (Oficial — Pix / Cartão)</option>
                <option value="stripe">Stripe (Opcional)</option>
              </select>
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
