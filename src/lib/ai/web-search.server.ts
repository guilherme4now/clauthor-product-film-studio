import { createServiceClient } from "@/lib/backend/clients.server";

export interface WebSearchSource {
  title: string;
  url: string;
  snippet: string;
}

export interface WebContextResult {
  sources: WebSearchSource[];
  provider: "tavily" | "serper" | "url-reader" | "none";
  contextBlock: string;
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^0\.0\.0\.0$/,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
  /\.local$/i,
  /\.internal$/i,
];

export function isSafePublicUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".")) return false;
    if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(host))) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>)"'\]}]+/gi) ?? [];
  const cleaned = matches.map((u) => u.replace(/[.,;:!?]+$/, "")).filter(isSafePublicUrl);
  return Array.from(new Set(cleaned)).slice(0, 2);
}

export function shouldTriggerWebSearch(message: string, force?: boolean): boolean {
  if (force) return true;
  const normalized = message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return /\b(hoje|agora|atual|atualmente|recente|recentes|ultima|ultimas|noticia|noticias|preco|precos|cotacao|dolar|tendencia|tendencias|pesquise|pesquisar|pesquisa na internet|busque|buscar na internet|buscar na web|google|concorrente|concorrentes|mercado atual|2025|2026)\b/.test(
    normalized,
  );
}

export function stripHtmlToReadableText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] ?? "").replace(/\s+/g, " ").trim();
  const withoutBlocks = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ");
  const text = withoutBlocks
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text };
}

async function fetchPublicUrlSummary(url: string): Promise<WebSearchSource | null> {
  if (!isSafePublicUrl(url)) return null;
  try {
    const resp = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "ClauthorBot/1.0 (+https://clauthor.com)",
        Accept: "text/html, text/plain, application/json;q=0.9",
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return null;
    const contentType = resp.headers.get("content-type") ?? "";
    const raw = (await resp.text()).slice(0, 120_000);
    if (contentType.includes("text/html")) {
      const { title, text } = stripHtmlToReadableText(raw);
      if (!text) return null;
      return {
        title: title || new URL(url).hostname,
        url,
        snippet: text.slice(0, 4000),
      };
    }
    return {
      title: new URL(url).hostname,
      url,
      snippet: raw.trim().slice(0, 4000),
    };
  } catch {
    return null;
  }
}

async function loadSearchApiKey(provider: "tavily" | "serper"): Promise<string | null> {
  const envKey =
    provider === "tavily" ? process.env.TAVILY_API_KEY?.trim() : process.env.SERPER_API_KEY?.trim();
  if (envKey) return envKey;
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from("api_keys_config")
      .select("config_data")
      .eq("id", provider)
      .maybeSingle();
    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    const key =
      typeof cfg.api_key === "string"
        ? cfg.api_key.trim()
        : typeof cfg.secret_key === "string"
          ? cfg.secret_key.trim()
          : "";
    return key || null;
  } catch {
    return null;
  }
}

async function searchWithTavily(query: string, apiKey: string): Promise<WebSearchSource[]> {
  try {
    const resp = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: query.slice(0, 350),
        search_depth: "basic",
        max_results: 5,
        include_answer: false,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    return (data.results ?? [])
      .filter((r) => r.url && r.content)
      .map((r) => ({
        title: (r.title || r.url || "Fonte").trim(),
        url: r.url!.trim(),
        snippet: r.content!.trim().slice(0, 900),
      }));
  } catch {
    return [];
  }
}

async function searchWithSerper(query: string, apiKey: string): Promise<WebSearchSource[]> {
  try {
    const resp = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: query.slice(0, 350),
        gl: "br",
        hl: "pt-br",
        num: 5,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      organic?: Array<{ title?: string; link?: string; snippet?: string }>;
    };
    return (data.organic ?? [])
      .filter((r) => r.link && r.snippet)
      .map((r) => ({
        title: (r.title || r.link || "Fonte").trim(),
        url: r.link!.trim(),
        snippet: r.snippet!.trim().slice(0, 900),
      }));
  } catch {
    return [];
  }
}

export function formatWebContextForPrompt(sources: WebSearchSource[]): string {
  if (sources.length === 0) return "";
  const today = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(new Date());
  const lines = sources.map(
    (s, idx) => `[${idx + 1}] ${s.title}\nURL: ${s.url}\nTrecho:\n${s.snippet}`,
  );
  return [
    `DADOS ATUAIS COLETADOS DA WEB EM ${today} (USE ESTES FATOS E CITE AS FONTES REAIS):`,
    ...lines,
    "Se alguma informação não estiver nas fontes acima, deixe claro sem inventar dados.",
  ].join("\n\n");
}

export async function gatherLiveWebContext(
  message: string,
  options?: { forceWebSearch?: boolean },
): Promise<WebContextResult> {
  const sources: WebSearchSource[] = [];
  let provider: WebContextResult["provider"] = "none";

  // 1. Direct URL reader — always works for public URLs pasted in the message
  const urls = extractUrlsFromText(message);
  if (urls.length > 0) {
    const fetched = await Promise.all(urls.map(fetchPublicUrlSummary));
    for (const item of fetched) {
      if (item) {
        sources.push(item);
        provider = "url-reader";
      }
    }
  }

  // 2. Live search API (Tavily or Serper) when requested or intent requires fresh info
  if (shouldTriggerWebSearch(message, options?.forceWebSearch)) {
    const tavilyKey = await loadSearchApiKey("tavily");
    if (tavilyKey) {
      const results = await searchWithTavily(message, tavilyKey);
      if (results.length > 0) {
        sources.push(...results);
        provider = "tavily";
      }
    } else {
      const serperKey = await loadSearchApiKey("serper");
      if (serperKey) {
        const results = await searchWithSerper(message, serperKey);
        if (results.length > 0) {
          sources.push(...results);
          provider = "serper";
        }
      }
    }
  }

  // Deduplicate by URL
  const uniqueSources = Array.from(new Map(sources.map((s) => [s.url, s])).values()).slice(0, 6);
  return {
    sources: uniqueSources,
    provider,
    contextBlock: formatWebContextForPrompt(uniqueSources),
  };
}
