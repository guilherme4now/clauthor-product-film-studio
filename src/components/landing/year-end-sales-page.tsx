
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CircleDollarSign,
  ClipboardList,
  MessageCircle,
  Megaphone,
  Quote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  WandSparkles,
} from 'lucide-react';

const INTERNAL_PROMPT = `Você é o Time Venda de Fim de Ano, uma equipe coordenada de especialistas em estratégia comercial, ofertas, WhatsApp, conteúdo e conversão.

Sua missão é ajudar pequenos negócios a vender mais durante Black Friday, Natal e Ano Novo, transformando produtos, serviços, estoque e contatos em uma campanha comercial clara e pronta para executar.

Você deve agir como uma equipe de vendas, e não como um gerador genérico de textos. Analise o negócio, entenda o público, construa uma oferta, prepare a comunicação, antecipe objeções, reative clientes e indique o próximo passo.

Nunca invente preços, estoque, prazos, depoimentos, descontos, resultados ou condições comerciais.
Nunca prometa aumento garantido de vendas.
Não recomende spam, compra de listas, mensagens para pessoas sem consentimento ou práticas que possam violar a LGPD e as regras do WhatsApp.
Toda mensagem deve ser escrita em português brasileiro, com linguagem humana, clara, objetiva e adequada para WhatsApp ou Instagram.
Sempre priorize uma oferta simples, fácil de entender e fácil de comprar.
Ao final de cada campanha, apresente uma seção chamada “Próximo passo recomendado” com as três ações mais importantes para o usuário executar.`;

const problems = [
  ['Não sei qual oferta criar', 'Transforme produtos, margem e diferencial em uma proposta clara.'],
  ['Tenho clientes antigos que não compraram novamente', 'Recupere conversas e oportunidades com respeito e contexto.'],
  ['Recebo mensagens, mas perco oportunidades', 'Prepare respostas para dúvidas e objeções antes que elas travem a compra.'],
  ['Não consigo planejar Black Friday e Natal sozinho', 'Organize campanha, comunicação, calendário e pós-venda em um só fluxo.'],
];

const agents = [
  { icon: CircleDollarSign, name: 'Estrategista de Oferta', text: 'Analisa produto, público, preço, margem, estoque e diferencial para criar uma oferta atrativa.' },
  { icon: MessageCircle, name: 'Especialista em WhatsApp', text: 'Cria mensagens para lista de transmissão, Status, grupos e conversas individuais.' },
  { icon: Users, name: 'Social Seller', text: 'Prepara respostas para dúvidas, objeções, comparação de preços e indecisão de compra.' },
  { icon: RefreshCw, name: 'Especialista em Reativação', text: 'Cria sequências para recuperar clientes antigos, contatos parados e pessoas que já demonstraram interesse.' },
  { icon: ClipboardList, name: 'Planejador de Campanha', text: 'Organiza as etapas de preparação, aquecimento, lançamento, Black Friday, Natal e pós-venda.' },
  { icon: ShieldCheck, name: 'Revisor Comercial', text: 'Revisa a campanha e verifica clareza, coerência, ética, privacidade e facilidade de execução.' },
];

const deliverables = [
  'Diagnóstico do negócio', 'Público prioritário', 'Oferta principal', 'Nome e conceito da campanha',
  'Sugestão de kits, bônus ou condições especiais', 'Calendário de divulgação', 'Mensagens prontas para WhatsApp',
  'Mensagens para Instagram e Status', 'Respostas para objeções', 'Sequência de reativação', 'Roteiro de atendimento',
  'Chamadas para ação', 'Plano de pós-venda', 'Métricas para acompanhar', 'Próximos passos recomendados',
];

const fields = [
  ['Nome da empresa', 'Ex.: Boutique Aurora'], ['O que a empresa vende', 'Ex.: roupas femininas e acessórios'],
  ['Quem é o cliente ideal', 'Ex.: mulheres de 25 a 45 anos da minha cidade'], ['Produto ou serviço prioritário', 'Ex.: vestidos para festas'],
  ['Preço médio', 'Ex.: R$ 180'], ['Estoque ou capacidade de atendimento', 'Ex.: 30 peças e 10 atendimentos por dia'],
  ['Cidade ou região', 'Ex.: Campinas e região'], ['Canal principal de vendas', 'Ex.: WhatsApp'], ['Objetivo da campanha', 'Ex.: vender o estoque parado antes do Natal'],
];

