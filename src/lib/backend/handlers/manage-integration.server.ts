import { testWebResearchProvider } from "@/lib/ai/web-search.server";
import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";
import { invalidateBackupAICredentialsCache, resetProviderCooldowns } from "@/lib/ai/ai-failover.server";
import { clearSignaKeyCache } from "@/lib/brand-launch/signa-credentials.server";
import { clearInfosimplesTokenCache } from "@/lib/brand-launch/infosimples-credentials.server";
import { clearInfosimplesInpiCache, queryInfosimplesInpiMarcas } from "@/lib/brand-launch/infosimples-inpi.server";
function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^0\./.test(host)) return false;
    if (/^169\.254\./.test(host) || /^192\.168\./.test(host)) return false;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function handler(req: Request): Promise<Response> {
  const corsHeaders = {
    "Access-Control-Allow-Origin": env("ALLOWED_ORIGIN") || "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
  };


  try {



    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Token de autenticação ausente." }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createUserClient(authHeader);

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Sessão inválida." }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createServiceClient();

    async function markIntegrationConfigured(id: string) {
      const { data: existing } = await adminClient
        .from("api_keys_config")
        .select("config_data, environment")
        .eq("id", id)
        .maybeSingle();
      await userClient.rpc("save_integration_config", {
        p_id: id,
        p_config_data: existing?.config_data ?? {},
        p_environment: existing?.environment ?? null,
        p_has_secret: true,
      });
    }

    const { data: isAdmin, error: roleErr } = await userClient.rpc("has_role", {
      _user_id: userData.user.id,
      _role: "admin",
    });

    if (roleErr || isAdmin !== true) {
      return new Response(JSON.stringify({ error: "Acesso restrito a administradores." }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const action = body.action as string;
    const integrationId = body.integrationId as string;

    if (!action || !integrationId) {
      return new Response(JSON.stringify({ error: "Parâmetros ausentes." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "test") {
      if (integrationId === "tavily" || integrationId === "firecrawl" || integrationId === "serper") {
        const result = await testWebResearchProvider(integrationId);
        if (result.success) await markIntegrationConfigured(integrationId);
        await userClient.rpc("update_integration_test_result", {
          p_id: integrationId, p_status: result.success ? "success" : "failed", p_message: result.message,
        });
        return new Response(JSON.stringify(result), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (integrationId === "signa_trademarks") {
        const { data: savedConfig } = await adminClient
          .from("api_keys_config")
          .select("config_data")
          .eq("id", integrationId)
          .maybeSingle();
        const config = (savedConfig?.config_data ?? {}) as Record<string, unknown>;
        const apiKey =
          (typeof config["api_key"] === "string" ? config["api_key"].trim() : "") ||
          env("SIGNA_API_KEY")?.trim() ||
          "";
        if (!apiKey) {
          const msg = "SIGNA_API_KEY não configurada. Cole a chave no Admin → APIs → Signa API (INPI Brasil + WIPO Marcas).";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        try {
          const res = await fetch("https://api.signa.so/v1/offices", {
            headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
            signal: AbortSignal.timeout(10000),
          });
          const bodyText = await res.text();
          if (!res.ok) {
            const msg = `Signa API respondeu HTTP ${res.status}. Verifique se a SIGNA_API_KEY está correta e ativa.`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg, providerResponse: bodyText.slice(0, 300) }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          clearSignaKeyCache();
          const msg = "Signa API conectada com sucesso! Busca automática no INPI Brasil + WIPO ativa.";
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch (err) {
          const msg = `Falha ao conectar na Signa API: ${err instanceof Error ? err.message : "timeout"}`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (integrationId === "infosimples_inpi") {
        const { data: savedConfig } = await adminClient
          .from("api_keys_config")
          .select("config_data")
          .eq("id", integrationId)
          .maybeSingle();
        const config = (savedConfig?.config_data ?? {}) as Record<string, unknown>;
        const apiToken =
          (typeof config["api_token"] === "string" ? config["api_token"].trim() : "") ||
          (typeof config["api_key"] === "string" ? config["api_key"].trim() : "") ||
          env("INFOSIMPLES_API_TOKEN")?.trim() ||
          env("INFOSIMPLES_TOKEN")?.trim() ||
          "";
        if (!apiToken) {
          const msg = "INFOSIMPLES_API_TOKEN não configurado. Cole seu token em Admin → APIs → Infosimples API (INPI / Marcas Brasil).";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        try {
          const testRes = await queryInfosimplesInpiMarcas({
            token: apiToken,
            marca: "CLAUTHOR",
            pedidosVivos: true,
            pesquisaTextual: "exata",
            bypassCache: true,
          });
          if (!testRes.ok) {
            const msg = `Infosimples INPI falhou (${testRes.apiCode ?? testRes.httpStatus}): ${testRes.message}`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          clearInfosimplesTokenCache();
          const msg = `Infosimples INPI conectada com sucesso! (${testRes.totalProcesses} processo(s) retornado(s) no teste ao vivo · cache 12h ativo).`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch (err) {
          const msg = `Falha ao conectar na Infosimples INPI: ${err instanceof Error ? err.message : "timeout"}`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (integrationId === "evolution_whatsapp") {
        const { data: savedConfig } = await adminClient
          .from("api_keys_config")
          .select("config_data")
          .eq("id", integrationId)
          .maybeSingle();
        const config = (savedConfig?.config_data ?? {}) as Record<string, unknown>;
        const apiUrl = (
          (typeof config['api_url'] === "string" ? config['api_url'].trim() : "") ||
          env("EVOLUTION_API_URL")?.trim() ||
          "https://evolution-clauthor.g8prospect.com"
        ).replace(/\/+$/, "");
        const instance =
          (typeof config['instance'] === "string" ? config['instance'].trim() : "") ||
          env("EVOLUTION_INSTANCE")?.trim() ||
          "";
        const apiKey =
          (typeof config['api_key'] === "string" ? config['api_key'].trim() : "") ||
          env("EVOLUTION_API_KEY")?.trim() ||
          "";
        const webhookUrl =
          (typeof config['webhook_url'] === "string" ? config['webhook_url'].trim() : "") ||
          env("EVOLUTION_WEBHOOK_URL")?.trim() ||
          "";

        if (!apiKey) {
          const msg = "EVOLUTION_API_KEY não configurada. Cole a chave no Admin → APIs → Evolution API ou nos Secrets do servidor.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        if (!isSafeExternalHttpsUrl(apiUrl) || (webhookUrl && !isSafeExternalHttpsUrl(webhookUrl))) {
          const msg = "EVOLUTION_API_URL e EVOLUTION_WEBHOOK_URL devem ser URLs HTTPS públicas válidas.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        try {
          const headers = { apikey: apiKey, "Content-Type": "application/json" };
          if (!instance) {
            const listRes = await fetch(`${apiUrl}/instance/fetchInstances`, {
              headers,
              signal: AbortSignal.timeout(10000),
            });
            const listBody = await listRes.text();
            if (!listRes.ok) {
              const msg = `Evolution API respondeu HTTP ${listRes.status}. Verifique EVOLUTION_API_URL e EVOLUTION_API_KEY.`;
              await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
              return new Response(JSON.stringify({ success: false, message: msg, providerResponse: listBody.slice(0, 500) }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
            }
            let count = 0;
            try {
              const parsed = JSON.parse(listBody);
              if (Array.isArray(parsed)) count = parsed.length;
            } catch {
              // ignore
            }
            const msg = `Evolution API conectada em ${apiUrl}! ${count} instância(s) encontrada(s).`;
            await markIntegrationConfigured(integrationId);
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
            return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }

          const stateResponse = await fetch(`${apiUrl}/instance/connectionState/${encodeURIComponent(instance)}`, {
            headers,
            signal: AbortSignal.timeout(10000),
          });
          const stateBody = await stateResponse.text();
          if (!stateResponse.ok) {
            if (stateResponse.status === 404) {
              const listCheck = await fetch(`${apiUrl}/instance/fetchInstances`, {
                headers,
                signal: AbortSignal.timeout(10000),
              });
              if (listCheck.ok) {
                const msg = `Servidor Evolution API está online e a API Key está válida! Porém a instância "${instance}" não existe. No modo SaaS (cada cliente cria sua própria instância no QR Code), apague o campo EVOLUTION_INSTANCE e deixe vazio.`;
                await markIntegrationConfigured(integrationId);
                await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
                return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
              }
            }
            const msg = `Evolution API respondeu ${stateResponse.status} ao consultar a instância ${instance}.`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg, providerResponse: stateBody.slice(0, 500) }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
          if (webhookUrl) {
            const settings = {
              enabled: true,
              url: webhookUrl,
              byEvents: false,
              base64: false,
              events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
            };
            let webhookResponse = await fetch(`${apiUrl}/webhook/set/${encodeURIComponent(instance)}`, {
              method: "POST",
              headers,
              body: JSON.stringify({ webhook: settings }),
              signal: AbortSignal.timeout(10000),
            });
            if (!webhookResponse.ok && webhookResponse.status < 500) {
              webhookResponse = await fetch(`${apiUrl}/webhook/set/${encodeURIComponent(instance)}`, {
                method: "POST",
                headers,
                body: JSON.stringify({ ...settings, webhook_by_events: false }),
                signal: AbortSignal.timeout(10000),
              });
            }
            const webhookBody = await webhookResponse.text();
            if (!webhookResponse.ok) {
              const msg = `Instância ${instance} conectada, mas o webhook retornou HTTP ${webhookResponse.status}: ${webhookBody.slice(0, 140)}`;
              await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
              return new Response(JSON.stringify({ success: false, message: msg, providerResponse: webhookBody.slice(0, 500) }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
            }
          }
          const msg = webhookUrl
            ? `Evolution API conectada. Instância ${instance} ativa e webhook configurado.`
            : `Evolution API conectada. Instância ${instance} encontrada e respondendo.`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg, connectionState: stateBody.slice(0, 500) }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err);
          const msg = `Não foi possível alcançar a Evolution API em ${apiUrl} (${detail.slice(0, 140)}). Verifique se o servidor Evolution está online.`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "error", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (integrationId === "higgsfield_video") {
        const { data: row } = await adminClient
          .from("api_keys_config")
          .select("config_data")
          .eq("id", "higgsfield_video")
          .maybeSingle();
        const cfg = (row?.config_data as Record<string, unknown> | null) ?? {};
        const apiKey = String(cfg.api_key ?? env("HIGGSFIELD_API_KEY") ?? "").trim();
        const apiSecret = String(cfg.api_secret ?? env("HIGGSFIELD_API_SECRET") ?? "").trim();
        const baseUrl = (String(cfg.api_base_url ?? "https://platform.higgsfield.ai").trim() || "https://platform.higgsfield.ai").replace(/\/+$/, "");

        if (!isSafeExternalHttpsUrl(baseUrl)) {
          const msg = "A Base URL do Higgsfield AI deve ser uma URL HTTPS pública válida.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }

        if (!apiKey) {
          const msg = "Salve a API Key do Higgsfield AI antes de testar.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }

        try {
          const headers: Record<string, string> = {
            Authorization: apiSecret ? `Key ${apiKey}:${apiSecret}` : `Bearer ${apiKey}`,
            "hf-api-key": apiKey,
          };
          if (apiSecret) headers["hf-secret"] = apiSecret;

          const resp = await fetch(`${baseUrl}/requests/healthcheck/status`, {
            headers,
            signal: AbortSignal.timeout(10000),
          });
          if (resp.status === 401 || resp.status === 403) {
            const msg = `Higgsfield AI recusou as credenciais (${resp.status}). Confira API Key e API Secret.`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }

          const modelLabel = String(cfg.default_model ?? "seedance-2.5");
          const msg = `Higgsfield AI configurado e pronto para gerar vídeos (modelo ativo: ${modelLabel}).`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch {
          const msg = "Não foi possível alcançar a API do Higgsfield AI. Verifique a Base URL.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "error", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      const { data: savedRow } = await adminClient
        .from("api_keys_config")
        .select("config_data")
        .eq("id", integrationId)
        .maybeSingle();
      const savedCfg = (savedRow?.config_data as Record<string, unknown> | null) ?? {};
      const readCfg = (key: string) => (typeof savedCfg[key] === "string" ? savedCfg[key].trim() : "");

      if (integrationId === "google_gemini") {
        const lovableGatewayKey = env("LOVABLE_API_KEY")?.trim();
        const apiKey =
          readCfg("api_key") ||
          env("GEMINI_API_KEY")?.trim() ||
          env("GOOGLE_AI_STUDIO_API_KEY")?.trim() ||
          env("GOOGLE_AI_API_KEY")?.trim() ||
          "";
        const routingMode = readCfg("routing_mode") === "backup" ? "backup" : "primary";

        if (apiKey) {
          try {
            const resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash?key=${encodeURIComponent(apiKey)}`,
              { signal: AbortSignal.timeout(10000) },
            );
            if (!resp.ok) {
              const errBody = await resp.text().catch(() => "");
              const msg = `Google AI Studio respondeu HTTP ${resp.status}. Verifique se a API Key (AIza...) está ativa. ${errBody.slice(0, 120)}`.trim();
              await userClient.rpc("update_integration_test_result", {
                p_id: integrationId, p_status: "failed", p_message: msg,
              });
              return new Response(JSON.stringify({ success: false, message: msg }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
              });
            }
            invalidateBackupAICredentialsCache();
            resetProviderCooldowns();
            const modeLabel =
              routingMode === "backup"
                ? "Reserva automática"
                : "PRINCIPAL";

            // Probe actual image generation capability (Free Tier keys allow text but block image generation / quota)
            let imageStatusLabel = "Geração de fotos: verificada";
            let imageBlocked = false;
            try {
              const probeResp = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    contents: [{ role: "user", parts: [{ text: "A tiny minimal white dot on black background." }] }],
                    generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
                  }),
                  signal: AbortSignal.timeout(15000),
                },
              );
              if (probeResp.ok) {
                imageStatusLabel = "Geração de fotos 2K: LIBERADA (Faturamento/cota OK)";
              } else if (probeResp.status === 429) {
                imageBlocked = true;
                imageStatusLabel = "Limite de cota atingido (HTTP 429) — faça upgrade de cota no Google AI Studio";
              } else {
                const probeErr = await probeResp.text().catch(() => "");
                if (/free tier|billing|not enabled|quota|paid|permission/i.test(probeErr)) {
                  imageBlocked = true;
                  imageStatusLabel = "Fotos BLOQUEADAS no plano grátis — ative Faturamento (Billing) no Google AI Studio para liberar";
                } else {
                  imageStatusLabel = `Fotos retornaram HTTP ${probeResp.status} (texto OK; failover ativo)`;
                }
              }
            } catch {
              imageStatusLabel = "Texto OK (teste de foto expirou; tente novamente se necessário)";
            }

            const msg = `Google AI Studio conectado (${modeLabel}). ${imageStatusLabel}.`;
            await markIntegrationConfigured(integrationId);
            await userClient.rpc("update_integration_test_result", {
              p_id: integrationId, p_status: imageBlocked ? "failed" : "success", p_message: msg,
            });
            return new Response(JSON.stringify({ success: !imageBlocked, message: msg }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          } catch {
            const msg = "A API do Google AI Studio não respondeu dentro do prazo. Tente novamente.";
            await userClient.rpc("update_integration_test_result", {
              p_id: integrationId, p_status: "error", p_message: msg,
            });
            return new Response(JSON.stringify({ success: false, message: msg }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }

        if (lovableGatewayKey) {
          const msg = "Sem chave própria do Google AI Studio — operando via Motor ClauThor Padrão. Cole sua API Key de aistudio.google.com/apikey acima para usar Google AI Studio como principal.";
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "success", p_message: msg,
          });
          return new Response(JSON.stringify({ success: true, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const msg = "Cole uma API Key do Google AI Studio (aistudio.google.com/apikey) ou ative o Motor ClauThor Padrão no servidor.";
        await userClient.rpc("update_integration_test_result", {
          p_id: integrationId, p_status: "failed", p_message: msg,
        });
        return new Response(JSON.stringify({ success: false, message: msg }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (integrationId === "stripe") {
        const secretKey = env("STRIPE_SECRET_KEY")?.trim() || readCfg("secret_key");
        if (!secretKey) {
          const msg = "Salve a Secret Key do Stripe no Admin ou configure STRIPE_SECRET_KEY nas variáveis do servidor.";
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "failed", p_message: msg,
          });
          return new Response(JSON.stringify({ success: false, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        try {
          const resp = await fetch("https://api.stripe.com/v1/account", {
            headers: { Authorization: `Bearer ${secretKey}` },
            signal: AbortSignal.timeout(10000),
          });
          if (!resp.ok) {
            const msg = `Stripe recusou a Secret Key (HTTP ${resp.status}). Confira a chave configurada.`;
            await userClient.rpc("update_integration_test_result", {
              p_id: integrationId, p_status: "failed", p_message: msg,
            });
            return new Response(JSON.stringify({ success: false, message: msg }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          const modeLabel = secretKey.startsWith("sk_live_") ? "produção" : "teste";
          const msg = `Stripe conectado com sucesso (modo ${modeLabel}).`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "success", p_message: msg,
          });
          return new Response(JSON.stringify({ success: true, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        } catch {
          const msg = "Não foi possível alcançar a API do Stripe dentro do prazo.";
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "error", p_message: msg,
          });
          return new Response(JSON.stringify({ success: false, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      if (integrationId === "openai") {
        const apiKey = env("OPENAI_API_KEY")?.trim() || readCfg("api_key");
        if (!apiKey) {
          const msg = "OPENAI_API_KEY não configurada.";
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "failed", p_message: msg,
          });
          return new Response(JSON.stringify({ success: false, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        try {
          const resp = await fetch("https://api.openai.com/v1/models", {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(10000),
          });
          if (!resp.ok) {
            const msg = `OpenAI respondeu ${resp.status}. Verifique se a chave é válida.`;
            await userClient.rpc("update_integration_test_result", {
              p_id: integrationId, p_status: "failed", p_message: msg,
            });
            return new Response(JSON.stringify({ success: false, message: msg }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          const msg = "Conexão realizada com sucesso.";
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "success", p_message: msg,
          });
          return new Response(JSON.stringify({ success: true, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        } catch {
          const msg = "A API da OpenAI não respondeu dentro do prazo. Tente novamente.";
          await userClient.rpc("update_integration_test_result", {
            p_id: integrationId, p_status: "error", p_message: msg,
          });
          return new Response(JSON.stringify({ success: false, message: msg }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      const openAiCompatTestMeta: Record<string, { envKey: string; url: string; label: string; authHeader?: 'anthropic' }> = {
        openrouter: { envKey: "OPENROUTER_API_KEY", url: "https://openrouter.ai/api/v1/models", label: "OpenRouter" },
        deepseek: { envKey: "DEEPSEEK_API_KEY", url: "https://api.deepseek.com/v1/models", label: "DeepSeek" },
        groq: { envKey: "GROQ_API_KEY", url: "https://api.groq.com/openai/v1/models", label: "Groq" },
        anthropic: { envKey: "ANTHROPIC_API_KEY", url: "https://api.anthropic.com/v1/models", label: "Anthropic Claude", authHeader: "anthropic" },
        xai: { envKey: "XAI_API_KEY", url: "https://api.x.ai/v1/models", label: "xAI Grok" },
        mistral: { envKey: "MISTRAL_API_KEY", url: "https://api.mistral.ai/v1/models", label: "Mistral AI" },
        cerebras: { envKey: "CEREBRAS_API_KEY", url: "https://api.cerebras.ai/v1/models", label: "Cerebras" },
        sambanova: { envKey: "SAMBANOVA_API_KEY", url: "https://api.sambanova.ai/v1/models", label: "SambaNova Cloud" },
        perplexity: { envKey: "PERPLEXITY_API_KEY", url: "https://api.perplexity.ai/chat/completions", label: "Perplexity AI" },
        together: { envKey: "TOGETHER_API_KEY", url: "https://api.together.xyz/v1/models", label: "Together AI" },
        fireworks: { envKey: "FIREWORKS_API_KEY", url: "https://api.fireworks.ai/inference/v1/models", label: "Fireworks AI" },
        cohere: { envKey: "COHERE_API_KEY", url: "https://api.cohere.ai/compatibility/v1/models", label: "Cohere" },
        huggingface: { envKey: "HUGGINGFACE_API_KEY", url: "https://router.huggingface.co/v1/models", label: "Hugging Face" },
        qwen: { envKey: "QWEN_API_KEY", url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models", label: "Alibaba Qwen" },
        moonshot: { envKey: "MOONSHOT_API_KEY", url: "https://api.moonshot.ai/v1/models", label: "Moonshot AI (Kimi)" },
        zhipu: { envKey: "ZHIPU_API_KEY", url: "https://open.bigmodel.cn/api/paas/v4/models", label: "Zhipu AI (GLM)" },
        pollinations: { envKey: "POLLINATIONS_API_KEY", url: "https://gen.pollinations.ai/v1/models", label: "Pollinations.ai" },
      };

      if (integrationId === "litellm" || integrationId === "custom_openai_ai") {
        const isLiteLlm = integrationId === "litellm";
        const baseUrl = (
          (isLiteLlm ? env("LITELLM_BASE_URL") : env("CUSTOM_AI_BASE_URL"))?.trim() || readCfg("base_url")
        ).replace(/\/+$/, "");
        const apiKey = (isLiteLlm ? env("LITELLM_API_KEY") : env("CUSTOM_AI_API_KEY"))?.trim() || readCfg("api_key");
        const model =
          (isLiteLlm ? env("LITELLM_MODEL") : env("CUSTOM_AI_MODEL"))?.trim() ||
          readCfg("model") ||
          (isLiteLlm ? "clauthor-auto" : "");
        const label = isLiteLlm ? "LiteLLM Proxy" : "IA personalizada";
        if (!baseUrl || !apiKey || !model) {
          const msg = `Informe Base URL, API Key e Modelo para testar ${label}.`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        if (!isSafeExternalHttpsUrl(baseUrl)) {
          const msg = "Base URL deve ser um endereço HTTPS público válido.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        try {
          const resp = await fetch(`${baseUrl}/models`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(10000),
          });
          if (!resp.ok && resp.status !== 404) {
            const msg = `${label} respondeu HTTP ${resp.status}. Verifique URL e API Key.`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
          const msg = `${label} (${model}) conectado e pronto para rotear as chamadas do CLauthor!`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch {
          const msg = `Não foi possível alcançar ${baseUrl}. Verifique a URL e tente novamente.`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "error", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (integrationId in openAiCompatTestMeta) {
        const cfgMeta = openAiCompatTestMeta[integrationId];
        const apiKey = env(cfgMeta.envKey)?.trim() || readCfg("api_key");
        if (!apiKey) {
          const msg = `${cfgMeta.envKey} não configurada. Salve no Admin ou nos secrets do servidor.`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        try {
          const headers: Record<string, string> =
            cfgMeta.authHeader === "anthropic"
              ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
              : { Authorization: `Bearer ${apiKey}` };
          const resp =
            integrationId === "perplexity"
              ? await fetch(cfgMeta.url, {
                  method: "POST",
                  headers: { ...headers, "Content-Type": "application/json" },
                  body: JSON.stringify({ model: readCfg("model") || "sonar", max_tokens: 1, messages: [{ role: "user", content: "ping" }] }),
                  signal: AbortSignal.timeout(10000),
                })
              : await fetch(cfgMeta.url, { headers, signal: AbortSignal.timeout(10000) });
          if (!resp.ok) {
            const msg = `${cfgMeta.label} respondeu HTTP ${resp.status}. Verifique a API Key.`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
          const msg = `${cfgMeta.label} conectado e pronto na fila automática de failover.`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch {
          const msg = `A API do ${cfgMeta.label} não respondeu dentro do prazo.`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "error", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (integrationId === "postiz") {
        const apiKey = env("POSTIZ_API_KEY")?.trim() || readCfg("api_key");
        const rawUrl = (env("POSTIZ_API_URL")?.trim() || readCfg("api_url") || "https://api.postiz.com/public/v1").replace(/\/+$/, "");
        if (!apiKey) {
          const msg = "POSTIZ_API_KEY não configurada. Cole sua API Key no Admin → APIs ou nos Secrets do servidor.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        try {
          const resp = await fetch(`${rawUrl}/integrations`, {
            headers: { Authorization: apiKey },
            signal: AbortSignal.timeout(10000),
          });
          if (!resp.ok) {
            const msg = `Postiz respondeu HTTP ${resp.status}. Verifique a API Key e a URL (${rawUrl}).`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
          const channels = await resp.json().catch(() => []);
          const count = Array.isArray(channels) ? channels.length : 0;
          const msg = count > 0
            ? `Postiz conectado! ${count} canal(is) social(is) pronto(s) para publicar e agendar.`
            : "Postiz conectado com sucesso! Agora conecte pelo menos 1 rede social dentro do painel do Postiz.";
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch {
          const msg = `Não foi possível alcançar a API do Postiz em ${rawUrl}. Verifique a URL e tente novamente.`;
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "error", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (integrationId === "mercado_pago") {
        const token = env("MERCADO_PAGO_ACCESS_TOKEN")?.trim() || env("MERCADOPAGO_ACCESS_TOKEN")?.trim() || readCfg("access_token");
        if (!token) {
          const msg = "Access Token do Mercado Pago não configurado. Cole seu token APP_USR-... e salve.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const isSandboxToken = token.startsWith("TEST-");
        try {
          const resp = await fetch("https://api.mercadopago.com/users/me", {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(10000),
          });
          if (!resp.ok) {
            const msg = `Mercado Pago respondeu HTTP ${resp.status}. Verifique se o Access Token de Produção está correto.`;
            await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "failed", p_message: msg });
            return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
          const userInfo = (await resp.json().catch(() => ({}))) as { nickname?: string; email?: string };
          const acct = userInfo.nickname || userInfo.email || "Conta Mercado Pago";
          const msg = isSandboxToken
            ? `Conectado em modo TESTE (${acct}). Para cobrar Pix real no lançamento, troque pelo Access Token de Produção (APP_USR-...).`
            : `Mercado Pago conectado em PRODUÇÃO (${acct})! Pix automático pronto para receber.`;
          await markIntegrationConfigured(integrationId);
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "success", p_message: msg });
          return new Response(JSON.stringify({ success: true, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch {
          const msg = "Não foi possível conectar à API do Mercado Pago dentro do prazo.";
          await userClient.rpc("update_integration_test_result", { p_id: integrationId, p_status: "error", p_message: msg });
          return new Response(JSON.stringify({ success: false, message: msg }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      const requiredFieldsMap: Record<string, Array<{ envKey: string; cfgKey: string }>> = {
        asaas: [{ envKey: "ASAAS_API_KEY", cfgKey: "api_key" }],
        mercado_pago: [{ envKey: "MERCADO_PAGO_ACCESS_TOKEN", cfgKey: "access_token" }],
        whatsapp: [{ envKey: "WHATSAPP_ACCESS_TOKEN", cfgKey: "access_token" }],
        smtp: [
          { envKey: "SMTP_HOST", cfgKey: "host" },
          { envKey: "SMTP_PORT", cfgKey: "port" },
          { envKey: "SMTP_USERNAME", cfgKey: "username" },
          { envKey: "SMTP_PASSWORD", cfgKey: "password" },
        ],
        notion: [{ envKey: "NOTION_INTEGRATION_TOKEN", cfgKey: "integration_token" }],
        reclame_aqui: [
          { envKey: "RECLAME_AQUI_CLIENT_ID", cfgKey: "client_id" },
          { envKey: "RECLAME_AQUI_CLIENT_SECRET", cfgKey: "client_secret" },
        ],
        google_analytics: [{ envKey: "GA_MEASUREMENT_ID", cfgKey: "measurement_id" }],
        webhooks: [{ envKey: "", cfgKey: "endpoint_url" }],
      };

      const requiredEntries = requiredFieldsMap[integrationId] ?? [];
      const missing: string[] = [];
      for (const entry of requiredEntries) {
        const hasEnv = entry.envKey ? Boolean(env(entry.envKey)?.trim()) : false;
        const hasCfg = Boolean(readCfg(entry.cfgKey));
        if (!hasEnv && !hasCfg) {
          missing.push(entry.envKey || entry.cfgKey);
        }
      }

      if (missing.length > 0) {
        const msg = `Credenciais ausentes: ${missing.join(", ")}. Preencha no Admin ou configure nos secrets do servidor.`;
        await userClient.rpc("update_integration_test_result", {
          p_id: integrationId, p_status: "failed", p_message: msg,
        });
        return new Response(JSON.stringify({ success: false, message: msg }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const msg = "Credenciais presentes e validadas estruturalmente. Integração pronta quando o provedor externo estiver habilitado.";
      await markIntegrationConfigured(integrationId);
      await userClient.rpc("update_integration_test_result", {
        p_id: integrationId, p_status: "success", p_message: msg,
      });
      return new Response(JSON.stringify({ success: true, message: msg }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "save") {
      const { configData, environment, hasSecret } = body;
      const incomingCfg = (configData && typeof configData === "object" && !Array.isArray(configData))
        ? (configData as Record<string, unknown>)
        : {};
      const { data: existingRow } = await adminClient
        .from("api_keys_config")
        .select("config_data, has_secret")
        .eq("id", integrationId)
        .maybeSingle();
      const existingCfg = (existingRow?.config_data as Record<string, unknown> | null) ?? {};
      const mergedCfg: Record<string, unknown> = { ...incomingCfg };
      let preservedSecret = false;
      for (const [k, v] of Object.entries(incomingCfg)) {
        const strVal = typeof v === "string" ? v.trim() : "";
        const isMasked = strVal.startsWith("••••");
        const looksSecret = /key|secret|token|password/i.test(k);
        if ((isMasked || (looksSecret && !strVal)) && typeof existingCfg[k] === "string" && String(existingCfg[k]).trim()) {
          mergedCfg[k] = existingCfg[k];
          preservedSecret = true;
        }
      }
      const resolvedEnv =
        typeof mergedCfg["environment"] === "string" && String(mergedCfg["environment"]).trim()
          ? String(mergedCfg["environment"]).trim()
          : (typeof environment === "string" && environment.trim() ? environment.trim() : null);
      const { error: saveErr } = await userClient.rpc("save_integration_config", {
        p_id: integrationId,
        p_config_data: mergedCfg,
        p_environment: resolvedEnv,
        p_has_secret: Boolean(hasSecret) || preservedSecret,
      });
      if (saveErr) {
        return new Response(JSON.stringify({ error: "Não foi possível salvar a configuração." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      invalidateBackupAICredentialsCache();
      resetProviderCooldowns();
      clearSignaKeyCache();
      clearInfosimplesTokenCache();
      clearInfosimplesInpiCache();
      return new Response(JSON.stringify({ success: true, message: "Configuração salva e aplicada imediatamente." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "clear") {
      const { error: clearErr } = await userClient.rpc("clear_integration_config", {
        p_id: integrationId,
      });
      if (clearErr) {
        return new Response(JSON.stringify({ error: "Não foi possível remover a configuração." }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      invalidateBackupAICredentialsCache();
      resetProviderCooldowns();
      clearSignaKeyCache();
      clearInfosimplesTokenCache();
      clearInfosimplesInpiCache();
      return new Response(JSON.stringify({ success: true, message: "Configuração removida." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Ação não reconhecida." }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Erro interno no servidor." }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}
