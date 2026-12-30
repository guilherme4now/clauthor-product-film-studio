import { ArrowRight, MessageSquare, Clock } from 'lucide-react';
import { conversationTitle, sameConversation, type ArchivedConversation } from '@/lib/chat/conversation-archive';
import type { WorkspaceConversationMessage } from '@/lib/workspace-conversation';

export function ConversationArchivePanel({ active, archives, search, onResume, onContinue, cloudStatus }: {
  cloudStatus?: 'loading' | 'ready' | 'error';
  active: WorkspaceConversationMessage[];
  archives: ArchivedConversation[];
  search: string;
  onResume: (entry: ArchivedConversation) => void;
  onContinue: () => void;
}) {
  const query = search.trim().toLocaleLowerCase('pt-BR');
  const matches = (messages: WorkspaceConversationMessage[]) => !query || messages.some(message => message.text.toLocaleLowerCase('pt-BR').includes(query));
  const archived = archives.filter(entry => !sameConversation(entry.messages, active) && matches(entry.messages));
  const showActive = active.length > 0 && matches(active);
  return <section className="mb-5 space-y-3 rounded-2xl border p-4 sm:p-5" aria-label="Suas conversas no chat">
    <div>
      <h2 className="text-base font-semibold">Suas conversas no chat</h2>
      <p className="mt-1 text-xs text-muted-foreground">{cloudStatus === 'ready' ? 'Histórico recente sincronizado com a nuvem, com até 40 mensagens por conversa.' : cloudStatus === 'loading' ? 'Sincronizando conversas com a nuvem…' : cloudStatus === 'error' ? 'Não foi possível sincronizar agora. As conversas salvas neste dispositivo continuam disponíveis.' : 'Até 30 conversas recentes neste dispositivo, com as últimas 40 mensagens de cada conversa.'}</p>
    </div>
    {showActive && <button type="button" onClick={onContinue} className="flex min-h-12 w-full items-center gap-3 rounded-xl border p-3 text-left hover:bg-muted/40">
      <MessageSquare size={18} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{conversationTitle(active)}</strong><span className="text-xs text-muted-foreground">Conversa atual</span></span>
      <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
    </button>}
    {archived.map(entry => <button key={entry.id} type="button" onClick={() => onResume(entry)} className="flex min-h-12 w-full items-center gap-3 rounded-xl border p-3 text-left hover:bg-muted/40">
      <Clock size={18} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{conversationTitle(entry.messages)}</strong><span className="text-xs text-muted-foreground">{new Date(entry.endedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {entry.messages.length} mensagens</span></span>
      <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
    </button>)}
    {!showActive && !archived.length && <p className="text-sm text-muted-foreground">{query ? 'Nenhuma conversa encontrada.' : 'Suas novas conversas aparecerão aqui quando você iniciar outro chat.'}</p>}
  </section>;
}
