import { serviceFetch } from "./supabase-http.server";
export const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_TEXT_CHARS = 20000;
const TEXT_EXTENSIONS = new Set(["txt", "csv", "md"]);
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

export async function loadAttachmentContext(
  refs: AttachmentRef[],
  supabaseUrl: string,
): Promise<{ context: string; summary: AttachmentSummary[] }> {
  const summary: AttachmentSummary[] = [];
  const sections: string[] = [];
  const serviceHeaders = { "Content-Type": "application/json" };

  for (const ref of refs) {
    const ext = (ref.path.split(".").pop() ?? "").toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) {
      summary.push({
        name: ref.name,
        status: "stored_only",
        note: "Arquivo recebido e guardado de forma privada. O conteudo deste tipo ainda nao e analisado nesta versao.",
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
      summary.push({ name: ref.name, status: "stored_only", note: "Nao foi possivel abrir este arquivo para analise." });
      continue;
    }

    const fileResp = await fetch(`${supabaseUrl}/storage/v1${signData.signedURL}`);
    if (!fileResp.ok) {
      summary.push({ name: ref.name, status: "stored_only", note: "Nao foi possivel ler o conteudo deste arquivo." });
      continue;
    }
    const text = (await fileResp.text()).substring(0, MAX_ATTACHMENT_TEXT_CHARS);
    sections.push(`[Arquivo: ${ref.name}]\n${text}`);
    summary.push({ name: ref.name, status: "analyzed", note: "Conteudo incluido na analise." });
  }

  return {
    context: sections.length > 0 ? `\n\n--- Arquivos anexados ---\n${sections.join("\n\n")}` : "",
    summary,
  };
}
