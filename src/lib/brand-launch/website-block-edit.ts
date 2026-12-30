import type { WebsiteBlock } from "./website";
import { validateSiteTextChanges } from "@/lib/templates/site-chat-edit";

type TextKey = "eyebrow" | "title" | "subtitle" | "body" | "ctaLabel";
const textKeys: [TextKey, string][] = [
  ["eyebrow", "Chamada acima do título"],
  ["title", "Título"],
  ["subtitle", "Subtítulo"],
  ["body", "Texto principal"],
  ["ctaLabel", "Texto do botão"],
];

type BlockField = {
  key: string;
  label: string;
  value: string;
  apply: (block: WebsiteBlock, value: string) => WebsiteBlock;
};

/** Stable, local bindings to the selected block only; never expose contacts, markup or structure to AI. */
export function websiteBlockFields(block: WebsiteBlock): BlockField[] {
  const fields: BlockField[] = [];
  const add = (label: string, value: string, apply: BlockField["apply"]) =>
    fields.push({ key: "t" + fields.length, label, value, apply });
  for (const [key, label] of textKeys)
    if (block[key] !== undefined) add(label, block[key]!, (b, v) => ({ ...b, [key]: v }));
  block.items?.forEach((item, index) => {
    add(`Item ${index + 1}: título`, item.title, (b, v) => ({
      ...b,
      items: b.items!.map((x, i) => (i === index ? { ...x, title: v } : x)),
    }));
    add(`Item ${index + 1}: descrição`, item.description, (b, v) => ({
      ...b,
      items: b.items!.map((x, i) => (i === index ? { ...x, description: v } : x)),
    }));
  });
  block.faqs?.forEach((item, index) => {
    add(`Pergunta ${index + 1}`, item.question, (b, v) => ({
      ...b,
      faqs: b.faqs!.map((x, i) => (i === index ? { ...x, question: v } : x)),
    }));
    add(`Resposta ${index + 1}`, item.answer, (b, v) => ({
      ...b,
      faqs: b.faqs!.map((x, i) => (i === index ? { ...x, answer: v } : x)),
    }));
  });
  return fields;
}

export function applyWebsiteBlockProposal(
  block: WebsiteBlock,
  changes: unknown,
): WebsiteBlock | null {
  if (block.kind === "testimonials") return null;
  const fields = websiteBlockFields(block);
  const validated = validateSiteTextChanges(changes, fields);
  return (
    validated?.reduce(
      (current, change) => fields.find((f) => f.key === change.key)!.apply(current, change.value),
      block,
    ) ?? null
  );
}