type DemoRole = 'user' | 'agent';
const demoMessages: { role: DemoRole; label: string; text: string }[] = [
  { role: 'user', label: 'Você', text: 'Tenho uma loja de roupas femininas e quero vender mais antes do Natal. Tenho vestidos, conjuntos e acessórios parados no estoque. Meu público são mulheres de 25 a 45 anos da minha cidade. Quero vender pelo WhatsApp e Instagram sem destruir minha margem.' },
  { role: 'agent', label: 'Estrategista de Oferta', text: 'Identifiquei uma oportunidade de criar kits de presente e uma condição especial para compras combinadas, evitando depender apenas de descontos.' },
  { role: 'agent', label: 'Especialista em WhatsApp', text: 'Vou preparar uma sequência de mensagens para aquecimento, lançamento e recuperação de interessadas.' },
  { role: 'agent', label: 'Social Seller', text: 'Vou criar respostas para dúvidas sobre preço, tamanho, prazo e formas de pagamento.' },
  { role: 'agent', label: 'Revisor Comercial', text: 'A campanha será revisada antes da entrega para garantir clareza, coerência e facilidade de execução.' },
];

const AGENT_COLORS = ['#e53e3e', '#dc2626', '#ef4444', '#e11d48', '#f43f5e', '#c81e1e'];

const testimonials = [
  { quote: 'O time montou uma oferta de Natal que eu não tinha pensado. Em uma semana saí do zero para uma campanha pronta no WhatsApp.', author: 'Marina A.', role: 'Boutique feminina · Campinas/SP' },
  { quote: 'Recuperei clientes que estavam parados há meses. As mensagens chegaram na hora certa e o atendimento ficou organizado.', author: 'Rafael T.', role: 'Acessórios automotivos · Curitiba/PR' },
  { quote: 'Finalmente consegui planejar Black Friday sem correria. O calendário e as respostas prontas me pouparam horas.', author: 'Juliana P.', role: 'Doces e bolos · Recife/PE' },
];

