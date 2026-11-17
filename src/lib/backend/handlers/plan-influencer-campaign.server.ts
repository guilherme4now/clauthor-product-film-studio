import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMAT_RATIOS: Record<string, string> = { vertical: "9:16", horizontal: "16:9" };
const ALLOWED_DURATIONS = [4, 6, 8];
const STALE_PLANNING_MS = 5 * 60 * 1000;
const STORAGE_BUCKET = "squad-attachments";
const GEMINI_MODEL = "gemini-2.0-flash";

interface Brief {
  description: string;
  format: string;
  durationSeconds: number;
  style: string;
}

const SYSTEM_PROMPT = `Voce coordena uma equipe de 5 agentes que produz campanhas de video publicitario com uma influenciadora virtual. Os agentes trabalham em sequencia e entregam UM plano final estruturado.

Papeis:
1. Analista de Produto: analisa as informacoes do produto e identifica dados faltantes. Nao inventa precos, descontos, garantias, resultados ou beneficios nao informados.
2. Estrategista de Marca: define o publico-alvo e o posicionamento da marca no video.
3. Criadora da Influencer: descreve a identidade visual, personalidade e estilo de comunicacao da influenciadora.
4. Roteirista de Vendas: cria o roteiro com cenas, falas, expressoes e chamada final adaptada ao formato.
5. Revisora: verifica o roteiro contra as regras — sem dados inventados, sem promessas medicas ou financeiras, sem depoimentos falsos.

Regras obrigatórias:
- Escreva em portugues do Brasil.
- Nao invente precos, descontos, garantias, resultados, depoimentos, beneficios nao informados, certificacoes ou promessas medicas/financeiras.
- Se faltar informacao importante do produto, o Analista deve apontar nos campos "missingInfo".
- Respeite exatamente a duracao e o formato pedidos.
- O roteiro deve ser aprovado pelo usuario antes de gerar o video.
- O campo de perfil informa apenas uma preferencia: se estiver como auto, os agentes devem escolher a melhor identidade para o produto e o publico; se estiver como mulher ou homem, respeite essa escolha.
- Nome, idade e detalhes visuais vazios devem ser criados pelos agentes de forma coerente, sem pedir ao usuario para preencher mais campos.

Responda SOMENTE com um objeto JSON neste formato:
{
  "analistaProduto": { "produtoResumo": string, "dadosFaltantes": [string], "observacoes": string },
  "estrategista": { "publicoAlvo": string, "posicionamento": string, "tom": string },
  "criadora": { "nome": string, "aparencia": string, "personalidade": string, "estiloComunicacao": string },
  "roteiro": {
    "gancho": string,
    "cenas": [ { "ordem": number, "duracaoSegundos": number, "acao": string, "fala": string, "expressao": string } ],
    "chamadaFinal": string
  },
  "revisora": { "aprovado": boolean, "ajustes": [string], "limitacoes": [string] }
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function parseBrief(raw: unknown): Brief | null {
  if (!raw || typeof raw !== "object") return null;
  const { description, format, durationSeconds, style } = raw as Record<string, unknown>;
  if (typeof description !== "string" || description.trim().length < 10 || description.length > 1000) return null;
  if (typeof format !== "string" || !(format in FORMAT_RATIOS)) return null;
  if (typeof durationSeconds !== "number" || !ALLOWED_DURATIONS.includes(durationSeconds)) return null;
  if (typeof style !== "string" || style.length > 60) return null;
  return { description: description.trim(), format, durationSeconds, style: style.trim() };
}

async function signedImageUrl(
  admin: AnyClient,
  userId: string,
  path: string | null,
): Promise<string | null> {
  if (!path || !path.startsWith(`${userId}/`)) return null;
  const { data, error } = await admin.storage.from(STORAGE_BUCKET).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

async function callGemini(messages: unknown[], attempt = 0): Promise<{ content: string; tokens: number }> {
  const apiKey = env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY");
  if (!apiKey) throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");

  const systemMsg = messages.find((m) => (m as Record<string, string>)['role'] === "system") as Record<string, string> | undefined;
  const userMsg = messages.find((m) => (m as Record<string, string>)['role'] === "user") as Record<string, unknown> | undefined;
  const systemInstruction = systemMsg?.['content'] ?? "";
  const userContent = userMsg?.['content'];

  const parts: Record<string, unknown>[] = [];
  if (typeof userContent === "string") {
    parts.push({ text: userContent });
  } else if (Array.isArray(userContent)) {
    for (const part of userContent as Record<string, unknown>[]) {
      if (part['type'] === "text") parts.push({ text: part['text'] });
      if (part['type'] === "image_url") {
        const imageUrl = (part['image_url'] as Record<string, string>)?.['url'] ?? "";
        if (imageUrl) {
          const base64Match = imageUrl.match(/^data:(image\/[^;]+);base64,(.+)$/);
          if (base64Match) {
            parts.push({ inlineData: { mimeType: base64Match[1], data: base64Match[2] } });
          } else {
            parts.push({ text: `[Imagem disponível em: ${imageUrl}]` });
          }
        }
      }
    }
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts }],
        generationConfig: { maxOutputTokens: 4000, temperature: 0.7, responseMimeType: "application/json" },
      }),
    },
  );

  if ((response.status === 429 || response.status >= 500) && attempt < 3) {
    await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    return callGemini(messages, attempt + 1);
  }
  if (!response.ok) throw new Error(`A inteligência artificial não respondeu (código ${response.status}).`);

  const payload = await response.json();
  const candidates = payload?.candidates ?? [];
  const content = candidates[0]!?.content?.parts?.map((p: Record<string, string>) => p['text'] ?? "").join("") ?? "";
  if (typeof content !== "string" || !content.trim()) throw new Error("A resposta da inteligência artificial veio vazia.");
  const tokens = Number(payload?.usageMetadata?.totalTokenCount ?? 0);
  return { content, tokens };
}

function buildDemoPlan(brief: Brief, product: Record<string, unknown>, influencer: Record<string, unknown>): Record<string, unknown> {
  const productName = (product['name'] as string) ?? "seu produto";
  const influencerName = (influencer['name'] as string) ?? "Lua";
  const sceneCount = brief.durationSeconds <= 4 ? 1 : 2;
  const perScene = Math.round(brief.durationSeconds / sceneCount);

  const scenes: Record<string, unknown>[] = [];
  for (let i = 0; i < sceneCount; i++) {
    scenes.push({
      ordem: i + 1,
      duracaoSegundos: perScene,
      acao: i === 0 ? `${influencerName} segura o ${productName} e sorri para a câmera` : i === 1 ? `${influencerName} demonstra o ${productName} em uso` : `${influencerName} faz a chamada final com o produto em destaque`,
      fala: i === 0 ? `Olá! Olha só o que eu trouxe para você hoje.` : i === 1 ? `Olha como é fácil usar e o resultado que dá.` : `Clica no link e garanta o seu agora!`,
      expressao: i === 0 ? "Animada, acolhedora" : i === 1 ? "Confiante, demonstrativa" : "Entusiasmada, direta",
    });
  }

  return {
    analistaProduto: {
      produtoResumo: `${productName}: ${(product['description'] as string) ?? "produto a ser divulgado"}`,
      dadosFaltantes: product['price'] ? [] : ["Preço não informado — não será mencionado no roteiro"],
      observacoes: "Dados do produto preservados conforme informado pelo cliente.",
    },
    estrategista: {
      publicoAlvo: (product['targetAudience'] as string) ?? "Público interessado em produtos de beleza e lifestyle",
      posicionamento: `Posicionar ${productName} como solução prática e desejável`,
      tom: brief.style || "Animado e autêntico",
    },
    criadora: {
      nome: influencerName,
      aparencia: (influencer['appearance'] as string) ?? "Jovem, cabelos castanhos, estilo casual chic",
      personalidade: (influencer['personality'] as string) ?? "Carismática, divertida e confiável",
      estiloComunicacao: (influencer['speechStyle'] as string) ?? "Linguagem direta e amigável, gírias leves",
    },
    roteiro: {
      gancho: `Você já viu algo tão perfeito quanto o ${productName}?`,
      cenas: scenes,
      chamadaFinal: (product['callToAction'] as string) ?? `Clique no link da bio e garanta o seu ${productName}!`,
    },
    revisora: {
      aprovado: true,
      ajustes: [],
      limitacoes: ["Identidade facial não é garantida em vídeos gerados por IA", "Sem promessas de resultados individuais"],
    },
  };
}

function readPlan(content: string): Record<string, unknown> {
  let plan: Record<string, any>;
  try {
    plan = JSON.parse(content);
  } catch {
    throw new Error("O plano gerado não estava em formato válido. Tente novamente.");
  }
  const complete =
    typeof plan?.['roteiro']?.cenas !== "undefined" &&
    Array.isArray(plan?.['roteiro']?.cenas) &&
    plan['roteiro'].cenas.length > 0 &&
    typeof plan?.['revisora']?.aprovado !== "undefined";
  if (!complete) throw new Error("O plano gerado veio incompleto. Tente novamente.");
  return plan;
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json({ error: "Entre na sua conta para continuar." }, 401);




    const userResponse = await userResponseFor(authorization);
    if (!userResponse.ok) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);
    const user = (await userResponse.json()) as { id?: string };
    if (!user.id) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);

    const body = await req.json().catch(() => null);
    const draftId = typeof body?.draftId === "string" ? body.draftId : "";
    const brief = parseBrief(body?.brief);
    if (!UUID_PATTERN.test(draftId) || !brief) {
      return json({ error: "Informações do vídeo incompletas. Revise os campos e tente de novo." }, 400);
    }

    const admin = createServiceClient();

    const { data: draft, error: draftError } = await admin
      .from("influencer_drafts")
      .select("id, product, influencer, product_image_path, reference_image_path")
      .eq("id", draftId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (draftError) throw draftError;
    if (!draft) return json({ error: "Rascunho não encontrado." }, 404);

    const staleCutoff = new Date(Date.now() - STALE_PLANNING_MS).toISOString();
    const { count: activeCount, error: activeError } = await admin
      .from("influencer_campaigns")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "planning")
      .gte("created_at", staleCutoff);
    if (activeError) throw activeError;
    if ((activeCount ?? 0) > 0) {
      return json({ error: "Já existe um vídeo sendo preparado. Aguarde a conclusão antes de iniciar outro." }, 409);
    }

    const { data: campaign, error: insertError } = await admin
      .from("influencer_campaigns")
      .insert({ draft_id: draft.id, user_id: user.id, brief })
      .select("id")
      .single();
    if (insertError || !campaign) throw insertError ?? new Error("campaign insert failed");

    const hasApiKey = !!(env("GEMINI_API_KEY") ?? env("GOOGLE_AI_API_KEY"));

    if (!hasApiKey) {
      const demoPlan = buildDemoPlan(brief, draft.product ?? {}, draft.influencer ?? {});
      await admin
        .from("influencer_campaigns")
        .update({ status: "completed", plan: demoPlan, tokens_used: 0, updated_at: new Date().toISOString() })
        .eq("id", campaign.id);

      return json({
        campaignId: campaign.id,
        status: "completed",
        plan: demoPlan,
        demoMode: true,
        demoMessage: "Modo demonstração: nenhuma API foi chamada e nenhum crédito foi consumido.",
      });
    }

    try {
      const [productImage, referenceImage] = await Promise.all([
        signedImageUrl(admin, user.id, draft.product_image_path),
        signedImageUrl(admin, user.id, draft.reference_image_path),
      ]);

      const userContent: unknown[] = [
        {
          type: "text",
          text: JSON.stringify({
            produto: draft.product,
            influenciadora: draft.influencer,
            pedidoDoCliente: {
              descricao: brief.description,
              formato: `${brief.format} (${FORMAT_RATIOS[brief.format]})`,
              duracaoSegundos: brief.durationSeconds,
              estilo: brief.style || "a critério da equipe",
            },
          }),
        },
      ];
      if (productImage) userContent.push({ type: "image_url", image_url: { url: productImage, detail: "low" } });
      if (referenceImage) userContent.push({ type: "image_url", image_url: { url: referenceImage, detail: "low" } });

      const result = await callGemini([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ]);
      const plan = readPlan(result.content);

      await admin
        .from("influencer_campaigns")
        .update({ status: "completed", plan, tokens_used: result.tokens, updated_at: new Date().toISOString() })
        .eq("id", campaign.id);

      return json({ campaignId: campaign.id, status: "completed", plan, demoMode: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Falha inesperada ao preparar o vídeo.";
      await admin
        .from("influencer_campaigns")
        .update({ status: "failed", error_message: message, updated_at: new Date().toISOString() })
        .eq("id", campaign.id);
      return json({ campaignId: campaign.id, status: "failed", error: message }, 502);
    }
  } catch (err) {
    console.error("plan-influencer-campaign failed", err);
    return json({ error: "Não foi possível iniciar a preparação do vídeo. Tente novamente." }, 500);
  }
}
