import "@/styles/onboarding-unified.css";
import "@/styles/mobile-app-experience.css";
import { FormEvent, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { ensureUserProfile } from "@/lib/account/ensure-profile.functions";
import { normalizeWhatsappDigits, whatsappPseudoEmail } from "@/lib/whatsapp-auth";
import {
  buildCloudContinuityPayload,
  type OnboardingEntrySource,
  type SelectedPlanDraft,
} from "@/lib/onboarding/unified-session";

type AuthMode = "signup" | "login";
type ContactMethod = "email" | "whatsapp";

export interface QuickAccountSuccessPayload {
  userId: string;
  mode: AuthMode;
  contactMethod: ContactMethod;
  contactValue: string;
  needsEmailConfirmation?: boolean;
}

export interface QuickAccountModalProps {
  open: boolean;
  initialMode?: AuthMode;
  source: OnboardingEntrySource;
  selectedPlan?: SelectedPlanDraft | null;
  albumLabel?: string;
  albumStudioHref?: string;
  onClose: () => void;
  onSuccess: (payload: QuickAccountSuccessPayload) => void;
}

function mapQuickAuthError(
  error: { message: string; code?: string },
  mode: AuthMode,
  method: ContactMethod,
): string {
  const code = error.code ?? "";
  const msg = error.message.toLowerCase();
  if (code === "user_already_exists" || msg.includes("already registered")) {
    return method === "whatsapp"
      ? 'Este WhatsApp já possui conta. Clique em "Já tenho uma conta" para entrar.'
      : 'Este e-mail já possui conta. Clique em "Já tenho uma conta" para entrar.';
  }
  if (code === "weak_password" || msg.includes("weak")) {
    return "Escolha uma senha um pouco mais forte (letras e números, mínimo 6 caracteres).";
  }
  if (code === "email_address_invalid" || (msg.includes("invalid") && msg.includes("email"))) {
    return "Digite um e-mail válido para continuar.";
  }
  if (code.startsWith("over_") || msg.includes("rate limit")) {
    return "Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.";
  }
  if (code === "email_not_confirmed") {
    return "Confirme seu e-mail para liberar o acesso e tente entrar novamente.";
  }
  if (mode === "login") {
    return method === "whatsapp" ? "WhatsApp ou senha incorretos." : "E-mail ou senha incorretos.";
  }
  return "Não foi possível criar sua conta agora. Verifique os dados e tente novamente.";
}

function formatBrPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function QuickAccountModal({
  open,
  initialMode = "signup",
  source,
  selectedPlan,
  albumLabel,
  albumStudioHref,
  onClose,
  onSuccess,
}: QuickAccountModalProps) {
  const callEnsureProfile = useServerFn(ensureUserProfile);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [contactMethod, setContactMethod] = useState<ContactMethod>("email");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setShowPassword(false);
    setError("");
    setInfoMessage("");
    setSubmitting(false);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const isAlbumFlow = source === "album";
  const heading =
    mode === "login"
      ? "Entrar na sua conta"
      : isAlbumFlow
        ? "Crie sua conta rápida para ver sua 1ª prévia grátis"
        : "Crie sua conta em segundos";

  const subtitle =
    mode === "login"
      ? isAlbumFlow
        ? "Entre para abrir o painel exatamente com as fotos que você selecionou."
        : "Entre na sua conta para continuar de onde parou."
      : isAlbumFlow
        ? "Informe seu e-mail e crie uma senha. Suas fotos selecionadas ficam salvas."
        : "Crie uma conta para salvar seus projetos e continuar.";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setInfoMessage("");

    const cleanPassword = password;
    if (!cleanPassword || cleanPassword.length < 6) {
      setError("Digite uma senha com pelo menos 6 caracteres.");
      return;
    }

    let authEmail = email.trim().toLowerCase();
    let normalizedPhone: string | null = null;

    if (contactMethod === "whatsapp") {
      normalizedPhone = normalizeWhatsappDigits(whatsapp);
      if (!normalizedPhone) {
        setError("Digite seu WhatsApp com DDD (11 dígitos), ex: (11) 99999-9999.");
        return;
      }
      authEmail = whatsappPseudoEmail(normalizedPhone);
    } else if (!authEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail)) {
      setError("Digite um e-mail válido.");
      return;
    }

    setSubmitting(true);
    try {
      try {
        window.localStorage.setItem("clauthor_keep_signed_in", keepSignedIn ? "1" : "0");
      } catch {
        // ignore storage errors
      }

      const metadata: Record<string, string | undefined> = {
        full_name: fullName.trim() || undefined,
        whatsapp: normalizedPhone ?? undefined,
        contact_method: contactMethod,
        entry_source: source,
        selected_plan: selectedPlan?.planId ?? undefined,
        selected_billing: selectedPlan?.billing ?? undefined,
      };

      const redirectTarget = isAlbumFlow
        ? `${window.location.origin}${albumStudioHref?.startsWith("/space?") ? albumStudioHref : "/space?view=studio"}`
        : `${window.location.origin}/space`;

      const result =
        mode === "signup"
          ? await supabase.auth.signUp({
              email: authEmail,
              password: cleanPassword,
              options: {
                emailRedirectTo: redirectTarget,
                data: metadata,
              },
            })
          : await supabase.auth.signInWithPassword({
              email: authEmail,
              password: cleanPassword,
            });

      if (result.error) {
        setError(mapQuickAuthError(result.error, mode, contactMethod));
        setSubmitting(false);
        return;
      }

      const user = result.data.user;
      if (!user) {
        setError("Não conseguimos iniciar sua sessão agora. Tente novamente.");
        setSubmitting(false);
        return;
      }

      // Persist lightweight continuity without blocking or bloating signup metadata
      if (result.data.session) {
        try {
          const continuity = buildCloudContinuityPayload();
          void supabase.auth.updateUser({ data: { clauthor_continuity: continuity } }).catch(() => {});
        } catch {
          // non-blocking
        }
      }

      // If Supabase requires email confirmation and didn't issue an active session yet
      if (mode === "signup" && !result.data.session) {
        if (contactMethod === "whatsapp") {
          const signInRetry = await supabase.auth.signInWithPassword({
            email: authEmail,
            password: cleanPassword,
          });
          if (signInRetry.data.session && signInRetry.data.user) {
            try {
              await callEnsureProfile({ data: { fullName: fullName.trim() || undefined } });
            } catch {
              // non-blocking
            }
            onSuccess({
              userId: signInRetry.data.user.id,
              mode,
              contactMethod,
              contactValue: normalizedPhone ?? authEmail,
            });
            return;
          }
          setContactMethod("email");
          setError(
            "Para ativar sua conta agora, informe seu E-mail acima (a confirmação por e-mail está ativa no servidor).",
          );
          setSubmitting(false);
          return;
        }
        setInfoMessage(
          "Conta criada! Confirme o link enviado ao seu e-mail para entrar direto no Estúdio com suas fotos selecionadas.",
        );
        setSubmitting(false);
        return;
      }

      // Ensure company_profiles row exists on the server with 1st-preview token allowance
      try {
        await callEnsureProfile({ data: { fullName: fullName.trim() || undefined } });
      } catch {
        // /space also self-heals via ensureUserProfile on mount
      }

      onSuccess({
        userId: user.id,
        mode,
        contactMethod,
        contactValue: contactMethod === "whatsapp" ? (normalizedPhone ?? whatsapp) : authEmail,
      });
    } catch {
      setError("Erro de conexão ao autenticar. Tente novamente.");
      setSubmitting(false);
    }
  };

  return (
    <div
      className="cl-quick-auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="cl-quick-auth-modal">
        <button
          type="button"
          className="cl-quick-auth-close"
          onClick={onClose}
          disabled={submitting}
          aria-label="Fechar"
        >
          <X size={18} />
        </button>

        <div className="cl-quick-auth-badge">
          <Sparkles size={13} aria-hidden="true" />
          {isAlbumFlow
            ? albumLabel || "Estúdio de Álbuns · Clauthor"
            : selectedPlan?.planName
              ? `Plano ${selectedPlan.planName} · ${selectedPlan.billing === "annual" ? "Anual" : "Mensal"}`
              : "Cadastro rápido · Clauthor"}
        </div>

        <h2 id="quick-auth-title" className="cl-quick-auth-title">
          {heading}
        </h2>
        <p className="cl-quick-auth-subtitle">{subtitle}</p>

        <div className="cl-quick-auth-method-tabs" role="tablist" aria-label="Forma de contato">
          <button
            type="button"
            role="tab"
            aria-selected={contactMethod === "email"}
            className={`cl-quick-auth-tab ${contactMethod === "email" ? "is-active" : ""}`}
            onClick={() => {
              setContactMethod("email");
              setError("");
            }}
          >
            <Mail size={14} aria-hidden="true" />
            E-mail
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={contactMethod === "whatsapp"}
            className={`cl-quick-auth-tab ${contactMethod === "whatsapp" ? "is-active" : ""}`}
            onClick={() => {
              setContactMethod("whatsapp");
              setError("");
            }}
          >
            <MessageCircle size={14} aria-hidden="true" />
            WhatsApp
          </button>
        </div>

        <form onSubmit={handleSubmit} method="post" className="cl-quick-auth-form" autoComplete="on">
          {contactMethod === "email" ? (
            <label className="cl-quick-auth-field" htmlFor="quick-auth-email">
              <span>E-mail</span>
              <div className="cl-quick-auth-input-wrap">
                <Mail size={15} className="cl-quick-auth-icon" aria-hidden="true" />
                <input
                  id="quick-auth-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="voce@suaempresa.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>
            </label>
          ) : (
            <label className="cl-quick-auth-field" htmlFor="quick-auth-whatsapp">
              <span>WhatsApp (com DDD)</span>
              <div className="cl-quick-auth-input-wrap">
                <MessageCircle size={15} className="cl-quick-auth-icon" aria-hidden="true" />
                <input
                  id="quick-auth-whatsapp"
                  name="tel"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="(11) 99999-9999"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatBrPhoneInput(e.target.value))}
                  required
                  autoFocus
                />
              </div>
            </label>
          )}

          <label className="cl-quick-auth-field" htmlFor="quick-auth-password">
            <span>{mode === "login" ? "Senha" : "Crie uma senha"}</span>
            <div className="cl-quick-auth-input-wrap">
              <Lock size={15} className="cl-quick-auth-icon" aria-hidden="true" />
              <input
                id="quick-auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="Mínimo de 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
              <button
                type="button"
                className="cl-quick-auth-eye"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          {mode === "signup" && (
            <label className="cl-quick-auth-field" htmlFor="quick-auth-name">
              <span>
                Nome <small>(opcional)</small>
              </span>
              <div className="cl-quick-auth-input-wrap">
                <User size={15} className="cl-quick-auth-icon" aria-hidden="true" />
                <input
                  id="quick-auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Como podemos te chamar?"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
            </label>
          )}

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 12,
              color: "#a1a1aa",
              cursor: "pointer",
              userSelect: "none",
            }}
          >
            <input
              type="checkbox"
              checked={keepSignedIn}
              onChange={(e) => setKeepSignedIn(e.target.checked)}
              style={{ width: 15, height: 15, accentColor: "#E5484D" }}
            />
            <span>Permanecer conectado neste dispositivo</span>
          </label>

          {error && (
            <div className="cl-quick-auth-alert is-error" role="alert">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="cl-quick-auth-alert is-success" role="status">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>{infoMessage}</span>
            </div>
          )}

          <button type="submit" className="cl-quick-auth-submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={16} className="ms-spinner" aria-hidden="true" />
                {mode === "login" ? "Entrando…" : "Criando sua conta…"}
              </>
            ) : (
              <>
                {mode === "login" ? "Entrar e continuar" : "Criar minha conta e continuar"}
                <ArrowRight size={16} aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <div className="cl-quick-auth-footer">
          <button
            type="button"
            className="cl-quick-auth-toggle"
            disabled={submitting}
            onClick={() => {
              setMode((m) => (m === "signup" ? "login" : "signup"));
              setError("");
              setInfoMessage("");
            }}
          >
            {mode === "signup" ? "Já tenho uma conta" : "Ainda não tenho conta · Criar agora"}
          </button>
        </div>
      </div>
    </div>
  );
}
