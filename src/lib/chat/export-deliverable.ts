function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInlineHtml(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noreferrer">$1</a>',
    );
}

export function markdownToCleanHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    if (/^-{3,}$/.test(line)) {
      out.push("<hr />");
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const lvl = Math.min(heading[1].length + 1, 4);
      out.push(`<h${lvl}>${formatInlineHtml(heading[2])}</h${lvl}>`);
      i += 1;
      continue;
    }

    if (line.startsWith("> ")) {
      out.push(`<blockquote>${formatInlineHtml(line.slice(2))}</blockquote>`);
      i += 1;
      continue;
    }

    // Markdown table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(parseCells(lines[i]));
        i += 1;
      }
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${formatInlineHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${formatInlineHtml(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      out.push(`<ul>${items.map((it) => `<li>${formatInlineHtml(it)}</li>`).join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      out.push(`<ol>${items.map((it) => `<li>${formatInlineHtml(it)}</li>`).join("")}</ol>`);
      continue;
    }

    out.push(`<p>${formatInlineHtml(line)}</p>`);
    i += 1;
  }

  return out.join("\n");
}

function buildPrintableDocumentHtml(markdown: string, title: string): string {
  const body = markdownToCleanHtml(markdown);
  const dateStr = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(new Date());
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { margin: 18mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; color: #111827; line-height: 1.6; font-size: 13px; max-width: 780px; margin: 0 auto; padding: 24px; }
  header { border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: baseline; }
  header h1 { font-size: 18px; margin: 0; letter-spacing: -0.02em; }
  header span { font-size: 11px; color: #6b7280; }
  h2 { font-size: 15px; margin: 20px 0 8px; color: #111827; }
  h3, h4 { font-size: 13.5px; margin: 16px 0 6px; color: #1f2937; }
  p { margin: 0 0 10px; }
  ul, ol { margin: 0 0 12px; padding-left: 20px; }
  li { margin-bottom: 4px; }
  blockquote { margin: 12px 0; padding: 10px 14px; border-left: 3px solid #111827; background: #f9fafb; color: #374151; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 12px; }
  th, td { border: 1px solid #d1d5db; padding: 8px 10px; text-align: left; }
  th { background: #f3f4f6; font-weight: 600; }
  code { background: #f3f4f6; padding: 2px 5px; border-radius: 4px; font-size: 12px; }
  hr { border: 0; border-top: 1px solid #e5e7eb; margin: 18px 0; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <span>ClauThor · ${dateStr}</span>
  </header>
  ${body}
</body>
</html>`;
}

function slugifyFilename(title: string): string {
  return (
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "clauthor-documento"
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Extracts Markdown tables into semicolon-delimited UTF-8 BOM CSV (Excel PT-BR friendly).
 * If no table exists, exports structured section/line rows cleanly.
 */
export function buildExcelCsvFromMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const rows: string[][] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.replace(/\*\*/g, "").trim());
      rows.push(parseCells(line));
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(parseCells(lines[i]));
        i += 1;
      }
      rows.push([]);
      continue;
    }
    i += 1;
  }

  if (rows.length === 0) {
    rows.push(["Seção", "Conteúdo"]);
    let currentSection = "Resumo";
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || /^-{3,}$/.test(trimmed)) continue;
      const heading = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (heading) {
        currentSection = heading[1].replace(/\*\*/g, "").trim();
        continue;
      }
      const clean = trimmed
        .replace(/^[-*•]\s+/, "")
        .replace(/^\d+\.\s+/, "")
        .replace(/^>\s+/, "")
        .replace(/\*\*/g, "");
      rows.push([currentSection, clean]);
    }
  }

  const escapeCsvCell = (cell: string) => `"${cell.replace(/"/g, '""')}"`;
  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(";")).join("\r\n");
  return `\uFEFF${csvBody}`;
}

export function exportDeliverableAsPdf(markdown: string, title = "Entrega ClauThor"): void {
  const html = buildPrintableDocumentHtml(markdown, title);
  const win = window.open("", "_blank", "width=900,height=740");
  if (!win) {
    // Fallback if popup is blocked: download printable HTML
    triggerDownload(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      `${slugifyFilename(title)}.html`,
    );
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    win.print();
  }, 250);
}

export function exportDeliverableAsWord(markdown: string, title = "Entrega ClauThor"): void {
  const html = buildPrintableDocumentHtml(markdown, title);
  const blob = new Blob(["\uFEFF", html], { type: "application/msword;charset=utf-8" });
  triggerDownload(blob, `${slugifyFilename(title)}.doc`);
}

export function exportDeliverableAsExcel(markdown: string, title = "Entrega ClauThor"): void {
  const csv = buildExcelCsvFromMarkdown(markdown);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  triggerDownload(blob, `${slugifyFilename(title)}.csv`);
}
