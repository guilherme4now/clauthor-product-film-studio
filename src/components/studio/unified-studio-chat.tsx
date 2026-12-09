import "@/styles/onboarding-unified.css";
import { FormEvent, useEffect, useRef, useState } from "react";
import { MessageSquare, Send, Sparkles, X } from "lucide-react";
import { ChatMessageBody } from "@/components/space/chat-message-renderer";
import { appendUnifiedConversation, loadOnboardingSession } from "@/lib/onboarding/unified-session";
import type { WorkspaceConversationMessage } from "@/lib/workspace-conversation";

export interface UnifiedStudioChatProps {
  albumContextLabel?: string;
  currentStepLabel?: string;
  onPromptCaptured?: (prompt: string) => void;
  onRequestSaveAccount?: () => void;
}

const STUDIO_QUICK_PROMPTS = [
  "Quero ajustar o estilo das fotos do meu álbum",
  "Criar legendas prontas para Instagram e WhatsApp",
  "Quero transformar uma foto do álbum em vídeo animado",
];

function buildContextualStudioReply(userText: string, albumContextLabel?: string): string {
  const lower = userText.toLowerCase();
  const ctx = albumContextLabel ? ` no **${albumContextLabel}**` : " no seu álbum";

  if (
    lower.includes("vídeo") ||
    lower.includes("video") ||
    lower.includes("animar") ||
    lower.includes("reel")
  ) {
    return `Anotei sua ideia de vídeo${ctx}! Assim que você salvar sua conta, abrimos o seu álbum no painel com essa instrução já na conversa para gerar a animação em HD sem começar de novo.`;
  }
  if (
    lower.includes("legenda") ||
    lower.includes("texto") ||
    lower.includes("copy") ||
    lower.includes("whatsapp")
  ) {
    return `Perfeito — registrei o pedido de legendas e textos comerciais${ctx}. Quando salvar suas criações, o mesmo chat no painel continua exatamente daqui com todo esse contexto.`;
  }
  if (
    lower.includes("estilo") ||
    lower.includes("fundo") ||
    lower.includes("luz") ||
    lower.includes("cenário") ||
    lower.includes("cenario")
  ) {
    return `Direção de arte anotada${ctx}: "${userText}". Suas preferências e referências ficam salvas automaticamente para continuarem ativas no painel principal.`;
  }
  return `Entendido! Salvei sua instrução${ctx} no chat unificado do Clauthor. Você pode continuar configurando seu álbum aqui — quando criar sua conta rápida, toda esta conversa vai com você para o painel.`;
}

/**
 * Unified chat inside /estudio using the exact same message model (`WorkspaceConversationMessage`),
 * renderer (`ChatMessageBody`), and persistent session (`unified-session.ts`) as `/space`.
 * Desktop: compact docked card. Mobile: floating pill opening a sleek drawer.
 */
export function UnifiedStudioChat({
  albumContextLabel = "Álbum de Natal",
  currentStepLabel,
  onPromptCaptured,
  onRequestSaveAccount,
}: UnifiedStudioChatProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<WorkspaceConversationMessage[]>(() => {
    const existing = loadOnboardingSession().conversation;
    return existing;
  });
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    appendUnifiedConversation("user", trimmed);
    onPromptCaptured?.(trimmed);
    const reply = buildContextualStudioReply(trimmed, albumContextLabel);
    const updated = appendUnifiedConversation("assistant", reply);
    setMessages(updated);
    setInput("");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="cl-unified-chat-root" aria-label="Chat unificado do Estúdio">
      {!open ? (
        <button
          type="button"
          className="cl-unified-chat-launcher"
          onClick={() => setOpen(true)}
          aria-expanded="false"
        >
          <span className="cl-unified-chat-launcher-icon" aria-hidden="true">
            <MessageSquare size={16} />
          </span>
          <span className="cl-unified-chat-launcher-copy">
            <strong>Chat IA do Estúdio</strong>
            <small>
              {messages.length > 0
                ? `${messages.length} msgs salvas`
                : "Ajuste seu álbum por texto"}
            </small>
          </span>
        </button>
      ) : (
        <div className="cl-unified-chat-panel" role="region" aria-label="Assistente do Estúdio">
          <div className="cl-unified-chat-head">
            <div className="cl-unified-chat-head-title">
              <Sparkles size={15} aria-hidden="true" />
              <div>
                <strong>Chat Unificado · Clauthor</strong>
                <span>
                  {currentStepLabel
                    ? `${albumContextLabel} · ${currentStepLabel}`
                    : albumContextLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="cl-unified-chat-close"
              onClick={() => setOpen(false)}
              aria-label="Minimizar chat"
            >
              <X size={16} />
            </button>
          </div>

          <div ref={listRef} className="cl-unified-chat-messages">
            {messages.length === 0 ? (
              <div className="cl-unified-chat-empty">
                <p>
                  Peça ajustes de estilo, legendas ou ideias para o seu{" "}
                  <strong>{albumContextLabel}</strong>. Tudo o que você escrever aqui continua salvo
                  no chat do painel depois do cadastro.
                </p>
                <div className="cl-unified-chat-chips">
                  {STUDIO_QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="cl-unified-chat-chip"
                      onClick={() => sendMessage(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`cl-unified-chat-bubble ${msg.role === "user" ? "is-user" : "is-assistant"}`}
                >
                  <ChatMessageBody text={msg.text} role={msg.role} />
                </div>
              ))
            )}
          </div>

          {onRequestSaveAccount && messages.length > 0 && (
            <div className="cl-unified-chat-save-bar">
              <span>Quer salvar esta conversa e seu álbum?</span>
              <button type="button" onClick={onRequestSaveAccount}>
                Salvar conta rápida
              </button>
            </div>
          )}

          <form className="cl-unified-chat-form" onSubmit={handleSubmit}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Descreva ajustes ou peça ideias para o álbum…"
              aria-label="Mensagem para o chat do estúdio"
            />
            <button type="submit" disabled={!input.trim()} aria-label="Enviar mensagem">
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
