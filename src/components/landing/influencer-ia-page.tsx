
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clapperboard,
  Eye,
  Palette,
  Play,
  Quote,
  RefreshCw,
  ShieldCheck,
  Aperture,
  SquarePen,
} from 'lucide-react';

const ACCENT = '#d92b43';
const ACCENT_SOFT = '#f16b7d';

/* Prévias verticais 9:16 — correspondentes às referências enviadas.
   Substitua os URLs pelas suas imagens quando desejar. */
const previews = [
  {
    url: 'https://images.pexels.com/photos/38687674/pexels-photo-38687674.jpeg?auto=compress&cs=tinysrgb&h=900&w=506',
    alt: 'Influencer apresentando produtos à beira da piscina — prévia ilustrativa.',
    label: 'Produtos à beira da piscina',
  },
  {
    url: 'https://images.pexels.com/photos/8054325/pexels-photo-8054325.jpeg?auto=compress&cs=tinysrgb&h=900&w=506',
    alt: 'Influencer segurando frasco de skincare — prévia ilustrativa.',
    label: 'Demonstração de produto',
  },
  {
    url: 'https://images.pexels.com/photos/14770374/pexels-photo-14770374.jpeg?auto=compress&cs=tinysrgb&h=900&w=506',
    alt: 'Influencer apresentando creme facial — prévia ilustrativa.',
    label: 'Creme facial Night Skin',
  },
  {
    url: 'https://images.pexels.com/photos/13929493/pexels-photo-13929493.jpeg?auto=compress&cs=tinysrgb&h=900&w=506',
    alt: 'Influencer segurando smartphone para gravação — prévia ilustrativa.',
    label: 'Apresentação com smartphone',
  },
];

const heroPortrait = previews[2]!.url;

const agents = [
  { icon: Eye, name: 'Analista de Produto', text: 'Organiza as informações que você envia e identifica o que falta antes de criar qualquer roteiro.' },
  { icon: Aperture, name: 'Estrategista de Marca', text: 'Sugere público e posicionamento com base no briefing confirmado por você.' },
  { icon: Palette, name: 'Criadora da Influencer', text: 'Monta o perfil visual e a personalidade da influencer a partir das suas escolhas.' },
  { icon: Clapperboard, name: 'Roteirista de Vendas', text: 'Prepara o gancho, a apresentação do produto e a chamada para ação para vídeos curtos.' },
  { icon: ShieldCheck, name: 'Revisora', text: 'Confere se o roteiro e as alegações correspondem aos dados que você forneceu.' },
];

type DemoRole = 'user' | 'agent';
const demoMessages: { role: DemoRole; label: string; text: string }[] = [
  { role: 'user', label: 'Você', text: 'Quero um vídeo vertical de 8 segundos para o TikTok apresentando meu sérum hidratante. Preço R$ 89,90, público mulheres 25 a 40 anos, venda pelo link da bio.' },
  { role: 'agent', label: 'Analista de Produto', text: 'Organizei nome, preço, público e canal. Falta um benefício comprovável. Posso seguir com o que já temos?' },
  { role: 'agent', label: 'Estrategista de Marca', text: 'Sugiro posicionamento de skincare prática para o dia a dia, com tom próximo e direto.' },
  { role: 'agent', label: 'Criadora da Influencer', text: 'Perfil pronto: Luna, 26 anos, aparência natural, fala informal e acolhedora. Personagem fictícia gerada por IA.' },
  { role: 'agent', label: 'Roteirista de Vendas', text: 'Roteiro de 8 segundos com gancho sobre rotina de pele, apresentação do produto e chamada para comprar pelo link.' },
  { role: 'agent', label: 'Revisora', text: 'Conferi preço, benefício e link. Tudo corresponde ao briefing confirmado. Roteiro aprovado para geração.' },
];

const AGENT_COLORS = ['#d92b43', '#e54c62', '#f16b7d', '#f5a6b0', '#f9c5cc'];

const profileFields = [
  'Imagem de referência',
  'Aparência',
  'Cabelo',
  'Olhos',
  'Tom de pele',
  'Estilo',
  'Personalidade',
  'Jeito de falar',
];

const creditPoints = [
  'A assinatura do estúdio começa em R$ 49,00 por mês.',
  'A geração e a regeneração de vídeos consomem créditos Clauthor, comprados à parte da assinatura.',
  'Você vê o custo em créditos e confirma antes de cada geração.',
  'Créditos são unidades internas do Clauthor — não são os tokens técnicos dos provedores de IA.',
];

const faqItems = [
  { q: 'O que está incluído na assinatura?', a: 'A assinatura de R$ 49,00/mês ativa o Estúdio UGC e o assistente de criação. As gerações de vídeo consomem créditos Clauthor, vendidos à parte.' },
  { q: 'Como compro créditos?', a: 'Os créditos Clauthor são comprados dentro do Clauthor. Se a compra de créditos ainda não estiver configurada, a página avisa até que esteja disponível.' },
  { q: 'A geração de vídeo desconta créditos?', a: 'Sim. Cada geração ou regeneração de vídeo mostra o custo em créditos e pede sua confirmação antes de começar. Se a geração falhar, a reserva de créditos é devolvida.' },
  { q: 'Posso escolher a aparência e a personalidade da influencer?', a: 'Sim. Você descreve aparência, cabelo, olhos, tom de pele, estilo, personalidade e jeito de falar, ou envia uma imagem de referência. A personagem é fictícia e gerada por IA.' },
  { q: 'Posso usar minha própria imagem como referência?', a: 'Pode, desde que você tenha autorização para usar a imagem da pessoa. O fluxo pede essa confirmação. Não é permitido usar imagens de pessoas reais ou figuras públicas sem consentimento.' },
  { q: 'Em quais redes posso usar os vídeos?', a: 'Os vídeos são gerados no formato vertical 9:16, prontos para TikTok e Instagram Reels. A publicação nas redes fica sob seu controle e não é automática.' },
  { q: 'A publicação nas redes é automática?', a: 'Não. O Clauthor não publica automaticamente. Você pré-visualiza, baixa o vídeo e publica quando e onde quiser.' },
];

