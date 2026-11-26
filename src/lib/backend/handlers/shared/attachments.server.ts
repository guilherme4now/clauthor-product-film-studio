import { serviceFetch } from "./supabase-http.server";
import { geminiFetch } from "./gateway-fetch.server";

export const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_TEXT_CHARS = 20000;
const TEXT_EXTENSIONS = new Set(["txt", "csv", "md"]);
const PDF_EXTENSION = "pdf";
const BUCKET = "squad-attachments";

export interface AttachmentRef {
  path: string;
  name: string;
}

export interface AttachmentSummary {
  name: string;
  status: "analyzed" | "stored_only";
  note: string;
}

export function parseAttachmentRefs(raw: unknown, userId: string): AttachmentRef[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_ATTACHMENTS) return null;
  const refs: AttachmentRef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const { path, name } = item as Record<string, unknown>;
    if (typeof path !== "string" || typeof name !== "string") return null;
    if (!path.startsWith(`${userId}/`) || path.includes("..") || path.startsWith("/") || path.length > 300) return null;
    refs.push({ path, name: name.replace(/[\u0000-\u001f]/g, "").substring(0, 200) || "arquivo" });
  }
  return refs;
}

async function extractPdfViaGemini(base64: string, fileName: string): Promise<string | null> {
  try {
    const resp = await geminiFetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "Extraia fielmente o conteúdo completo deste documento PDF em português, preservando cláusulas, partes, valores, prazos, multas, obrigações, rescisão e foro para auditoria jurídica.",
          }],
        },
        contents: [
          {
            role: "user",
            parts: [
              { text: `Documento anexado: ${fileName}. Extraia todo o texto e cláusulas relevantes.` },
              { inlineData: { mimeType: "application/pdf", data: base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const extracted = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("\n")
      .trim();
    return extracted ? extracted.substring(0, MAX_ATTACHMENT_TEXT_CHARS) : null;
  } catch {
    return null;
  }
}

export async function loadAttachmentContext(
  refs: AttachmentRef[],
  supabaseUrl: string,
): Promise<{ context: string; summary: AttachmentSummary[] }> {
  const summary: AttachmentSummary[] = [];
  const sections: string[] = [];
  const serviceHeaders = { "Content-Type": "application/json" };

  for (const ref of refs) {
    const ext = (ref.path.split(".").pop() ?? "").toLowerCase();
    const isText = TEXT_EXTENSIONS.has(ext);
    const isPdf = ext === PDF_EXTENSION;

    if (!isText && !isPdf) {
      summary.push({
        name: ref.name,
        status: "stored_only",
        note: "Arquivo recebido e guardado de forma privada. Envie em PDF, TXT, CSV ou MD para leitura automática.",
      });
      continue;
    }

    const signResp = await serviceFetch(`${supabaseUrl}/storage/v1/object/sign/${BUCKET}/${encodeURI(ref.path)}`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({ expiresIn: 300 }),
    });
    const signData = signResp.ok ? await signResp.json() as { signedURL?: string } : null;
    if (!signData?.signedURL) {
      summary.push({ name: ref.name, status: "stored_only", note: "Não foi possível abrir este arquivo para análise." });
      continue;
    }

    const fileResp = await fetch(`${supabaseUrl}/storage/v1${signData.signedURL}`);
    if (!fileResp.ok) {
      summary.push({ name: ref.name, status: "stored_only", note: "Não foi possível ler o conteúdo deste arquivo." });
      continue;
    }

    if (isPdf) {
      const buf = Buffer.from(await fileResp.arrayBuffer());
      const extracted = await extractPdfViaGemini(buf.toString("base64"), ref.name);
      if (!extracted) {
        summary.push({ name: ref.name, status: "stored_only", note: "PDF salvo, mas não foi possível extrair o texto automaticamente." });
        continue;
      }
      sections.push(`[Contrato/PDF: ${ref.name}]\n${extracted}`);
      summary.push({ name: ref.name, status: "analyzed", note: "PDF lido e incluído na análise jurídica." });
      continue;
    }

    const text = (await fileResp.text()).substring(0, MAX_ATTACHMENT_TEXT_CHARS);
    sections.push(`[Arquivo: ${ref.name}]\n${text}`);
    summary.push({ name: ref.name, status: "analyzed", note: "Conteúdo incluído na análise." });
  }

  return {
    context: sections.length > 0 ? `\n\n--- Arquivos anexados ---\n${sections.join("\n\n")}` : "",
    summary,
  };
}
