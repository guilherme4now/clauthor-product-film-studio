export interface ExtractedAttachment {
  name: string;
  content: string;
}

const MAX_CHARS_PER_FILE = 12_000;
const MAX_TOTAL_CHARS = 24_000;

function stripXmlTags(xml: string): string {
  return xml
    .replace(/<\/w:p>/gi, "\n")
    .replace(/<\/w:tr>/gi, "\n")
    .replace(/<\/w:tc>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extracts `word/document.xml` from a DOCX (ZIP) ArrayBuffer using native DecompressionStream.
 */
async function extractDocxText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let offset = 0;

  while (offset + 30 < bytes.length) {
    // ZIP local file header signature: 0x04034b50
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const fileNameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    const entryName = new TextDecoder("utf-8").decode(
      bytes.subarray(nameStart, nameStart + fileNameLen),
    );

    if (
      entryName === "word/document.xml" &&
      compressedSize > 0 &&
      dataStart + compressedSize <= bytes.length
    ) {
      const slice = bytes.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) {
        const xml = new TextDecoder("utf-8", { fatal: false }).decode(slice);
        return stripXmlTags(xml);
      }
      if (compressionMethod === 8 && typeof DecompressionStream !== "undefined") {
        try {
          const ds = new DecompressionStream("deflate-raw");
          const writer = ds.writable.getWriter();
          void writer.write(slice);
          void writer.close();
          const out = await new Response(ds.readable).text();
          return stripXmlTags(out);
        } catch {
          return "";
        }
      }
      return "";
    }

    if (compressedSize === 0) break;
    offset = dataStart + compressedSize;
  }

  return "";
}

/**
 * Lightweight readable text extractor for searchable PDFs (parenthesized text operators).
 */
export function extractPdfTextFromBytes(bytes: Uint8Array): string {
  const rawLatin = new TextDecoder("latin1").decode(bytes);
  const runs = Array.from(rawLatin.matchAll(/\(([^()\\]{3,280})\)/g))
    .map((m) => m[1])
    .filter((s) => /[a-zA-ZÀ-ÿ0-9]{2,}/.test(s));
  if (runs.length < 2) return "";
  return runs.join(" ").replace(/\s+/g, " ").trim();
}

export async function extractAttachmentText(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();

  // Skip images/videos — they are visual assets, not text documents
  if (mime.startsWith("image/") || mime.startsWith("video/")) return "";

  if (
    mime.startsWith("text/") ||
    mime.includes("json") ||
    mime.includes("csv") ||
    mime.includes("xml") ||
    /\.(txt|md|csv|json|xml|html?|log)$/i.test(lower)
  ) {
    const raw = await file.text();
    return raw.trim().slice(0, MAX_CHARS_PER_FILE);
  }

  if (lower.endsWith(".docx") || mime.includes("wordprocessingml")) {
    const buf = await file.arrayBuffer();
    return (await extractDocxText(buf)).slice(0, MAX_CHARS_PER_FILE);
  }

  if (lower.endsWith(".pdf") || mime === "application/pdf") {
    const buf = await file.arrayBuffer();
    return extractPdfTextFromBytes(new Uint8Array(buf)).slice(0, MAX_CHARS_PER_FILE);
  }

  return "";
}

export async function extractAttachmentsForChat(files: File[]): Promise<ExtractedAttachment[]> {
  const results: ExtractedAttachment[] = [];
  let total = 0;

  for (const file of files.slice(0, 6)) {
    if (total >= MAX_TOTAL_CHARS) break;
    try {
      const extracted = await extractAttachmentText(file);
      if (!extracted) continue;
      const remaining = MAX_TOTAL_CHARS - total;
      const clipped = extracted.slice(0, Math.min(MAX_CHARS_PER_FILE, remaining));
      if (clipped.trim()) {
        results.push({ name: file.name, content: clipped });
        total += clipped.length;
      }
    } catch {
      // Ignore unreadable binary file gracefully
    }
  }

  return results;
}