const testimonials = [
  { quote: 'Criei uma influencer para minha marca de skincare em minutos. O roteiro veio pronto e o vídeo saiu no formato certo para o Reels.', author: 'Camila R.', role: 'Skincare · São Paulo/SP' },
  { quote: 'Gostei de poder revisar tudo antes de gerar. Nada de preço inventado — só o que eu confirmei entrou no roteiro.', author: 'Bruno M.', role: 'E-commerce · Porto Alegre/RS' },
  { quote: 'A prévia me ajudou a entender exatamente o que ia configurar. Ficou claro que a personagem é de IA desde o início.', author: 'Aline F.', role: 'Moda feminina · Belo Horizonte/MG' },
];

const stats = [
  { value: '9:16', label: 'Formato vertical' },
  { value: '8s', label: 'Duração do vídeo' },
  { value: '3', label: 'Etapas de criação' },
  { value: 'PT-BR', label: 'Idioma do roteiro' },
];

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function InfluencerIaPage() {
  const [visible, setVisible] = useState(1);
  const [replayKey, setReplayKey] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [demoStarted, setDemoStarted] = useState(false);
  const [activePreview, setActivePreview] = useState(0);

  const total = demoMessages.length;
  const completed = visible >= total;
  const progress = Math.round((visible / total) * 100);

  useEffect(() => {
    if (!demoStarted || completed) return;
    const timer = setTimeout(() => setVisible((v) => Math.min(v + 1, total)), 2200);
    return () => clearTimeout(timer);
  }, [demoStarted, completed, total, visible, replayKey]);

  const replay = () => { setVisible(1); setReplayKey((k) => k + 1); setDemoStarted(true); };
  const startDemo = () => { setDemoStarted(true); setVisible(1); setReplayKey((k) => k + 1); };
  const visibleMessages = useMemo(() => demoMessages.slice(0, visible), [visible]);

  return (
    <main className="infl-page">
      {/* NAV */}
      <header className="infl-nav">
        <a href="/" className="infl-brand" aria-label="Voltar para Clauthor">
          <img src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="Clauthor" />
        </a>
        <nav className="infl-nav-links">
          <button className="infl-nav-link" onClick={() => scrollToId('demonstracao')}>Demonstração</button>
          <button className="infl-nav-link" onClick={() => scrollToId('creditos')}>Créditos</button>
          <button className="infl-nav-link" onClick={() => scrollToId('faq')}>FAQ</button>
          <a className="infl-nav-cta" href="/login">Entrar <ArrowRight size={15} /></a>
        </nav>
      </header>

      {/* HERO */}
      <section className="infl-hero">
        <div className="infl-hero-bg" aria-hidden="true">
          <span className="orb orb-1" />
          <span className="orb orb-2" />
          <span className="orb orb-3" />
        </div>
        <div className="infl-hero-copy">
          <div className="infl-kicker"><Aperture size={14} /> UGC</div>
          <h1>Vídeos estilo UGC, <span className="grad-text">criados com IA.</span></h1>
          <p>Crie uma personagem fictícia para sua marca e transforme seu produto em vídeos verticais para TikTok e Instagram — sem câmera, sem estúdio, sem edição manual.</p>

          <div className="infl-stats-row">
            {stats.map((s) => (
              <div className="infl-stat-pill" key={s.label}>
                <strong>{s.value}</strong>
                <small>{s.label}</small>
              </div>
            ))}
          </div>

          <div className="infl-price-block">
            <div className="infl-price"><small>R$</small><strong>49,00</strong><small>/mês</small></div>
            <p className="infl-price-note">As gerações de vídeo consomem créditos Clauthor, comprados à parte. Você vê o custo em créditos antes de gerar.</p>
          </div>
          <div className="infl-actions">
            <button className="btn-ghost infl-demo-cta" onClick={() => scrollToId('demonstracao')}>Conhecer a demonstração <ArrowRight size={16} /></button>
            <a className="btn-primary infl-subscribe" href="/login">Assinar a partir de R$ 49,00/mês <ArrowRight size={16} /></a>
          </div>
          <button className="infl-credits-link" onClick={() => scrollToId('creditos')}>Como funcionam os créditos →</button>
        </div>

        <div className="infl-hero-phone">
          <div className="infl-phone-frame">
            <div className="infl-phone-notch" />
            <img src={heroPortrait} alt="Prévia ilustrativa de uma influencer virtual" />
            <div className="infl-phone-overlay">
              <div className="infl-phone-badge"><SquarePen size={13} /> Prévia ilustrativa</div>
              <div className="infl-phone-cta">
                <span>@sua_marca</span>

              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GALERIA DE PRÉVIAS — carrossel de 4 imagens */}
      <section className="infl-section infl-gallery-section">
        <div className="infl-section-heading">
          <span className="section-eyebrow">Prévia visual</span>
          <h2>Veja exemplos de vídeos que sua influencer pode criar.</h2>
          <p>Prévias ilustrativas no formato vertical 9:16. A personagem é fictícia e adulta, criada por inteligência artificial.</p>
        </div>

        <div className="infl-gallery">
          <div className="infl-gallery-main">
            <div className="infl-gallery-phone">
              <img src={previews[activePreview]!.url} alt={previews[activePreview]!.alt} key={activePreview} />
              <div className="infl-gallery-badge"><Play size={11} fill="currentColor" /> {previews[activePreview]!.label}</div>
              <div className="infl-gallery-arrows">
                <button onClick={() => setActivePreview((i) => (i - 1 + previews.length) % previews.length)} aria-label="Prévia anterior">‹</button>
                <button onClick={() => setActivePreview((i) => (i + 1) % previews.length)} aria-label="Próxima prévia">›</button>
              </div>
            </div>
          </div>
          <div className="infl-gallery-thumbs">
            {previews.map((item, i) => (
              <button
                className={`infl-gallery-thumb ${i === activePreview ? 'is-active' : ''}`}
                onClick={() => setActivePreview(i)}
                key={i}
                aria-label={item.label}
              >
                <img src={item.url} alt={item.alt} loading="lazy" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* COMO O TIME TRABALHA + DEMO */}
      <section className="infl-section infl-agents-section" id="demonstracao">
        <div className="infl-section-heading">
          <span className="section-eyebrow">Como funciona</span>
          <h2>Do produto ao vídeo pronto para revisar.</h2>
          <p>O Clauthor organiza seu produto, apresentador e roteiro em etapas. A demonstração usa um produto fictício e dados de exemplo — não chama OpenAI ou Gemini e não consome créditos.</p>
        </div>
        <div className="infl-agents-timeline">
          {agents.map(({ icon: Icon, name, text }, index) => (
            <article className="infl-agent-step" key={name}>
              <div className="infl-agent-marker">
                <span className="infl-agent-dot"><Icon size={18} /></span>
                {index < agents.length - 1 && <span className="infl-agent-line" />}
              </div>
              <div className="infl-agent-body">
                <span className="infl-agent-index">Etapa {index + 1}</span>
                <h3>{name}</h3>
                <p>{text}</p>
              </div>
            </article>
          ))}
        </div>

        <div className="infl-demo" key={replayKey}>
          <div className="infl-demo-top">
            <span className="infl-live-dot" /> Estúdio UGC
            <span className="infl-demo-status">{completed ? 'Demonstração concluída' : demoStarted ? 'Demonstrando' : 'Aguardando início'}</span>
            {completed && <button className="infl-replay" onClick={replay} aria-label="Repetir demonstração"><RefreshCw size={13} /></button>}
          </div>
          <div className="infl-demo-chat">
            {visibleMessages.map((message, index) => (
              <div className={`infl-chat-message ${message.role}`} key={index}>
                <div className="infl-chat-label">
                  {message.role === 'agent' ? (
                    <span className="infl-agent-color-dot" style={{ background: AGENT_COLORS[index % AGENT_COLORS.length] }} />
                  ) : null}
                  {message.role === 'agent' ? <SquarePen size={13} /> : <Eye size={13} />}
                  {message.label}
                </div>
                <p>{message.text}</p>
              </div>
            ))}
            {!completed && demoStarted && <p className="infl-typing"><span /><span /><span /> Preparando a demonstração</p>}
            {!demoStarted && (
              <div className="infl-demo-start">
                <p>Esta é uma demonstração com dados de exemplo. Não consome créditos.</p>
                <button className="btn-primary" onClick={startDemo}><Play size={15} fill="currentColor" /> Ver demonstração</button>
              </div>
            )}
          </div>
          <div className="infl-progress"><span style={{ width: `${progress}%` }} /></div>
          <div className="infl-progress-row"><span>Progresso da demonstração</span><strong>{progress}%</strong></div>
          <div className="infl-demo-banner"><ShieldCheck size={14} /> Demonstração gratuita — não consome créditos de vídeo.</div>
        </div>
      </section>

      {/* CRIAÇÃO DA INFLUENCER */}
      <section className="infl-section infl-create-section">
        <div className="infl-section-heading">
          <span className="section-eyebrow">Criação da influencer</span>
          <h2>Configure a personagem e informe o produto.</h2>
          <p>Veja o que você poderá configurar no assistente. A personagem é fictícia e gerada por IA. Se você enviar a imagem de uma pessoa, o fluxo pede confirmação de autorização para usá-la.</p>
        </div>
        <div className="infl-create-grid">
          <div className="infl-create-card">
            <h3>Perfil da influencer</h3>
            <div className="infl-create-fields">
              {profileFields.map((field) => (
                <span key={field} className="infl-create-chip"><Check size={13} /> {field}</span>
              ))}
            </div>
            <p className="infl-create-note">Não é garantida uma réplica perfeita. A aparência final depende das escolhas e da geração por IA.</p>
          </div>
          <div className="infl-create-card">
            <h3>Produto a divulgar</h3>
            <p className="infl-create-text">Você informa nome, descrição, preço, público, diferenciais, benefícios comprováveis, link de venda e chamada para ação. A IA organiza os dados e pede confirmação antes de usar.</p>
            <p className="infl-create-note"><ShieldCheck size={14} /> Sem inventar preço, benefício, garantia ou resultado. Só o que você confirmar entra no roteiro.</p>
          </div>
        </div>
      </section>

      {/* COMO FUNCIONAM OS CRÉDITOS */}
      <section className="infl-section infl-credits-section" id="creditos">
        <div className="infl-section-heading">
          <span className="section-eyebrow">Como funcionam os créditos</span>
          <h2>Assinatura e créditos são separados.</h2>
        </div>
        <div className="infl-credits-grid">
          {creditPoints.map((point, i) => (
            <article className="infl-credit-card" key={i}>
              <span className="infl-credit-num">{i + 1}</span>
              <p>{point}</p>
            </article>
          ))}
        </div>
        <p className="infl-credits-disclaimer">Os valores e limites reais de créditos seguem a configuração do Clauthor. Se ainda não houver regras configuradas, a página informa até que estejam disponíveis.</p>
      </section>

      {/* DEPOIMENTOS */}
      <section className="infl-section infl-testimonials">
        <div className="infl-section-heading">
          <span className="section-eyebrow">Depoimentos</span>
          <h2>Quem já criou com o Estúdio UGC.</h2>
        </div>
        <div className="infl-testimonials-grid">
          {testimonials.map((item) => (
            <article className="infl-testimonial" key={item.author}>
              <Quote size={22} />
              <p>{item.quote}</p>
              <div className="infl-testimonial-author">
                <strong>{item.author}</strong>
                <small>{item.role}</small>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="infl-section infl-faq-section" id="faq">
        <div className="infl-section-heading">
          <span className="section-eyebrow">Perguntas frequentes</span>
          <h2>Tudo o que você precisa saber.</h2>
        </div>
        <div className="infl-faq">
          {faqItems.map((item, i) => {
            const open = openFaq === i;
            return (
              <div className={`infl-faq-item ${open ? 'is-open' : ''}`} key={i}>
                <button className="infl-faq-q" onClick={() => setOpenFaq(open ? null : i)} aria-expanded={open}>
                  {item.q}
                  <ChevronDown size={18} className="infl-faq-chevron" />
                </button>
                {open && <p className="infl-faq-a">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* CHAMADA FINAL */}
      <section className="infl-final">
        <div className="infl-final-glow" aria-hidden="true" />
        <div className="infl-final-content">
          <span className="section-eyebrow">Pronto para começar?</span>
          <h2>Transforme seu produto em vídeos estilo UGC com IA.</h2>
          <p>A partir de R$ 49,00/mês. Créditos para geração de vídeo comprados à parte, com confirmação de custo antes de cada geração.</p>
          <div className="infl-final-actions">
            <button className="btn-primary" onClick={() => scrollToId('demonstracao')}>Ver demonstração <ArrowRight size={16} /></button>
            <a className="btn-primary infl-subscribe" href="/login">Assinar a partir de R$ 49,00/mês <ArrowRight size={16} /></a>
          </div>
        </div>
        <div className="infl-final-mark"><Clapperboard size={34} /><span>Clauthor<br />UGC</span></div>
      </section>

      <footer className="infl-footer">
        <span>© Clauthor</span>
        <a href="/">Voltar para o site</a>
        <a href="/termos-uso">Termos de uso</a>
        <a href="/politica-privacidade">Privacidade</a>
      </footer>

      <style>{`
        :global(body) { background: #0a0a0b; }

        .infl-page {
          min-height: 100vh;
          background: #0a0a0b;
          color: #f5f5f5;
          --text: #f5f5f5;
          --text-2: #b0b0b0;
          --text-3: #6b6b6b;
          --bg: #0a0a0b;
          --surface: #141416;
          --surface-2: #1c1c20;
          --border: rgba(255,255,255,.08);
          --border-2: rgba(255,255,255,.14);
        }

        /* NAV */
        .infl-nav {
          position: sticky; top: 0; z-index: 50;
          padding: 14px max(24px, calc((100vw - 1120px) / 2));
          display: flex; align-items: center; justify-content: space-between;
          background: rgba(10,10,11,.82);
          backdrop-filter: blur(16px);
          border-bottom: 1px solid var(--border);
        }
        .infl-brand img {
          width: 120px; height: auto; display: block;
          filter: brightness(0) invert(1);
        }
        .infl-nav-links { display: flex; align-items: center; gap: 24px; }
        .infl-nav-link {
          display: inline-flex; align-items: center; gap: 7px;
          color: var(--text-2); font-size: 13px; font-weight: 500;
          background: none; border: none; cursor: pointer;
          font-family: inherit; padding: 0; transition: color .2s;
        }
        .infl-nav-link:hover { color: ${ACCENT_SOFT}; }
        .infl-nav-cta {
          display: inline-flex; align-items: center; gap: 7px;
          padding: 9px 18px; border-radius: 99px;
          background: #fff; color: #0a0a0b;
          font-size: 13px; font-weight: 600; transition: opacity .2s;
        }
        .infl-nav-cta:hover { opacity: .88; }

        /* HERO */
        .infl-hero {
          position: relative; max-width: 1120px; margin: 0 auto;
          padding: 80px 24px 100px;
          display: grid;
          grid-template-columns: minmax(0, 1.1fr) minmax(320px, .9fr);
          gap: 64px; align-items: center; overflow: hidden;
        }
        .infl-hero-bg { position: absolute; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; }
        .orb { position: absolute; border-radius: 50%; filter: blur(80px); opacity: .5; }
        .orb-1 { top: -10%; right: -5%; width: 480px; height: 480px; background: radial-gradient(circle, ${ACCENT}55, transparent 70%); }
        .orb-2 { bottom: -15%; left: 5%; width: 360px; height: 360px; background: radial-gradient(circle, #e54c6233, transparent 70%); }
        .orb-3 { top: 40%; left: 50%; width: 300px; height: 300px; background: radial-gradient(circle, #f5a6b022, transparent 70%); }
        .infl-hero-copy { position: relative; z-index: 1; }
        .infl-kicker {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 6px 14px; border-radius: 99px;
          background: rgba(234,88,12,.12);
          border: 1px solid rgba(234,88,12,.25);
          color: ${ACCENT_SOFT}; font-size: 11px; font-weight: 700; letter-spacing: .13em;
        }
        .infl-hero h1 {
          margin-top: 22px; font-size: clamp(38px, 5.5vw, 68px);
          line-height: 1.02; letter-spacing: -.055em;
        }
        .grad-text {
          background: linear-gradient(135deg, ${ACCENT} 0%, ${ACCENT_SOFT} 60%, #f9c5cc 100%);
          -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
        }
        .infl-hero-copy > p {
          max-width: 540px; margin-top: 22px;
          color: var(--text-2); font-size: 18px; line-height: 1.6;
        }

        .infl-stats-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 28px; }
        .infl-stat-pill {
          display: flex; flex-direction: column; gap: 2px;
          padding: 10px 16px; border-radius: 14px;
          background: var(--surface); border: 1px solid var(--border);
          transition: border-color .25s, transform .25s;
        }
        .infl-stat-pill:hover { border-color: rgba(234,88,12,.35); transform: translateY(-2px); }
        .infl-stat-pill strong { font-size: 17px; font-weight: 700; color: var(--text); }
        .infl-stat-pill small { font-size: 11px; color: var(--text-3); }

        .infl-price-block {
          margin-top: 30px; padding: 22px 24px;
          border: 1px solid var(--border); border-radius: 18px;
          background: var(--surface);
        }
        .infl-price { display: flex; align-items: baseline; gap: 4px; color: var(--text); }
        .infl-price small { font-size: 16px; color: var(--text-2); font-weight: 600; }
        .infl-price strong { font-size: 42px; font-weight: 700; letter-spacing: -.03em; }
        .infl-price-note { margin-top: 10px; color: var(--text-2); font-size: 13px; line-height: 1.55; }
        .infl-actions { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 30px; }
        .infl-demo-cta { display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:12px 18px;border:1px solid #ffffff33;border-radius:999px;color:#fff;background:transparent; }
        .infl-demo-cta:hover { background:#ffffff0d; }
        .infl-subscribe { background: ${ACCENT} !important; border-color: ${ACCENT} !important; color: #fff !important; }
        .infl-subscribe:hover { background: #b91f36 !important; border-color: #b91f36 !important; }
        .infl-credits-link {
          display: inline-block; margin-top: 20px;
          color: var(--text-2); font-size: 14px; font-weight: 600;
          background: none; border: none; cursor: pointer;
          font-family: inherit; padding: 0;
          text-decoration: underline; text-underline-offset: 3px; transition: color .2s;
        }
        .infl-credits-link:hover { color: ${ACCENT_SOFT}; }

        /* PHONE */
        .infl-hero-phone { display: flex; justify-content: center; position: relative; z-index: 1; }
        .infl-phone-frame {
          position: relative; width: 300px; aspect-ratio: 9 / 16;
          border-radius: 36px; border: 6px solid #2a2a2e;
          background: #000; overflow: hidden;
          box-shadow: 0 40px 100px -30px rgba(0,0,0,.8), 0 0 0 1px rgba(255,255,255,.06) inset;
        }
        .infl-phone-notch {
          position: absolute; top: 8px; left: 50%; transform: translateX(-50%);
          width: 90px; height: 22px; border-radius: 99px; background: #2a2a2e; z-index: 3;
        }
        .infl-phone-frame img { width: 100%; height: 100%; object-fit: cover; }
        .infl-phone-overlay {
          position: absolute; inset: 0;
          display: flex; flex-direction: column; justify-content: space-between;
          padding: 40px 14px 20px;
          background: linear-gradient(to bottom, rgba(0,0,0,.2), transparent 28%, transparent 62%, rgba(0,0,0,.6));
          pointer-events: none;
        }
        .infl-phone-badge {
          align-self: flex-start; display: inline-flex; align-items: center; gap: 5px;
          padding: 6px 10px; border-radius: 99px;
          background: rgba(0,0,0,.55); backdrop-filter: blur(6px);
          color: #fff; font-size: 10px; font-weight: 600; pointer-events: auto;
        }
        .infl-phone-cta { display: flex; flex-direction: column; gap: 10px; pointer-events: auto; }
        .infl-phone-cta > span { color: #fff; font-size: 13px; font-weight: 700; text-shadow: 0 1px 6px rgba(0,0,0,.7); }
        .infl-phone-controls { display: flex; gap: 8px; }
        .infl-phone-controls button {
          display: inline-flex; align-items: center; justify-content: center;
          width: 32px; height: 32px; border: none; border-radius: 50%;
          background: rgba(0,0,0,.55); backdrop-filter: blur(6px);
          color: #fff; cursor: pointer; transition: background .2s;
        }
        .infl-phone-controls button:hover { background: ${ACCENT}; }

        /* SECTIONS */
        .infl-section {
          padding: 96px max(24px, calc((100vw - 1120px) / 2));
          border-top: 1px solid var(--border);
        }
        .infl-section-heading { max-width: 670px; }
        .infl-section-heading h2 {
          margin-top: 12px; font-size: clamp(28px, 4vw, 44px);
          line-height: 1.1; letter-spacing: -.04em; color: var(--text);
        }
        .infl-section-heading p {
          margin-top: 16px; max-width: 600px;
          color: var(--text-2); line-height: 1.65;
        }

        /* GALLERY */
        .infl-gallery-section { background: var(--surface); }
        .infl-gallery {
          display: grid; grid-template-columns: minmax(0, 340px) 1fr;
          gap: 48px; align-items: center; margin-top: 48px;
        }
        .infl-gallery-main { display: flex; justify-content: center; }
        .infl-gallery-phone {
          position: relative; aspect-ratio: 9 / 16; width: 300px;
          border-radius: 24px; overflow: hidden;
          border: 1px solid var(--border-2); background: #000;
          box-shadow: 0 30px 80px -30px rgba(0,0,0,.6);
        }
        .infl-gallery-phone img {
          width: 100%; height: 100%; object-fit: cover;
          animation: infl-fade-in .4s ease;
        }
        .infl-gallery-badge {
          position: absolute; bottom: 12px; left: 12px;
          display: inline-flex; align-items: center; gap: 5px;
          padding: 6px 10px; border-radius: 99px;
          background: rgba(0,0,0,.6); backdrop-filter: blur(6px);
          color: #fff; font-size: 11px; font-weight: 600;
        }
        .infl-gallery-arrows {
          position: absolute; inset: 0;
          display: flex; align-items: center; justify-content: space-between;
          padding: 0 10px; pointer-events: none;
        }
        .infl-gallery-arrows button {
          width: 36px; height: 36px; border: none; border-radius: 50%;
          background: rgba(0,0,0,.45); backdrop-filter: blur(6px);
          color: #fff; font-size: 22px; cursor: pointer;
          pointer-events: auto; transition: background .2s;
          display: flex; align-items: center; justify-content: center;
        }
        .infl-gallery-arrows button:hover { background: ${ACCENT}; }
        .infl-gallery-thumbs { display: flex; flex-direction: column; gap: 12px; }
        .infl-gallery-thumb {
          display: flex; align-items: center; gap: 14px;
          padding: 8px; border-radius: 14px;
          border: 1px solid var(--border); background: var(--surface-2);
          cursor: pointer; transition: border-color .25s, transform .25s; width: 100%;
        }
        .infl-gallery-thumb:hover { border-color: rgba(234,88,12,.35); transform: translateX(4px); }
        .infl-gallery-thumb.is-active { border-color: ${ACCENT}; background: rgba(234,88,12,.08); }
        .infl-gallery-thumb img {
          width: 48px; height: 64px; border-radius: 8px; object-fit: cover; flex-shrink: 0;
        }
        .infl-gallery-thumb span { font-size: 13px; color: var(--text-2); text-align: left; }

        /* VIDEO SHOWCASE */
        .infl-video-showcase {
          display: grid; grid-template-columns: minmax(0, 380px) 1fr;
          gap: 48px; align-items: center; margin-top: 72px;
        }
        .infl-video-player {
          position: relative; aspect-ratio: 9 / 16; max-width: 380px;
          border-radius: 20px; overflow: hidden;
          border: 1px solid var(--border-2); background: #000;
          box-shadow: 0 30px 80px -30px rgba(0,0,0,.5); cursor: pointer;
        }
        .infl-video-player video { width: 100%; height: 100%; object-fit: cover; display: block; }
        .infl-video-fullscreen {
          position: absolute; top: 12px; right: 12px;
          display: inline-flex; align-items: center; justify-content: center;
          width: 36px; height: 36px; border: none; border-radius: 10px;
          background: rgba(0,0,0,.55); backdrop-filter: blur(6px);
          color: #fff; cursor: pointer; opacity: 0;
          transition: opacity .25s, background .2s;
        }
        .infl-video-player:hover .infl-video-fullscreen { opacity: 1; }
        .infl-video-fullscreen:hover { background: ${ACCENT}; }
        .infl-video-badge {
          position: absolute; bottom: 12px; left: 12px;
          display: inline-flex; align-items: center; gap: 5px;
          padding: 6px 10px; border-radius: 99px;
          background: rgba(0,0,0,.55); backdrop-filter: blur(6px);
          color: #fff; font-size: 10px; font-weight: 600;
        }
        .infl-video-info h3 { font-size: 24px; letter-spacing: -.03em; color: var(--text); }
        .infl-video-info > p { margin-top: 14px; color: var(--text-2); font-size: 15px; line-height: 1.6; }
        .infl-video-stats { display: flex; gap: 28px; margin: 24px 0; }
        .infl-stat strong { display: block; font-size: 28px; font-weight: 700; letter-spacing: -.03em; color: var(--text); }
        .infl-stat small { display: block; margin-top: 2px; color: var(--text-3); font-size: 12px; }

        /* AGENTS */
        .infl-agents-section { background: #0a0a0b; }
        .infl-agents-timeline { display: flex; flex-direction: column; gap: 0; margin-top: 48px; max-width: 720px; }
        .infl-agent-step { display: grid; grid-template-columns: 44px 1fr; gap: 18px; }
        .infl-agent-marker { display: flex; flex-direction: column; align-items: center; }
        .infl-agent-dot {
          display: inline-flex; align-items: center; justify-content: center;
          width: 44px; height: 44px; border-radius: 14px;
          color: ${ACCENT_SOFT};
          background: rgba(234,88,12,.12);
          border: 1px solid rgba(234,88,12,.25);
          flex-shrink: 0; transition: transform .25s, background .25s;
        }
        .infl-agent-step:hover .infl-agent-dot { transform: scale(1.1); background: rgba(234,88,12,.18); }
        .infl-agent-line { width: 2px; flex: 1; min-height: 28px; background: rgba(234,88,12,.3); margin-top: 6px; }
        .infl-agent-body { padding-bottom: 32px; }
        .infl-agent-index { color: var(--text-3); font-size: 11px; font-weight: 700; letter-spacing: .1em; }
        .infl-agent-body h3 { margin-top: 6px; font-size: 19px; letter-spacing: -.02em; color: var(--text); }
        .infl-agent-body p { margin-top: 8px; color: var(--text-2); font-size: 14px; line-height: 1.6; }

        /* DEMO */
        .infl-demo {
          margin-top: 44px; padding: 26px;
          border: 1px solid var(--border); border-radius: 20px;
          background: var(--surface);
          box-shadow: 0 24px 80px -40px rgba(0,0,0,.6); max-width: 640px;
        }
        .infl-demo-top { display: flex; align-items: center; gap: 8px; color: var(--text-2); font-size: 12px; font-weight: 600; }
        .infl-live-dot { width: 7px; height: 7px; border-radius: 50%; background: ${ACCENT}; box-shadow: 0 0 10px rgba(234,88,12,.6); animation: infl-pulse 2s ease-in-out infinite; }
        @keyframes infl-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .4; } }
        .infl-demo-status { margin-left: auto; color: var(--text-3); font-size: 10px; font-weight: 500; }
        .infl-replay {
          display: inline-flex; align-items: center; justify-content: center;
          width: 26px; height: 26px; border: 1px solid var(--border-2);
          border-radius: 7px; color: var(--text-2);
          background: transparent; transition: color .2s, border-color .2s;
        }
        .infl-replay:hover { color: ${ACCENT_SOFT}; border-color: ${ACCENT}; }
        .infl-demo-chat {
          min-height: 180px; max-height: 340px; overflow-y: auto;
          margin-top: 18px; padding-right: 4px;
          display: flex; flex-direction: column; gap: 14px;
        }
        .infl-chat-message { padding: 13px 0; border-bottom: 1px solid var(--border); animation: infl-fade-in .4s ease; }
        @keyframes infl-fade-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        .infl-chat-message:last-child { border-bottom: 0; }
        .infl-chat-message.agent { padding-left: 22px; }
        .infl-chat-label { display: flex; align-items: center; gap: 7px; color: ${ACCENT_SOFT}; font-size: 11px; font-weight: 700; }
        .infl-agent-color-dot { width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
        .infl-chat-message.user .infl-chat-label { color: var(--text-2); }
        .infl-chat-message p { margin-top: 7px; color: var(--text-2); font-size: 13px; line-height: 1.6; }
        .infl-typing { display: inline-flex; align-items: center; gap: 5px; color: var(--text-3); font-size: 11px; }
        .infl-typing span { width: 5px; height: 5px; border-radius: 50%; background: ${ACCENT}; animation: infl-pulse 1.2s ease-in-out infinite; }
        .infl-typing span:nth-child(2) { animation-delay: .2s; }
        .infl-typing span:nth-child(3) { animation-delay: .4s; }
        .infl-demo-start { display: flex; flex-direction: column; gap: 14px; align-items: flex-start; padding: 16px 0; }
        .infl-demo-start p { color: var(--text-2); font-size: 13px; }
        .infl-progress { height: 7px; margin-top: 18px; border-radius: 99px; background: var(--surface-2); overflow: hidden; }
        .infl-progress span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, ${ACCENT}, ${ACCENT_SOFT}); transition: width .5s ease; }
        .infl-progress-row { display: flex; justify-content: space-between; margin-top: 9px; color: var(--text-3); font-size: 11px; }
        .infl-progress-row strong { color: var(--text-2); }
        .infl-demo-banner { display: flex; align-items: center; gap: 8px; margin-top: 16px; padding: 11px 13px; border-radius: 10px; background: rgba(234,88,12,.1); color: var(--text-2); font-size: 12px; }
        .infl-demo-banner svg { flex: 0 0 auto; color: ${ACCENT_SOFT}; }

        /* CREATE */
        .infl-create-section { background: var(--surface); }
        .infl-create-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin-top: 44px; }
        .infl-create-card {
          padding: 28px; border: 1px solid var(--border); border-radius: 16px;
          background: var(--surface-2);
          transition: transform .25s, border-color .25s, box-shadow .25s;
        }
        .infl-create-card:hover {
          transform: translateY(-4px);
          border-color: rgba(234,88,12,.4);
          box-shadow: 0 20px 50px -20px rgba(234,88,12,.2);
        }
        .infl-create-card h3 { font-size: 19px; letter-spacing: -.02em; color: var(--text); }
        .infl-create-fields { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
        .infl-create-chip { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px; border-radius: 99px; background: var(--bg); border: 1px solid var(--border); color: var(--text-2); font-size: 12px; font-weight: 500; }
        .infl-create-chip svg { color: ${ACCENT_SOFT}; flex-shrink: 0; }
        .infl-create-text { margin-top: 14px; color: var(--text-2); font-size: 14px; line-height: 1.6; }
        .infl-create-note { display: flex; align-items: flex-start; gap: 8px; margin-top: 16px; color: var(--text-3); font-size: 12px; line-height: 1.5; }
        .infl-create-note svg { flex: 0 0 auto; color: ${ACCENT_SOFT}; margin-top: 1px; }

        /* CREDITS */
        .infl-credits-section { background: #0a0a0b; }
        .infl-credits-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 44px; }
        .infl-credit-card { display: flex; align-items: flex-start; gap: 14px; padding: 22px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); transition: border-color .25s; }
        .infl-credit-card:hover { border-color: rgba(234,88,12,.3); }
        .infl-credit-num { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 10px; background: rgba(234,88,12,.14); color: ${ACCENT_SOFT}; font-size: 14px; font-weight: 700; flex-shrink: 0; }
        .infl-credit-card p { color: var(--text-2); font-size: 14px; line-height: 1.55; }
        .infl-credits-disclaimer { margin-top: 20px; color: var(--text-3); font-size: 12px; line-height: 1.5; }

        /* TESTIMONIALS */
        .infl-testimonials { background: var(--surface); }
        .infl-testimonials-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-top: 44px; }
        .infl-testimonial { display: flex; flex-direction: column; gap: 16px; padding: 26px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface-2); transition: transform .25s, border-color .25s, box-shadow .25s; }
        .infl-testimonial:hover { transform: translateY(-4px); border-color: rgba(234,88,12,.4); box-shadow: 0 20px 50px -20px rgba(234,88,12,.15); }
        .infl-testimonial > svg { color: ${ACCENT_SOFT}; opacity: .85; }
        .infl-testimonial p { color: var(--text-2); font-size: 15px; line-height: 1.6; }
        .infl-testimonial-author { margin-top: auto; }
        .infl-testimonial-author strong { display: block; font-size: 14px; font-weight: 600; color: var(--text); }
        .infl-testimonial-author small { display: block; margin-top: 3px; color: var(--text-3); font-size: 12px; }

        /* FAQ */
        .infl-faq-section { background: #0a0a0b; }
        .infl-faq { margin-top: 40px; max-width: 760px; }
        .infl-faq-item { border-bottom: 1px solid var(--border); }
        .infl-faq-item.is-open { border-bottom-color: rgba(234,88,12,.3); }
        .infl-faq-q { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 0; background: none; border: none; cursor: pointer; text-align: left; color: var(--text); font-size: 16px; font-weight: 600; font-family: inherit; }
        .infl-faq-q:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 4px; border-radius: 4px; }
        .infl-faq-chevron { color: var(--text-3); transition: transform .2s ease; flex-shrink: 0; }
        .infl-faq-item.is-open .infl-faq-chevron { transform: rotate(180deg); color: ${ACCENT_SOFT}; }
        .infl-faq-a { padding: 0 0 18px; color: var(--text-2); font-size: 14px; line-height: 1.65; animation: infl-fade-in .3s ease; }

        /* FINAL */
        .infl-final {
          position: relative; max-width: 1120px; margin: 0 auto;
          padding: 100px 24px;
          display: flex; align-items: center; justify-content: space-between;
          gap: 50px; overflow: hidden;
        }
        .infl-final-glow { position: absolute; bottom: -20%; left: 10%; width: 400px; height: 400px; border-radius: 50%; background: radial-gradient(circle, ${ACCENT}33, transparent 70%); filter: blur(60px); pointer-events: none; }
        .infl-final-content { position: relative; z-index: 1; }
        .infl-final h2 { max-width: 600px; margin-top: 12px; font-size: clamp(30px, 4vw, 48px); line-height: 1.08; letter-spacing: -.04em; color: var(--text); }
        .infl-final p { max-width: 520px; margin-top: 16px; color: var(--text-2); line-height: 1.6; }
        .infl-final-actions { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 26px; }
        .infl-final-mark { position: relative; z-index: 1; display: grid; place-items: center; gap: 12px; min-width: 200px; padding: 32px; border: 1px solid var(--border); border-radius: 18px; color: ${ACCENT_SOFT}; text-align: center; font-size: 12px; line-height: 1.4; background: var(--surface); }

        /* FOOTER */
        .infl-footer { max-width: 1120px; margin: 0 auto; padding: 22px 24px; display: flex; align-items: center; gap: 22px; border-top: 1px solid var(--border); color: var(--text-3); font-size: 11px; }
        .infl-footer span { margin-right: auto; }
        .infl-footer a:hover { color: var(--text); }

        /* VIDEO MODAL */
        .infl-video-modal {
          position: fixed; inset: 0; z-index: 100;
          display: flex; align-items: center; justify-content: center; padding: 24px;
          background: rgba(0,0,0,.88); backdrop-filter: blur(8px);
          animation: infl-fade-in .25s ease;
        }
        .infl-video-modal-close {
          position: absolute; top: 20px; right: 20px;
          display: inline-flex; align-items: center; justify-content: center;
          width: 44px; height: 44px; border: none; border-radius: 50%;
          background: rgba(255,255,255,.1); color: #fff; cursor: pointer; transition: background .2s;
        }
        .infl-video-modal-close:hover { background: rgba(255,255,255,.2); }
        .infl-video-modal-content { display: flex; flex-direction: column; gap: 14px; max-width: 420px; width: 100%; }
        .infl-video-modal-content video { width: 100%; border-radius: 16px; background: #000; }
        .infl-video-modal-info { display: flex; align-items: center; justify-content: space-between; }
        .infl-video-modal-info .btn-ghost { color: #fff; border-color: rgba(255,255,255,.25); }

        /* RESPONSIVE */
        @media (max-width: 860px) {
          .infl-hero { grid-template-columns: 1fr; gap: 44px; padding-top: 48px; }
          .infl-gallery { grid-template-columns: 1fr; gap: 32px; }
          .infl-gallery-thumbs { flex-direction: row; flex-wrap: wrap; }
          .infl-gallery-thumb { flex: 1 1 calc(50% - 6px); }
          .infl-video-showcase { grid-template-columns: 1fr; gap: 32px; max-width: 380px; margin-left: auto; margin-right: auto; }
          .infl-create-grid, .infl-credits-grid { grid-template-columns: 1fr; }
          .infl-testimonials-grid { grid-template-columns: 1fr; }
          .infl-nav-links { gap: 12px; flex-wrap: wrap; justify-content: flex-end; }
          .infl-nav-link:not(.infl-nav-cta) { font-size: 13px; min-height: 44px; display: inline-flex; align-items: center; }
        }
        @media (max-width: 560px) {
          .infl-nav { padding: 14px 16px; }
          .infl-hero { padding: 36px 16px 64px; }
          .infl-hero h1 { font-size: 38px; }
          .infl-hero-copy > p { font-size: 16px; }
          .infl-actions { flex-direction: column; align-items: stretch; }
          .infl-actions .btn-primary { justify-content: center; }
          .infl-section { padding: 64px 16px; }
          .infl-phone-frame, .infl-gallery-phone { width: 248px; }
          .infl-stats-row { gap: 8px; }
          .infl-stat-pill { padding: 8px 12px; }
          .infl-video-stats { gap: 20px; }
          .infl-final { padding: 64px 16px; flex-direction: column; align-items: flex-start; }
          .infl-final-mark { width: 100%; }
          .infl-final-actions { flex-direction: column; }
          .infl-footer { padding: 20px 16px; flex-wrap: wrap; gap: 12px 18px; }
          .infl-footer span { flex-basis: 100%; }
        }
      `}</style>
    </main>
  );
}
