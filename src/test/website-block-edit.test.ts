import { describe, it, expect } from "vitest";
import {
  applyWebsiteBlockProposal,
  websiteBlockFields,
} from "@/lib/brand-launch/website-block-edit";
import type { WebsiteBlock } from "@/lib/brand-launch/website";

describe("edição localizada de blocos", () => {
  const block: WebsiteBlock = {
    id: "contato",
    kind: "contact",
    label: "Contato",
    enabled: true,
    title: "Título",
    subtitle: "Subtítulo",
    whatsappNumber: "5511999999999",
    contactEmail: "real@example.com",
  };
  it("allows a validated text change and preserves contacts and structure", () => {
    const fields = websiteBlockFields(block);
    expect(fields.map((f) => f.label)).toEqual(["Título", "Subtítulo"]);
    expect(
      applyWebsiteBlockProposal(block, [{ key: fields[0]!.key, value: "Título novo" }]),
    ).toEqual({ ...block, title: "Título novo" });
    expect(block.title).toBe("Título");
    expect(applyWebsiteBlockProposal(block, [{ key: "t99", value: "Injetado" }])).toBeNull();
    expect(
      applyWebsiteBlockProposal(block, [
        { key: "t0", value: "A" },
        { key: "t0", value: "B" },
      ]),
    ).toBeNull();
  });
  it("edits a nested FAQ or item without affecting neighbors, and refuses invented testimonials", () => {
    const faq: WebsiteBlock = {
      id: "faq",
      kind: "faq",
      label: "FAQ",
      enabled: true,
      faqs: [
        { question: "P1", answer: "R1" },
        { question: "P2", answer: "R2" },
      ],
    };
    expect(applyWebsiteBlockProposal(faq, [{ key: "t3", value: "Nova resposta" }])?.faqs).toEqual([
      faq.faqs![0],
      { question: "P2", answer: "Nova resposta" },
    ]);
    const testimonial: WebsiteBlock = {
      id: "testimonials",
      kind: "testimonials",
      label: "Depoimentos",
      enabled: true,
      title: "Depoimentos",
      items: [{ title: "Cliente", description: "Depoimento real" }],
    };
    expect(applyWebsiteBlockProposal(testimonial, [{ key: "t0", value: "Inventado" }])).toBeNull();
  });
});

import { createCustomSiteBlock,insertCustomSiteBlock } from "@/lib/templates/custom-site-block";
it("creates new blocks without changing existing blocks and allows editing their contents with IA",()=>{
  const footer:WebsiteBlock={id:'footer',kind:'footer',label:'Rodapé',enabled:true};
  const block=createCustomSiteBlock('cards','abc');
  const original=[footer];
  const result=insertCustomSiteBlock(original,block);
  expect(result.map(b=>b.kind)).toEqual(['custom','footer']);
  expect(original).toEqual([footer]);
  expect(applyWebsiteBlockProposal(block,[{key:'t2',value:'Atendimento personalizado'}])?.items?.[0].title).toBe('Atendimento personalizado');
  expect(insertCustomSiteBlock(result,block)).toEqual(result);
});
