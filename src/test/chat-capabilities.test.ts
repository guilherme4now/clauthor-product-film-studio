import { describe, expect, it } from "vitest";
import {
  extractUrlsFromText,
  isSafePublicUrl,
  shouldTriggerWebSearch,
  stripHtmlToReadableText,
} from "@/lib/ai/web-search.server";
import { extractPdfTextFromBytes } from "@/lib/chat/attachment-extract";
import { buildExcelCsvFromMarkdown, markdownToCleanHtml } from "@/lib/chat/export-deliverable";

describe("web-search.server helpers", () => {
  it("blocks localhost and private IPs while allowing public HTTPS URLs", () => {
    expect(isSafePublicUrl("https://clauthor.com/blog")).toBe(true);
    expect(isSafePublicUrl("http://localhost:3000/secret")).toBe(false);
    expect(isSafePublicUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafePublicUrl("http://192.168.1.10/")).toBe(false);
    expect(isSafePublicUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafePublicUrl("file:///etc/passwd")).toBe(false);
  });

  it("extracts up to 2 deduplicated public URLs from messages", () => {
    const urls = extractUrlsFromText(
      "Analise https://exemplo.com/a, http://localhost:8080/x e https://exemplo.com/b.",
    );
    expect(urls).toEqual(["https://exemplo.com/a", "https://exemplo.com/b"]);
  });

  it("detects when live web search should run", () => {
    expect(shouldTriggerWebSearch("Qual o preço atual do dólar hoje?")).toBe(true);
    expect(shouldTriggerWebSearch("Pesquise tendências de marketing 2026")).toBe(true);
    expect(shouldTriggerWebSearch("Escreva um e-mail de boas-vindas")).toBe(false);
    expect(shouldTriggerWebSearch("Escreva um e-mail", true)).toBe(true);
  });

  it("strips scripts and tags into readable HTML text", () => {
    const res = stripHtmlToReadableText(
      "<html><head><title>Loja X</title><script>alert(1)</script></head><body><h1>Oferta</h1><p>Desconto real</p></body></html>",
    );
    expect(res.title).toBe("Loja X");
    expect(res.text).toContain("Oferta");
    expect(res.text).toContain("Desconto real");
    expect(res.text).not.toContain("alert");
  });
});

describe("attachment-extract helpers", () => {
  it("extracts readable text runs from searchable PDF bytes", () => {
    const fakePdf = new TextEncoder().encode(
      "%PDF-1.4 (Contrato de Prestacao de Servicos) Tj (Clausula Primeira: Prazo de 12 meses) Tj",
    );
    const text = extractPdfTextFromBytes(fakePdf);
    expect(text).toContain("Contrato de Prestacao de Servicos");
    expect(text).toContain("Clausula Primeira: Prazo de 12 meses");
  });
});

describe("export-deliverable helpers", () => {
  it("exports Markdown tables to UTF-8 BOM semicolon CSV for Excel", () => {
    const md = [
      "### Cronograma",
      "| Etapa | Prazo | Valor |",
      "| --- | --- | --- |",
      "| Diagnóstico | 3 dias | R$ 1.500 |",
      "| Execução | 10 dias | R$ 3.500 |",
    ].join("\n");

    const csv = buildExcelCsvFromMarkdown(md);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Etapa";"Prazo";"Valor"');
    expect(csv).toContain('"Diagnóstico";"3 dias";"R$ 1.500"');
  });

  it("renders headings, tables, and clickable links in printable HTML", () => {
    const html = markdownToCleanHtml(
      "### Resumo\nVeja [Fonte oficial](https://clauthor.com) agora.",
    );
    expect(html).toContain("<h4>Resumo</h4>");
    expect(html).toContain('href="https://clauthor.com"');
  });
});

describe("suggestChatActions", () => {
  it("guides users to the right ClauThor tool with 1-click cards", async () => {
    const { suggestChatActions } = await import("@/lib/chat/chat-action-suggestions");
    const carrossel = suggestChatActions("Quero criar um carrossel de vendas");
    expect(carrossel.some((a) => a.target === "creatives")).toBe(true);

    const whatsapp = suggestChatActions("Como conectar meu WhatsApp nos agentes?");
    expect(whatsapp.some((a) => a.target === "whatsapp")).toBe(true);

    const brandKit = suggestChatActions("Onde salvo meu logo e brand kit?");
    expect(brandKit.some((a) => a.target === "account")).toBe(true);

    const support = suggestChatActions("Preciso falar com o suporte sobre um chamado");
    expect(support.some((a) => a.target === "support")).toBe(true);

    // Excludes the view the user is already on
    const alreadyInAccount = suggestChatActions("Onde salvo meu brand kit?", "", "account");
    expect(alreadyInAccount.some((a) => a.target === "account")).toBe(false);
  });
});

describe("credit-alerts evaluators", () => {
  it("evaluates Admin API reserve warning and critical thresholds accurately", async () => {
    const { evaluateAdminReserveStatus, evaluateUserCreditStatus } =
      await import("@/lib/alerts/credit-alerts");

    expect(
      evaluateAdminReserveStatus({
        reserveTotal: 1_000_000,
        consumedTotal: 500_000,
        available: 500_000,
      }).level,
    ).toBe("ok");
    expect(
      evaluateAdminReserveStatus({
        reserveTotal: 1_000_000,
        consumedTotal: 850_000,
        available: 150_000,
      }).level,
    ).toBe("warning");
    expect(
      evaluateAdminReserveStatus({
        reserveTotal: 1_000_000,
        consumedTotal: 980_000,
        available: 20_000,
      }).level,
    ).toBe("critical");

    expect(evaluateUserCreditStatus({ tokenPercent: 50, credits: 5 }).level).toBe("ok");
    expect(evaluateUserCreditStatus({ tokenPercent: 85, credits: 5 }).level).toBe("warning");
    expect(evaluateUserCreditStatus({ tokenPercent: 97, credits: 5 }).level).toBe("critical");
    expect(evaluateUserCreditStatus({ tokenPercent: 20, credits: 1 }).level).toBe("warning");
  });
});
