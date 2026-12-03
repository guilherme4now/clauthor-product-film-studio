
import { useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Check,
  Download,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Paperclip,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ClauthorLivingOrb } from '@/components/space/animated-agent-icon';
import { AgentGlyph } from '@/components/landing/agent-glyph';
import { agents, workflowFlow } from '@/lib/orchestration-data';
import { cn } from '@/lib/utils';

type AgentStatus = 'working' | 'waiting' | 'done' | 'idle';

type Delivery = {
  id: string;
  agent: string;
  role: string;
  text: string;
  image?: string;
  status: 'pending' | 'approved' | 'rejected';
};

type Props = {
  title: string;
  description: string;
  onBack?: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  demo?: boolean;
};

const DEMO_DELIVERIES: Delivery[] = [
  {
    id: 'designer-1',
    agent: 'Agente Designer',
    role: 'Direção visual',
    text: 'Criei uma primeira direção visual para a campanha. A composição preserva o produto e usa contraste editorial.',
    image: '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
    status: 'pending',
  },
  {
    id: 'copy-1',
    agent: 'Agente Copy',
    role: 'Texto da campanha',
    text: 'Seu próximo passo, ainda mais longe. Uma mensagem curta para acompanhar a nova imagem.',
    status: 'pending',
  },
];

const DEMO_AGENTS: Array<{ name: string; role: string; icon: typeof ImageIcon; color: string; status: AgentStatus; progress: number }> = [
  { name: 'Agente Designer', role: 'Criando variações visuais', icon: ImageIcon, color: '#FF1838', status: 'working' as AgentStatus, progress: 74 },
  { name: 'Agente Analista', role: 'Verificando métricas', icon: Activity, color: '#B0B0B0', status: 'working' as AgentStatus, progress: 48 },
  { name: 'Agente Copy', role: 'Refinando texto', icon: FileText, color: '#B0B0B0', status: 'waiting' as AgentStatus, progress: 26 },
  { name: 'Agente Estratégia', role: 'Analisando performance', icon: Play, color: '#B0B0B0', status: 'idle' as AgentStatus, progress: 8 },
];

function timeLabel() {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
}

function PulseBars({ active = true }: { active?: boolean }) {
  return (
    <span className={cn('flex h-4 items-end gap-0.5', !active && 'opacity-30')} aria-hidden="true">
      {[0, 1, 2, 3].map((bar) => (
        <motion.i
          key={bar}
          className="w-0.5 rounded-full bg-[#FF1838]"
          animate={active ? { height: [5, 14, 7, 11, 5] } : { height: 5 }}
          transition={{ duration: 1.1, repeat: Infinity, delay: bar * 0.12, ease: 'easeInOut' }}
        />
      ))}
    </span>
  );
}

function AgentRail({ publicMode }: { publicMode: boolean }) {
  const roster = publicMode
    ? DEMO_AGENTS
    : workflowFlow.map((id) => {
        const agent = agents[id];
        return { name: agent.name, role: agent.role, icon: CircleDot, color: agent.color, status: 'working' as AgentStatus };
      });

  return (
    <aside className="flex flex-col gap-3 border-b border-white/10 bg-[#0A0A0B] p-4 lg:border-b-0 lg:border-r lg:p-3" aria-label="Agentes do módulo">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-500">Agentes</span>
        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-zinc-400">{roster.length}</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 lg:block lg:space-y-2 lg:overflow-visible">
        {roster.map((agent, index) => {
          const Icon = agent.icon;
          const isWorking = agent.status === 'working';
          return (
            <motion.button
              key={agent.name}
              type="button"
              whileHover={{ x: 2 }}
              className={cn(
                'group flex min-w-[170px] items-center gap-2.5 rounded-2xl border px-3 py-3 text-left transition-colors lg:min-w-0 lg:w-full',
                index === 0 ? 'border-[#FF1838]/35 bg-[#FF1838]/[0.07]' : 'border-white/8 bg-white/[0.025] hover:border-white/20',
              )}
            >
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black text-zinc-200">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {isWorking ? <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-[#FF1838]" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-white">{agent.name}</span>
                <span className="block truncate text-[10px] text-zinc-500">{agent.role}</span>
              </span>
              <PulseBars active={isWorking} />
            </motion.button>
          );
        })}
      </div>
      <div className="mt-auto hidden rounded-2xl border border-white/8 bg-white/[0.025] p-3 lg:block">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Orquestrador
        </div>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">Distribuindo tarefas e aguardando suas decisões.</p>
      </div>
    </aside>
  );
}

