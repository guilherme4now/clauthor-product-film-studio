import { useEffect,useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Save, X } from "lucide-react";
import { proposeSiteTextEdits } from "@/lib/templates/site-chat-edit.functions";
import {
  applyWebsiteBlockProposal,
  websiteBlockFields,
} from "@/lib/brand-launch/website-block-edit";
import { prepareSiteImage } from "@/lib/templates/site-image-upload";
import { FREE_SITE_LAYOUTS, FREE_SITE_TONES, type FreeSiteDesign } from "@/lib/templates/custom-site-block";
import type { WebsiteBlock } from "@/lib/brand-launch/website";
import type { SiteTextChange } from "@/lib/templates/site-chat-edit";

const input =
  "w-full min-w-0 rounded-lg border border-white/15 bg-black/35 px-3 py-2 text-sm text-white";
const button =
  "min-h-10 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-white disabled:opacity-40";

export function WebsiteBlockEditor({
  block,
  brandName,
  busy,
  onSave,
  onClose,
  imageBudget = 450_000,
  requestedInstruction,
  brandImages,
}: {
  block: WebsiteBlock;
  brandName: string;
  busy: boolean;
  onSave: (block: WebsiteBlock) => Promise<void>;
  onClose: () => void;
  imageBudget?: number;
  requestedInstruction?:{id:number;text:string};
  brandImages?:Array<{label:string;load:()=>Promise<File>}>;
}) {
  const propose = useServerFn(proposeSiteTextEdits);
  const [draft, setDraft] = useState(block);
  const [instruction, setInstruction] = useState(requestedInstruction?.text??"");
  useEffect(()=>{if(requestedInstruction)setInstruction(requestedInstruction.text);},[requestedInstruction?.id]);
  const [proposal, setProposal] = useState<SiteTextChange[] | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const editable = websiteBlockFields(draft);
  const disabled = busy || working;
  const changeDesign = (patch:Partial<FreeSiteDesign>) => {
    if(!draft.design)return;
    change({...draft,design:{...draft.design,...patch},...(patch.layout==='cards'&&!draft.items?{items:[{title:'',description:''}]}:{}),...(patch.layout==='faq'&&!draft.faqs?{faqs:[{question:'',answer:''}]}:{})});
  };
  const loadImage = async(file:File|(()=>Promise<File>))=>{
    if(lock.current||disabled||!draft.design)return;
    lock.current=true;setWorking(true);setError("");
    try{const image=await prepareSiteImage(typeof file==="function"?await file():file,imageBudget);changeDesign({image});}
    catch(e){setError(e instanceof Error?e.message:"Não foi possível carregar a imagem.");}
    finally{lock.current=false;setWorking(false);}
  };
  const change = (next: WebsiteBlock) => {
    setDraft(next);
    setProposal(null);
    setError("");
  };
  const suggest = async () => {
    if (
      lock.current ||
      disabled ||
      !instruction.trim() ||
      !editable.length ||
      block.kind === "testimonials"
    )
      return;
    lock.current = true;
    setWorking(true);
    setError("");
    setProposal(null);
    try {
      let budget = 3600;
      const fields = editable.slice(0, 40).flatMap((field) => {
        if (budget <= 0) return [];
        const value = field.value.slice(0, Math.min(budget, 160));
        budget -= value.length;
        return [{ key: field.key, label: field.label.slice(0, 40), value }];
      });
      const res = await propose({
        data: {
          brand: brandName.slice(0, 120),
          instruction: instruction.trim().slice(0, 1200),
          fields,
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (
        !applyWebsiteBlockProposal(draft, res.changes) ||
        res.changes.some((c) => !fields.some((f) => f.key === c.key))
      ) {
        setError("A proposta não é válida. Nenhum texto foi alterado.");
        return;
      }
      setProposal(res.changes);
    } catch {
      setError("Não foi possível gerar a sugestão. Seus textos continuam preservados.");
    } finally {
      lock.current = false;
      setWorking(false);
    }
  };
  const save = async () => {
    if (lock.current || disabled) return;
    lock.current = true;
    setWorking(true);
    setError("");
    try {
      await onSave(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar a seção.");
    } finally {
      lock.current = false;
      setWorking(false);
    }
  };
  return (
    <section
      aria-label={"Editar seção " + block.label}
      className="space-y-3 rounded-xl border border-sky-400/25 bg-sky-500/[0.05] p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{block.label}</h4>
        <button
          type="button"
          className={button}
          disabled={disabled}
          onClick={onClose}
          aria-label="Fechar edição da seção"
        >
          <X size={15} />
        </button>
      </div>
      <label className="flex min-h-10 items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={draft.enabled}
          disabled={disabled || block.kind === "hero" || block.kind === "footer"}
          onChange={(e) => change({ ...draft, enabled: e.target.checked })}
        />{" "}
        Exibir seção no site
      </label>
      {draft.design&&<fieldset disabled={disabled} className="grid gap-3 border-b border-white/10 pb-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-white/75">Composição
          <select className={input} value={draft.design.layout} onChange={e=>changeDesign({layout:e.target.value as FreeSiteDesign['layout']})}>
            {FREE_SITE_LAYOUTS.map(value=><option key={value} value={value}>{({hero:'Abertura',split:'Texto e imagem',center:'Centralizado',cards:'Cards',faq:'Perguntas',cta:'Chamada para ação'})[value]}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs text-white/75">Fundo do bloco
          <select className={input} value={draft.design.tone} onChange={e=>changeDesign({tone:e.target.value as FreeSiteDesign['tone']})}>
            {FREE_SITE_TONES.map(value=><option key={value} value={value}>{({light:'Claro',dark:'Escuro',accent:'Cor da marca',soft:'Suave'})[value]}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs text-white/75 sm:col-span-2">Imagem do bloco
          <input className={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void loadImage(file);}}/>
        </label>
        {!!brandImages?.length&&<div className="flex flex-wrap gap-2 sm:col-span-2"><p className="w-full text-xs text-white/65">Usar imagem salva da marca</p>{brandImages.map(item=><button key={item.label} type="button" className={button} onClick={()=>void loadImage(item.load)}>{item.label}</button>)}</div>}
        {draft.design.image&&<div className="space-y-2 sm:col-span-2"><img src={draft.design.image} alt={draft.design.imageAlt||'Imagem do bloco'} className="max-h-28 rounded-lg object-contain"/><label className="block space-y-1 text-xs text-white/75">Descrição acessível da imagem<input className={input} maxLength={180} value={draft.design.imageAlt||''} onChange={e=>changeDesign({imageAlt:e.target.value})}/></label><button type="button" className={button} onClick={()=>changeDesign({image:undefined})}>Remover imagem</button></div>}
        <p className="text-xs text-white/60 sm:col-span-2">Salve a seção para ver as alterações na prévia. O botão de contato aparece depois que você cadastrar um canal real.</p>
      </fieldset>}
      {block.kind === "testimonials" && (
        <p className="text-xs text-white/65">
          Insira apenas depoimentos reais, autorizados por seus clientes. Não geramos depoimentos
          com IA.
        </p>
      )}
      <fieldset disabled={disabled} className="grid gap-3 sm:grid-cols-2">
        {editable.map((f) => (
          <label key={f.key} className="space-y-1 text-xs text-white/75">
            <span>{f.label}</span>
            <textarea
              rows={f.value.length > 100 ? 3 : 1}
              maxLength={800}
              className={input}
              value={f.value}
              onChange={(e) => change(f.apply(draft, e.target.value))}
            />
          </label>
        ))}
        {draft.kind === "contact" && (
          <>
            <label className="space-y-1 text-xs text-white/75">
              <span>WhatsApp (com DDI)</span>
              <input
                className={input}
                type="tel"
                value={draft.whatsappNumber ?? ""}
                onChange={(e) => change({ ...draft, whatsappNumber: e.target.value })}
              />
            </label>
            <label className="space-y-1 text-xs text-white/75">
              <span>E-mail real de contato</span>
              <input
                className={input}
                type="email"
                value={draft.contactEmail ?? ""}
                onChange={(e) => change({ ...draft, contactEmail: e.target.value })}
              />
            </label>
          </>
        )}
      </fieldset>
      {(draft.items !== undefined || draft.faqs !== undefined) && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={button}
            disabled={disabled || (draft.items?.length ?? draft.faqs?.length ?? 0) >= 12}
            onClick={() =>
              change(
                draft.faqs !== undefined
                  ? { ...draft, faqs: [...draft.faqs, { question: "", answer: "" }] }
                  : { ...draft, items: [...(draft.items ?? []), { title: "", description: "" }] },
              )
            }
          >
            Adicionar {draft.faqs !== undefined ? "pergunta" : "item"}
          </button>
          {(draft.items?.length ?? draft.faqs?.length ?? 0) > 0 && (
            <button
              type="button"
              className={button}
              disabled={disabled}
              onClick={() =>
                change(
                  draft.faqs !== undefined
                    ? { ...draft, faqs: draft.faqs.slice(0, -1) }
                    : { ...draft, items: draft.items?.slice(0, -1) },
                )
              }
            >
              Remover último
            </button>
          )}
        </div>
      )}
      {block.kind !== "testimonials" && editable.length > 0 && (
        <div className="space-y-2 border-t border-white/10 pt-3">
          <label className="block space-y-1 text-xs text-white/75">
            <span>Melhorar somente esta seção com IA</span>
            <textarea
              rows={2}
              className={input}
              value={instruction}
              disabled={disabled}
              maxLength={1200}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Ex.: deixe o texto mais claro, sem inventar informações."
            />
          </label>
          <p className="text-xs text-white/60">
            Usa tokens de chat (reserva de até 2.400). Veja a proposta antes de aplicar.
          </p>
          <button
            type="button"
            disabled={disabled || !instruction.trim()}
            className={button + " inline-flex items-center gap-2"}
            onClick={() => void suggest()}
          >
            {working && <Loader2 size={14} className="animate-spin" />}{" "}
            Gerar sugestão
          </button>
          {proposal && (
            <div className="space-y-2 rounded-lg border border-white/15 p-3">
              <h5 className="text-xs font-semibold">Revise os textos sugeridos</h5>
              {proposal.map((c) => (
                <div key={c.key} className="space-y-1 break-words text-xs">
                  <strong>{editable.find((f) => f.key === c.key)?.label}</strong>
                  <p className="text-white/55 line-through">
                    {editable.find((f) => f.key === c.key)?.value}
                  </p>
                  <p>{c.value}</p>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    const next = applyWebsiteBlockProposal(draft, proposal);
                    if (next) change(next);
                  }}
                >
                  Aplicar ao rascunho
                </button>
                <button type="button" className={button} onClick={() => setProposal(null)}>
                  Descartar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-black disabled:opacity-40"
          disabled={disabled || draft === block || Boolean(proposal)}
          onClick={() => void save()}
        >
          <Save size={15} /> Salvar seção
        </button>
        <button type="button" className={button} disabled={disabled} onClick={() => change(block)}>
          Descartar edição
        </button>
        <span className="text-xs text-white/55">A edição manual não consome créditos.</span>
      </div>
    </section>
  );
}