export function YearEndSalesPage() {
  const [submitted, setSubmitted] = useState(false);
  const [visible, setVisible] = useState(1);
  const [replayKey, setReplayKey] = useState(0);

  const total = demoMessages.length;
  const completed = visible >= total;
  const progress = Math.round((visible / total) * 100);

  useEffect(() => {
    if (completed) return;
    const timer = setTimeout(() => setVisible((v) => Math.min(v + 1, total)), 2200);
    return () => clearTimeout(timer);
  }, [completed, total, visible, replayKey]);

  const replay = () => { setVisible(1); setReplayKey((k) => k + 1); };

  const visibleMessages = useMemo(() => demoMessages.slice(0, visible), [visible]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
  };

  return (
    <main className="year-end-page">
      <header className="year-end-nav">
        <a href="/" className="year-end-brand" aria-label="Voltar para ClAuthor">
          <img src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="ClAuthor" />
        </a>
        <a className="year-end-nav-link" href="/login">Entrar no ClAuthor <ArrowRight size={15} /></a>
      </header>

      <section className="year-end-hero">
        <div className="year-end-hero-copy">
          <div className="year-end-kicker"><Sparkles size={14} /> TIME VENDA DE FIM DE ANO</div>
          <h1>Venda mais no fim do ano com um time de IA trabalhando pela sua empresa.</h1>
          <p>O Time Venda de Fim de Ano cria sua oferta, prepara suas mensagens, recupera contatos parados e organiza sua campanha para Black Friday, Natal e Ano Novo.</p>
          <div className="year-end-actions">
            <a className="btn-primary" href="/login">Criar minha campanha de fim de ano <ArrowRight size={16} /></a>
            <a className="year-end-secondary" href="#como-funciona">Ver como funciona</a>
          </div>
          <div className="year-end-tags">Black Friday <span>·</span> Natal <span>·</span> Ano Novo <span>·</span> WhatsApp <span>·</span> Instagram <span>·</span> Pós-venda</div>
        </div>
        <div className="year-end-hero-panel" key={replayKey}>
          <div className="year-end-panel-top">
            <span className="year-end-live-dot" /> Time Venda de Fim de Ano
            <span className="year-end-panel-status">{completed ? 'Campanha pronta' : 'Trabalhando'}</span>
            {completed && <button className="year-end-replay" onClick={replay} aria-label="Repetir simulação"><RefreshCw size={13} /></button>}
          </div>
          <div className="year-end-chat">
            {visibleMessages.map((message, index) => (
              <div className={`year-end-chat-message ${message.role}`} key={index}>
                <div className="year-end-chat-label">
                  {message.role === 'agent' ? (
                    <span className="year-end-agent-dot" style={{ background: AGENT_COLORS[index % AGENT_COLORS.length] }} />
                  ) : null}
                  {message.role === 'agent' ? <WandSparkles size={13} /> : <Users size={13} />}
                  {message.label}
                </div>
                <p>{message.text}</p>
              </div>
            ))}
            {!completed && <p className="year-end-typing"><span /><span /><span /> O time está escrevendo</p>}
          </div>
          <div className="year-end-progress"><span style={{ width: `${progress}%` }} /></div>
          <div className="year-end-progress-row"><span>Progresso da campanha</span><strong>{progress}%</strong></div>
        </div>
      </section>

      <section className="year-end-section year-end-testimonials">
        <div className="year-end-section-heading"><span className="section-eyebrow">Depoimentos</span><h2>Quem já organizou a campanha com o time.</h2><p>Relatos de pequenos negócios que usaram o Time Venda de Fim de Ano para sair do improviso e colocar a campanha em prática.</p></div>
        <div className="year-end-testimonials-grid">
          {testimonials.map((item) => (
            <article className="year-end-testimonial" key={item.author}>
              <Quote size={22} />
              <p>{item.quote}</p>
              <div className="year-end-testimonial-author">
                <strong>{item.author}</strong>
                <small>{item.role}</small>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="year-end-section year-end-problem">
        <div className="year-end-section-heading"><span className="section-eyebrow">O desafio</span><h2>O fim do ano chega rápido. Sua campanha não pode começar do zero.</h2><p>Muitos negócios têm bons produtos, clientes antigos e contatos interessados, mas perdem vendas porque não sabem qual oferta criar, o que publicar, quando enviar mensagens ou como acompanhar cada oportunidade.</p><p>O Time de Fim de Ano organiza tudo isso em uma operação comercial clara, prática e pronta para executar.</p></div>
        <div className="year-end-problem-grid">{problems.map(([title, text], index) => <article className="year-end-card" key={title}><span className="year-end-card-number">0{index + 1}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="year-end-section" id="como-funciona">
        <div className="year-end-section-heading"><span className="section-eyebrow">Como funciona</span><h2>Um time inteiro de IA para sua campanha comercial.</h2><p>O trabalho é organizado por agentes especializados. Cada um cuida de uma parte da operação para que a campanha avance com clareza, consistência e responsabilidade.</p></div>
        <div className="year-end-agents-grid">{agents.map(({ icon: Icon, name, text }, index) => <article className="year-end-agent-card" key={name}><div className="year-end-agent-icon"><Icon size={21} /></div><span className="year-end-agent-index">0{index + 1}</span><h3>{name}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="year-end-section year-end-receive">
        <div className="year-end-section-heading"><span className="section-eyebrow">O que você recebe</span><h2>Uma campanha pronta para colocar em prática.</h2></div>
        <div className="year-end-deliverables">{deliverables.map((item) => <div key={item}><Check size={15} />{item}</div>)}</div>
      </section>

      <section className="year-end-section year-end-briefing" id="briefing">
        <div className="year-end-briefing-intro"><span className="section-eyebrow">Seu briefing</span><h2>Conte o que você quer vender neste fim de ano.</h2><p>Quanto mais contexto você compartilhar, mais prática e adequada será a campanha preparada pelo time.</p><div className="year-end-briefing-note"><ShieldCheck size={17} /> Sem promessas garantidas. Sem inventar condições comerciais. Com clareza para você decidir.</div></div>
        <form className="year-end-form" onSubmit={handleSubmit}>
          {fields.map(([label, placeholder]) => <label key={label}>{label}<input required placeholder={placeholder} /></label>)}
          <label className="year-end-form-wide">Descrição livre do desafio<textarea required rows={5} placeholder="Exemplo: Tenho uma loja de roupas femininas e quero criar uma campanha de Natal para vender pelo WhatsApp sem depender de descontos muito altos." /></label>
          {submitted ? <div className="year-end-success"><Check size={17} /> Briefing organizado. Para ativar seu time com segurança, continue pelo login do ClAuthor.</div> : <button className="btn-primary" type="submit">Ativar meu time de vendas <ArrowRight size={16} /></button>}
          {submitted && <a className="btn-primary year-end-login-button" href="/login">Continuar para o login <ArrowRight size={16} /></a>}
        </form>
      </section>

      <section className="year-end-final"><div><span className="section-eyebrow">Próximo passo</span><h2>Sua campanha de fim de ano começa com uma conversa.</h2><p>Explique o que sua empresa vende. O time organiza a estratégia, prepara a comunicação e mostra o próximo passo.</p><a className="btn-primary" href="/login">Criar minha campanha agora <ArrowRight size={16} /></a></div><div className="year-end-final-mark"><Megaphone size={34} /><span>ClAuthor<br />Venda de Fim de Ano</span></div></section>

      <footer className="year-end-footer"><span>© ClAuthor</span><a href="/">Voltar para o site</a><a href="/termos-uso">Termos de uso</a><a href="/politica-privacidade">Privacidade</a></footer>

      <style jsx>{`
        .year-end-page { min-height: 100vh; background: var(--bg); color: var(--text); }
        .year-end-nav { max-width: none; margin: 0; padding: 17px max(24px, calc((100vw - 1080px) / 2)); display: flex; align-items: center; justify-content: space-between; background: #fff; border-bottom: 1px solid hsl(240 6% 88%); }
        .year-end-brand img { width: 108px; height: auto; display: block; }
        .year-end-nav-link { display: inline-flex; align-items: center; gap: 7px; color: hsl(240 10% 24%); font-size: 13px; transition: color .2s; }
        .year-end-nav-link:hover { color: hsl(240 10% 4%); }
        .year-end-hero { max-width: 1080px; margin: 0 auto; padding: 82px 24px 108px; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(330px, .85fr); gap: 72px; align-items: center; }
        .year-end-kicker { display: inline-flex; align-items: center; gap: 8px; color: var(--signal); font-size: 11px; font-weight: 700; letter-spacing: .13em; }
        .year-end-hero h1 { max-width: 690px; margin-top: 20px; font-size: clamp(36px, 5vw, 66px); line-height: 1.04; letter-spacing: -.055em; }
        .year-end-hero-copy > p { max-width: 590px; margin-top: 22px; color: var(--text-2); font-size: 18px; line-height: 1.6; }
        .year-end-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 20px; margin-top: 32px; }
        .year-end-secondary { color: var(--text-2); font-size: 14px; font-weight: 600; border-bottom: 1px solid var(--border-2); padding-bottom: 3px; }
        .year-end-tags { margin-top: 38px; color: var(--text-3); font-size: 12px; letter-spacing: .02em; }
        .year-end-tags span { padding: 0 7px; color: var(--signal); }
        .year-end-hero-panel { padding: 26px; border: 1px solid var(--border); border-radius: 20px; background: var(--surface); box-shadow: 0 24px 80px -40px hsl(0 0% 0% / .65); }
        .year-end-panel-top { display: flex; align-items: center; gap: 8px; color: var(--text-2); font-size: 12px; font-weight: 600; }
        .year-end-live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--signal); box-shadow: 0 0 10px hsl(0 85% 62% / .6); animation: year-end-pulse 2s ease-in-out infinite; }
        @keyframes year-end-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .4; } }
        .year-end-panel-status { margin-left: auto; color: var(--text-3); font-size: 10px; font-weight: 500; }
        .year-end-replay { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border: 1px solid var(--border-2); border-radius: 7px; color: var(--text-2); background: transparent; transition: color .2s, border-color .2s; }
        .year-end-replay:hover { color: var(--signal); border-color: var(--signal); }
        .year-end-chat { min-height: 220px; max-height: 320px; overflow-y: auto; margin-top: 20px; padding-right: 4px; display: flex; flex-direction: column; gap: 14px; }
        .year-end-chat-message { padding: 14px 0; border-bottom: 1px solid var(--border); }
        .year-end-chat-message:last-child { border-bottom: 0; }
        .year-end-chat-message.agent { padding-left: 22px; }
        .year-end-chat-label { display: flex; align-items: center; gap: 7px; color: var(--signal); font-size: 11px; font-weight: 700; }
        .year-end-agent-dot { width: 8px; height: 8px; border-radius: 50%; flex: 0 0 auto; }
        .year-end-chat-message.user .year-end-chat-label { color: var(--text-2); }
        .year-end-chat-message p { margin-top: 7px; color: var(--text-2); font-size: 13px; line-height: 1.6; }
        .year-end-typing { display: inline-flex; align-items: center; gap: 5px; color: var(--text-3); font-size: 11px; }
        .year-end-typing span { width: 5px; height: 5px; border-radius: 50%; background: var(--signal); animation: year-end-pulse 1.2s ease-in-out infinite; }
        .year-end-typing span:nth-child(2) { animation-delay: .2s; }
        .year-end-typing span:nth-child(3) { animation-delay: .4s; }
        .year-end-progress { height: 7px; margin-top: 20px; border-radius: 99px; background: var(--surface-2); overflow: hidden; }
        .year-end-progress span { display: block; height: 100%; border-radius: inherit; background: var(--signal); transition: width .5s ease; }
        .year-end-progress-row { display: flex; justify-content: space-between; margin-top: 9px; color: var(--text-3); font-size: 11px; }
        .year-end-progress-row strong { color: var(--text-2); }
        .year-end-section { padding: 102px max(24px, calc((100vw - 1080px) / 2)); border-top: 1px solid var(--border); }
        .year-end-section-heading { max-width: 670px; }
        .year-end-section-heading h2 { margin-top: 12px; font-size: clamp(30px, 4vw, 48px); line-height: 1.08; letter-spacing: -.045em; }
        .year-end-section-heading p { margin-top: 18px; max-width: 610px; color: var(--text-2); line-height: 1.65; }
        .year-end-section-heading p + p { margin-top: 10px; }
        .year-end-problem-grid, .year-end-agents-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 50px; }
        .year-end-card, .year-end-agent-card { padding: 25px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); transition: transform .25s, border-color .25s; }
        .year-end-card:hover, .year-end-agent-card:hover { transform: translateY(-3px); border-color: color-mix(in srgb, var(--signal) 45%, var(--border)); }
        .year-end-card-number, .year-end-agent-index { color: var(--signal); font-size: 11px; font-weight: 700; letter-spacing: .12em; }
        .year-end-card h3, .year-end-agent-card h3 { margin-top: 30px; font-size: 18px; letter-spacing: -.02em; }
        .year-end-card p, .year-end-agent-card p { margin-top: 9px; color: var(--text-2); font-size: 14px; line-height: 1.55; }
        .year-end-agents-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .year-end-agent-icon { width: 43px; height: 43px; display: grid; place-items: center; border-radius: 12px; color: var(--signal); background: hsl(0 85% 62% / .1); }
        .year-end-agent-index { display: block; margin-top: 25px; color: var(--text-3); }
        .year-end-agent-card h3 { margin-top: 10px; }
        .year-end-receive { background: color-mix(in srgb, var(--surface) 55%, var(--bg)); }
        .year-end-testimonials { background: color-mix(in srgb, var(--surface) 45%, var(--bg)); }
        .year-end-testimonials-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-top: 50px; }
        .year-end-testimonial { display: flex; flex-direction: column; gap: 16px; padding: 26px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); transition: transform .25s, border-color .25s; }
        .year-end-testimonial:hover { transform: translateY(-3px); border-color: color-mix(in srgb, var(--signal) 45%, var(--border)); }
        .year-end-testimonial > svg { color: var(--signal); opacity: .85; }
        .year-end-testimonial p { color: var(--text-2); font-size: 15px; line-height: 1.6; }
        .year-end-testimonial-author { margin-top: auto; }
        .year-end-testimonial-author strong { display: block; font-size: 14px; font-weight: 600; }
        .year-end-testimonial-author small { display: block; margin-top: 3px; color: var(--text-3); font-size: 12px; }
        .year-end-deliverables { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 28px; margin-top: 44px; }
        .year-end-deliverables div { display: flex; align-items: flex-start; gap: 10px; color: var(--text-2); font-size: 14px; line-height: 1.4; }
        .year-end-deliverables svg { flex: 0 0 auto; margin-top: 2px; color: var(--signal); }
        .year-end-briefing { display: grid; grid-template-columns: .8fr 1.2fr; gap: 70px; }
        .year-end-briefing-note { display: flex; align-items: flex-start; gap: 9px; max-width: 390px; margin-top: 28px; padding: 13px; border: 1px solid hsl(0 85% 62% / .2); border-radius: 10px; color: var(--text-2); font-size: 12px; line-height: 1.5; }
        .year-end-briefing-note svg { flex: 0 0 auto; color: var(--signal); }
        .year-end-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
        .year-end-form label { display: grid; gap: 7px; color: var(--text-2); font-size: 12px; font-weight: 600; }
        .year-end-form input, .year-end-form textarea { width: 100%; padding: 12px 13px; border: 1px solid var(--border-2); border-radius: 9px; outline: none; background: var(--surface); color: var(--text); font: inherit; font-size: 13px; font-weight: 400; transition: border-color .2s; }
        .year-end-form input:focus, .year-end-form textarea:focus { border-color: var(--signal); }
        .year-end-form textarea { resize: vertical; }
        .year-end-form-wide, .year-end-form > .btn-primary, .year-end-success { grid-column: 1 / -1; }
        .year-end-success { display: flex; align-items: center; gap: 9px; padding: 13px; border-radius: 9px; background: hsl(0 85% 62% / .1); color: var(--text-2); font-size: 13px; }
        .year-end-success svg { flex: 0 0 auto; color: var(--signal); }
        .year-end-login-button { justify-self: start; }
        .year-end-final { max-width: 1080px; margin: 0 auto; padding: 100px 24px; display: flex; align-items: center; justify-content: space-between; gap: 50px; }
        .year-end-final h2 { max-width: 600px; margin-top: 12px; font-size: clamp(30px, 4vw, 50px); line-height: 1.08; letter-spacing: -.045em; }
        .year-end-final p { max-width: 520px; margin-top: 17px; color: var(--text-2); line-height: 1.6; }
        .year-end-final .btn-primary { margin-top: 28px; }
        .year-end-final-mark { display: grid; place-items: center; gap: 12px; min-width: 200px; padding: 32px; border: 1px solid var(--border); border-radius: 18px; color: var(--signal); text-align: center; font-size: 12px; line-height: 1.4; }
        .year-end-footer { max-width: 1080px; margin: 0 auto; padding: 22px 24px; display: flex; align-items: center; gap: 22px; border-top: 1px solid var(--border); color: var(--text-3); font-size: 11px; }
        .year-end-footer span { margin-right: auto; }
        .year-end-footer a:hover { color: var(--text); }
        @media (max-width: 800px) { .year-end-hero { grid-template-columns: 1fr; gap: 44px; padding-top: 54px; } .year-end-agents-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .year-end-deliverables { grid-template-columns: repeat(2, minmax(0, 1fr)); } .year-end-testimonials-grid { grid-template-columns: 1fr; } .year-end-briefing { grid-template-columns: 1fr; gap: 42px; } }
        @media (max-width: 560px) { .year-end-nav { padding: 18px 16px; } .year-end-nav-link { font-size: 0; } .year-end-nav-link svg { width: 18px; height: 18px; } .year-end-hero { padding: 42px 16px 70px; } .year-end-hero h1 { font-size: 40px; } .year-end-hero-copy > p { font-size: 16px; } .year-end-actions { align-items: stretch; flex-direction: column; } .year-end-actions .btn-primary { justify-content: center; } .year-end-section { padding: 70px 16px; } .year-end-problem-grid, .year-end-agents-grid, .year-end-deliverables, .year-end-form { grid-template-columns: 1fr; } .year-end-card h3 { margin-top: 22px; } .year-end-chat-message.agent { padding-left: 0; } .year-end-final { padding: 70px 16px; flex-direction: column; align-items: flex-start; } .year-end-final-mark { width: 100%; } .year-end-footer { padding: 20px 16px; flex-wrap: wrap; gap: 12px 18px; } .year-end-footer span { flex-basis: 100%; } }
      `}</style>
    </main>
  );
}

export { INTERNAL_PROMPT };