function LiveMonitor({ publicMode }: { publicMode: boolean }) {
  return (
    <aside className="border-t border-white/10 bg-[#0A0A0B] p-4 lg:border-t-0 lg:border-l lg:p-3" aria-label="Agentes trabalhando">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF1838] shadow-[0_0_12px_rgba(255,24,56,.8)]" />
          <span className="text-xs font-semibold text-white">Agentes trabalhando</span>
        </div>
        <PulseBars />
      </div>
      <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/10 bg-[#0C0C0D] p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF1838]/40 bg-black/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF1838]" /> Live
          </span>
          <span className="text-[10px] text-zinc-400">{publicMode ? 'Demonstração' : 'Ao vivo'}</span>
        </div>
        <div className="mb-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <motion.i
              className="block h-full rounded-full bg-[#FF1838]"
              initial={{ width: '8%' }}
              animate={{ width: ['8%', '52%', '34%', '68%', '48%'] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            />
          </div>
          <span className="mt-1.5 block text-[10px] text-zinc-500">Produção em andamento</span>
        </div>
        <div className="space-y-2">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-white/[0.025] p-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black text-zinc-300">
                {[ImageIcon, Activity, FileText][idx] && (() => { const Icon = [ImageIcon, Activity, FileText][idx]; return <Icon className="h-3 w-3" aria-hidden="true" />; })()}
              </span>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-semibold text-white">{['Cena 01 — Abertura', 'Roteiro — Draft', 'Storyboard — Frame 3'][idx]}</span>
                <span className="block truncate text-[9px] text-zinc-500">{['Renderizando', 'Revisando texto', 'Montando composição'][idx]}</span>
              </div>
              <motion.span
                className="h-1.5 w-1.5 rounded-full bg-[#FF1838]"
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 1.5, repeat: Infinity, delay: idx * 0.3 }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {DEMO_AGENTS.map((agent, index) => (
          <motion.div
            key={agent.name}
            animate={agent.status === 'working' ? { borderColor: ['rgba(255,255,255,.08)', 'rgba(255,24,56,.35)', 'rgba(255,255,255,.08)'] } : undefined}
            transition={{ duration: 2.4, repeat: Infinity }}
            className="flex items-center gap-2.5 rounded-2xl border border-white/8 bg-white/[0.025] p-2.5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black text-zinc-300">
              <agent.icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[11px] font-semibold text-white">{agent.name}</span>
              <span className="block truncate text-[10px] text-zinc-500">{agent.role}</span>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.i
                className="block h-full rounded-full bg-[#FF1838]"
                initial={{ width: `${Math.max(6, agent.progress - 10)}%` }}
                animate={agent.status === 'working' ? { width: [`${Math.max(6, agent.progress - 8)}%`, `${agent.progress}%`, `${Math.max(6, agent.progress - 4)}%`] } : { width: `${agent.progress}%` }}
                transition={agent.status === 'working' ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.5 }}
              />
              </div>
            </div>
            {index === 0 ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF1838]" /> : <span className="text-[10px] text-zinc-600">{agent.status === 'idle' ? '—' : `${agent.progress}%`}</span>}
          </motion.div>
        ))}
      </div>
    </aside>
  );
}

