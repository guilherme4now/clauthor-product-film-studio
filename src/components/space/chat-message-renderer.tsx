import { useState, type ReactNode } from 'react';
import { Check, Copy, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import {
  exportDeliverableAsExcel,
  exportDeliverableAsPdf,
  exportDeliverableAsWord,
} from '@/lib/chat/export-deliverable';

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--text)', textDecoration: 'underline', textUnderlineOffset: '3px' }}
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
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
  | { type: 'divider' }
  | { type: 'callout'; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'steps'; items: Array<{ num: string; text: string }> }
  | { type: 'bullets'; items: string[] }
  | { type: 'paragraph'; text: string };

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(trimmed);
}

export function parseMessageBlocks(raw: string): ParsedBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Horizontal rule (--- or ***)
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      blocks.push({ type: 'divider' });
      i++;
      continue;
    }

    // Detect Manus-style step/status lead ("Passo 2 de 3 · ...", "Passo 3 em andamento · ...")
    const stepMatch = line.match(/^(Passo \d+ de \d+|Passo \d+ em andamento)\s*[·:—-]\s*(.+)$/i);
    if (stepMatch) {
      blocks.push({ type: 'status', tag: stepMatch[1], body: stepMatch[2] });
      i++;
      continue;
    }

    // Markdown heading (### Title or ## Title)
    const headMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headMatch) {
      blocks.push({ type: 'heading', text: headMatch[1] });
      i++;
      continue;
    }

    // Callout / blockquote (> ...)
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'callout', text: quoteLines.join(' ') });
      continue;
    }

    // Markdown table (| H1 | H2 | followed by | --- | --- |)
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparator(lines[i])) {
        const cells = splitTableRow(lines[i]);
        if (cells.length > 0) rows.push(cells);
        i++;
      }
      if (headers.length > 0) {
        blocks.push({ type: 'table', headers, rows });
        continue;
      }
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
      !/^(-{3,}|\*{3,})$/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^[-•*]\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) &&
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
 * step timelines, tables, callouts, slide dividers, copy & 1-click export.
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
  const isExportableDocument =
    text.length >= 360 || blocks.filter((b) => b.type === 'heading' || b.type === 'table').length >= 2;

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="ms-prose">
      {blocks.map((block, idx) => {
        if (block.type === 'divider') {
          return <hr key={idx} className="ms-prose-divider" />;
        }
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
        if (block.type === 'callout') {
          return (
            <blockquote key={idx} className="ms-prose-callout">
              {renderInline(block.text)}
            </blockquote>
          );
        }
        if (block.type === 'table') {
          return (
            <div key={idx} className="ms-prose-table-wrap">
              <table className="ms-prose-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx}>{renderInline(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx}>{renderInline(row[cIdx] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
        {isExportableDocument && (
          <>
            <button
              type="button"
              className="ms-prose-copy-btn"
              onClick={() => exportDeliverableAsPdf(text)}
              aria-label="Exportar como PDF"
              title="Salvar / imprimir como PDF"
            >
              <Printer size={12} />
              <span>PDF</span>
            </button>
            <button
              type="button"
              className="ms-prose-copy-btn"
              onClick={() => exportDeliverableAsWord(text)}
              aria-label="Exportar como Word"
              title="Baixar documento Word (.doc)"
            >
              <FileText size={12} />
              <span>Word</span>
            </button>
            <button
              type="button"
              className="ms-prose-copy-btn"
              onClick={() => exportDeliverableAsExcel(text)}
              aria-label="Exportar como Excel"
              title="Baixar planilha Excel (.csv)"
            >
              <FileSpreadsheet size={12} />
              <span>Excel</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
