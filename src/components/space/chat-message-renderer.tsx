import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(<code key={key++} className="ms-inline-code">{token.slice(1, -1)}</code>);
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

type ParsedBlock =
  | { type: 'status'; tag: string; body: string }
  | { type: 'heading'; text: string }
  | { type: 'steps'; items: Array<{ num: string; text: string }> }
  | { type: 'bullets'; items: string[] }
  | { type: 'paragraph'; text: string };

function parseMessageBlocks(raw: string): ParsedBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Detect Manus-style step/status lead ("Passo 2 de 3 · ...", "Álbum concluído! ...")
    const stepMatch = line.match(/^(Passo \d+ de \d+|Passo \d+ em andamento)\s*[·:—-]\s*(.+)$/i);
    if (stepMatch) {
      blocks.push({ type: 'status', tag: stepMatch[1], body: stepMatch[2] });
      i++;
      continue;
    }

    // Markdown heading (### Title or ## Title)
    const headMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headMatch) {
      blocks.push({ type: 'heading', text: headMatch[1] });
      i++;
      continue;
    }

    // Numbered steps (1. ..., 2. ...)
    if (/^\d+[.)]\s+/.test(line)) {
      const items: Array<{ num: string; text: string }> = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^(\d+)[.)]\s+(.+)$/);
        if (m) items.push({ num: m[1].padStart(2, '0'), text: m[2] });
        i++;
      }
      blocks.push({ type: 'steps', items });
      continue;
    }

    // Bullet points (- ..., • ..., * ...)
    if (/^[-•*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-•*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-•*]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'bullets', items });
      continue;
    }

    // Normal paragraph (merge consecutive plain lines)
    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^[-•*]\s+/.test(lines[i].trim()) &&
      !/^(Passo \d+ de \d+|Passo \d+ em andamento)\s*[·:—-]/i.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

/**
 * ChatGPT / Manus-grade structured message renderer with clean headings,
 * step timelines, inline formatting, and discreet copy action.
 */
export function ChatMessageBody({
  text,
  role,
}: {
  text: string;
  role: 'user' | 'assistant';
}) {
  const [copied, setCopied] = useState(false);

  if (role === 'user') {
    return <p className="ms-user-text">{text}</p>;
  }

  const blocks = parseMessageBlocks(text);

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="ms-prose">
      {blocks.map((block, idx) => {
        if (block.type === 'status') {
          return (
            <div key={idx} className="ms-prose-status">
              <span className="ms-prose-status-pill">
                <i aria-hidden="true" />
                {block.tag}
              </span>
              <p>{renderInline(block.body)}</p>
            </div>
          );
        }
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className="ms-prose-heading">
              {renderInline(block.text)}
            </h4>
          );
        }
        if (block.type === 'steps') {
          return (
            <ol key={idx} className="ms-prose-steps">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>
                  <span className="ms-prose-step-num">{item.num}</span>
                  <span>{renderInline(item.text)}</span>
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === 'bullets') {
          return (
            <ul key={idx} className="ms-prose-bullets">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="ms-prose-p">
            {renderInline(block.text)}
          </p>
        );
      })}

      <div className="ms-prose-actions">
        <button
          type="button"
          className="ms-prose-copy-btn"
          onClick={handleCopy}
          aria-label="Copiar mensagem"
          title="Copiar mensagem"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>
    </div>
  );
}