function DeliveryCard({ delivery, onDecision }: { delivery: Delivery; onDecision: (id: string, status: 'approved' | 'rejected') => void }) {
  const [comment, setComment] = useState('');
  const decided = delivery.status !== 'pending';
  return (
    <motion.div layout initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#FF1838]/40 bg-[#FF1838]/10 text-[#FF1838]">
          <BotIcon />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">{delivery.agent}</span>
            <span className="text-[11px] text-zinc-500">{delivery.role}</span>
            <span className="text-[10px] text-zinc-600">{timeLabel()}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{delivery.text}</p>
          {delivery.image ? (
            <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-black">
              <img src={delivery.image} alt="Entrega visual do agente" className="max-h-[300px] w-full object-cover grayscale-[.15]" />
              <button type="button" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-sm" aria-label="Ver imagem">
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
          <p className="mt-3 text-xs font-medium text-zinc-500">{decided ? (delivery.status === 'approved' ? 'Entrega aprovada' : 'Ajustes solicitados') : 'Aguardando sua decisão'}</p>
          {!decided ? (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button type="button" onClick={() => onDecision(delivery.id, 'approved')} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FF1838] px-4 py-2.5 text-xs font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#e91432]">
                <Check className="h-3.5 w-3.5" aria-hidden="true" /> Aprovar
              </button>
              <button type="button" onClick={() => onDecision(delivery.id, 'rejected')} className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-[#FF1838]/50 hover:text-white">
                <X className="h-3.5 w-3.5" aria-hidden="true" /> Não aprovar
              </button>
            </div>
          ) : null}
          {delivery.status === 'rejected' ? (
            <div className="mt-3 flex gap-2">
              <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="O que precisa mudar?" className="min-w-0 flex-1 rounded-full border border-white/10 bg-black/40 px-4 py-2.5 text-xs text-white outline-none placeholder:text-zinc-600 focus:border-[#FF1838]/50" />
              <button type="button" onClick={() => setComment('')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF1838] text-white" aria-label="Enviar comentário">
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

function BotIcon() {
  return <span className="text-sm font-bold">AI</span>;
}

export function AgentOrchestrationChat({ title, description, onBack, children, footer, demo = false }: Props) {
  const [deliveries, setDeliveries] = useState<Delivery[]>(demo ? DEMO_DELIVERIES : []);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'chat' | 'history'>('chat');
  const starterPrompts = ['Organizar uma decisão', 'Criar uma campanha', 'Analisar um documento'];

  const remaining = useMemo(() => deliveries.filter((item) => item.status === 'pending').length, [deliveries]);
  const decide = (id: string, status: 'approved' | 'rejected') => {
    setDeliveries((items) => items.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  const sendMessage = () => {
    const text = message.trim();
    if (!text) return;
    setHistory((items) => [...items, text]);
    setMessage('');
  };

  const downloadConversation = () => {
    const lines = [
      `Conversa: ${title}`,
      description,
      '',
      'ORQUESTRADOR',
      'Distribuí o pedido entre os agentes. Eles vão apresentar cada entrega aqui para sua aprovação.',
      '',
      ...deliveries.flatMap((delivery) => [
        `${delivery.agent} — ${delivery.role}`,
        delivery.text,
        `Status: ${delivery.status === 'pending' ? 'Aguardando aprovação' : delivery.status === 'approved' ? 'Aprovada' : 'Ajustes solicitados'}`,
        '',
      ]),
      ...history.map((item) => `Você: ${item}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `clauthor-${title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/(^-|-$)/g, '') || 'conversa'}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#080808] text-white shadow-[0_25px_80px_-45px_rgba(255,24,56,.5)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,24,56,.06),transparent_38%)]" />
      <div className="relative grid lg:grid-cols-[190px_minmax(0,1fr)_280px]">
        <AgentRail publicMode={demo} />

        <main className="flex min-h-[620px] min-w-0 flex-col bg-[#080808]">
          <header className="flex items-center gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
            {onBack ? (
              <button type="button" onClick={onBack} className="rounded-full border border-white/10 p-2 text-zinc-400 transition-colors hover:text-white" aria-label="Voltar">
                <ChevronRight className="h-4 w-4 rotate-180" aria-hidden="true" />
              </button>
            ) : null}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-semibold text-white sm:text-base">{title}</h2>
              <p className="mt-1 truncate text-xs text-zinc-500">{description}</p>
            </div>
            <button type="button" onClick={downloadConversation} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1.5 text-[10px] font-semibold text-zinc-400 transition-colors hover:border-[#FF1838]/40 hover:text-white sm:px-3" aria-label="Baixar conversa e entregas">
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Baixar
            </button>
            <span className="hidden items-center gap-1.5 rounded-full border border-[#FF1838]/30 bg-[#FF1838]/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#FF6B7E] sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF1838]" /> Live
            </span>
          </header>

          <div className="flex items-center gap-1 border-b border-white/8 px-4 sm:px-6">
            <button type="button" onClick={() => setActiveTab('chat')} className={cn('inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors', activeTab === 'chat' ? 'border-[#FF1838] text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300')}>
              <MessageSquare className="h-4 w-4" aria-hidden="true" /> Chat de aprovação
              {remaining > 0 ? <span className="rounded-full bg-[#FF1838]/15 px-1.5 py-0.5 text-[10px] text-[#FF6B7E]">{remaining}</span> : null}
            </button>
            <button type="button" onClick={() => setActiveTab('history')} className={cn('inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition-colors', activeTab === 'history' ? 'border-[#FF1838] text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300')}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Histórico
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
            {activeTab === 'chat' ? (
              <>
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 rounded-2xl border border-[#FF1838]/15 bg-[#FF1838]/[0.045] p-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#FF6B7E]"><ClauthorLivingOrb size={24} /></span>
                  <div>
                    <p className="text-xs font-semibold text-white">Orquestrador</p>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-300">Distribuí o pedido entre os agentes. Eles vão apresentar cada entrega aqui para sua aprovação.</p>
                  </div>
                </motion.div>
                {children}
                <AnimatePresence initial={false}>
                  {deliveries.map((delivery) => <DeliveryCard key={delivery.id} delivery={delivery} onDecision={decide} />)}
                </AnimatePresence>
                {demo ? (
                  <div className="flex gap-3 rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black text-[10px] font-bold text-zinc-300">VOCÊ</span>
                    <p className="text-sm leading-relaxed text-zinc-400">Escreva uma instrução para pedir mudanças, comparar uma ideia ou iniciar uma nova tarefa.</p>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">Decisões recentes</p>
                {history.length === 0 && deliveries.every((item) => item.status === 'pending') ? <p className="rounded-2xl border border-dashed border-white/10 p-5 text-sm text-zinc-500">As aprovações e comentários aparecerão aqui.</p> : null}
                {deliveries.filter((item) => item.status !== 'pending').map((item) => (
                  <div key={item.id} className="flex items-center gap-3 rounded-2xl border border-white/8 p-4 text-sm text-zinc-300"><CheckCircle2 className="h-4 w-4 text-[#FF1838]" aria-hidden="true" /> {item.agent}: {item.status === 'approved' ? 'aprovado' : 'ajustes solicitados'}</div>
                ))}
                {history.map((item, i) => <div key={`${item}-${i}`} className="rounded-2xl border border-white/8 p-4 text-sm text-zinc-300">Você: {item}</div>)}
              </div>
            )}
          </div>

          <div className="border-t border-white/10 p-3 sm:p-4">
            {footer ? <div className="mb-3">{footer}</div> : null}
            <div className="mb-2 flex flex-wrap gap-1.5">
              {starterPrompts.map((prompt) => (
                <button key={prompt} type="button" onClick={() => setMessage(prompt)} className="rounded-full border border-white/10 bg-white/[0.025] px-2.5 py-1.5 text-[10px] font-medium text-zinc-400 transition-all hover:-translate-y-0.5 hover:border-[#FF1838]/40 hover:bg-[#FF1838]/[0.08] hover:text-white">
                  {prompt}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2 transition-colors focus-within:border-[#FF1838]/40">
              <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-white/5 hover:text-white" aria-label="Anexar arquivo">
                <Paperclip className="h-4 w-4" aria-hidden="true" />
              </button>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} rows={1} placeholder="Digite sua decisão ou comentário..." className="max-h-28 min-h-10 flex-1 resize-none bg-transparent px-1 py-2.5 text-sm text-white outline-none placeholder:text-zinc-600" />
              <button type="button" onClick={sendMessage} disabled={!message.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF1838] text-white transition-all hover:bg-[#e91432] disabled:opacity-30" aria-label="Enviar mensagem">
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 hidden text-[10px] text-zinc-600 sm:block">Enter para enviar · Shift+Enter para nova linha</p>
          </div>
        </main>

        <LiveMonitor publicMode={demo} />
      </div>
    </section>
  );
}
