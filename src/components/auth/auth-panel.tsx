import '@/styles/workspace.css';
import Image from '@/lib/next-compat/image';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, ChevronLeft, Eye, EyeOff, Loader2, LockKeyhole, MessageCircle } from 'lucide-react';
import { useRouter } from '@/lib/next-compat/navigation';
import { supabase } from '@/lib/supabase';
import { ensureUserProfile } from '@/lib/account/ensure-profile.functions';
import { normalizeWhatsappDigits, whatsappPseudoEmail } from '@/lib/whatsapp-auth';

type AuthMode = 'login' | 'signup';
type AuthMethod = 'email' | 'whatsapp';
type OnboardingStep = 1 | 2 | 3;
const TERMS_VERSION = 'terms-v1-2026-11-15';
const PRIVACY_VERSION = 'privacy-v1-2026-11-15';
const isResetMode = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('reset') === '1';

function formatBrPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

type OnboardingDraft = {
  full_name: string | null;
  company_name: string | null;
  company_segment: string | null;
  company_size: string | null;
  goals: string[];
  tools: string[];
  priority_problem: string | null;
  step: number;
};

const segments = ['Tecnologia e software', 'Serviços profissionais', 'Marketing e vendas', 'Finanças', 'Jurídico', 'Outro'];
const sizes = ['Só eu', '2–10 pessoas', '11–50 pessoas', '51–200 pessoas', '201+ pessoas'];
const goalOptions = ['Vendas e prospecção', 'Marketing e conteúdo', 'Atendimento', 'Reputação', 'Operações jurídicas', 'Produtividade e automação'];
const toolOptions = ['Gmail ou Google Workspace', 'Outlook ou Microsoft 365', 'WhatsApp', 'CRM', 'Notion ou documentos', 'Outro sistema'];

/** Turns sign-up / sign-in errors into a clear next step instead of a generic failure. */
function authErrorMessage(error: { message: string; code?: string }, mode: AuthMode): string {
  const code = error.code ?? '';
  const text = error.message.toLowerCase();
  if (code === 'user_already_exists' || text.includes('already registered')) return 'Este acesso já possui uma conta. Clique em "Entrar" para continuar.';
  if (code === 'weak_password' || text.includes('weak')) return 'Essa senha é fácil de adivinhar. Escolha outra com pelo menos 6 caracteres misturando letras e números.';
  if (code === 'email_address_invalid' || (text.includes('invalid') && text.includes('email'))) return 'Esse e-mail não foi aceito. Use um endereço de e-mail real.';
  if (code.startsWith('over_') || text.includes('rate limit')) return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente de novo.';
  if (code === 'email_not_confirmed') return 'Seu e-mail ainda não foi confirmado. Abra o link que enviamos ou entre novamente.';
  return mode === 'login' ? 'Login ou senha incorretos.' : 'Não foi possível criar a conta. Verifique os dados e tente novamente.';
}

type AuthPanelProps = {
  redirectTo?: string;
  onAuthenticated?: () => void;
};

export function AuthPanel({ redirectTo = '/space', onAuthenticated }: AuthPanelProps = {}) {
  const router = useRouter();
  const callEnsureProfile = useServerFn(ensureUserProfile);
  const [mode, setMode] = useState<AuthMode>('login');
  const [authMethod, setAuthMethod] = useState<AuthMethod>('email');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [step, setStep] = useState<OnboardingStep>(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [userId, setUserId] = useState('');
  const [resetMode, setResetMode] = useState(isResetMode);
  const recoveryRequested = useRef(isResetMode());
  const [forgotMode, setForgotMode] = useState(false);
  const [mfaFactor, setMfaFactor] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaUnavailable, setMfaUnavailable] = useState(false);

  const checkAssurance = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error || !data) throw new Error('assurance_unavailable');
      if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
        const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
        const factor = factors?.totp.find((item) => item.status === 'verified');
        if (factorsError || !factor) throw new Error('factor_unavailable');
        setMfaUnavailable(false);
        setMfaFactor(factor.id);
        setLoading(false);
        setSaving(false);
        return false;
      }
      setMfaFactor(null);
      setMfaUnavailable(false);
      return true;
    } catch {
      setMfaUnavailable(true);
      setErrorMessage('Não foi possível conferir a proteção da sua conta. Tente novamente.');
      setLoading(false);
      setSaving(false);
      return false;
    }
  }, []);
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [form, setForm] = useState({ email: '', password: '', phone: '', fullName: '', companyName: '', companySegment: '', companySize: '', goals: [] as string[], tools: [] as string[], priorityProblem: '' });

  const handleGoogleSignIn = async () => {
    setOauthLoading(true);
    setErrorMessage('');
    try {
      const target = `${window.location.origin}${redirectTo}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: target },
      });
      if (error) {
        setErrorMessage('Login com Google indisponível no momento. Use e-mail ou WhatsApp abaixo.');
        setOauthLoading(false);
      }
    } catch {
      setErrorMessage('Não foi possível iniciar o login com Google agora.');
      setOauthLoading(false);
    }
  };

  const hydrateDraft = useCallback(async (id: string) => {
    const { data, error } = await supabase.from('company_onboarding_drafts').select('full_name, company_name, company_segment, company_size, goals, tools, priority_problem, step').eq('user_id', id).maybeSingle();
    if (error) {
      setErrorMessage('Não conseguimos recuperar seu progresso agora. Tente novamente.');
      return false;
    }
    if (!data) return false;
    const draft = data as OnboardingDraft;
    setForm((current) => ({ ...current, fullName: draft.full_name ?? '', companyName: draft.company_name ?? '', companySegment: draft.company_segment ?? '', companySize: draft.company_size ?? '', goals: draft.goals ?? [], tools: draft.tools ?? [], priorityProblem: draft.priority_problem ?? '' }));
    setStep(Math.min(3, Math.max(2, draft.step)) as OnboardingStep);
    return true;
  }, []);

  useEffect(() => {
    let mounted = true;

    const resolveSession = async () => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!mounted) return;
      if (sessionError || !sessionData.session) {
        setLoading(false);
        return;
      }
      const id = sessionData.session.user.id;
      if (!mounted) return;
      setUserId(id);
      if (recoveryRequested.current || isResetMode()) {
        setResetMode(true);
        setLoading(false);
        return;
      }
      if (!await checkAssurance() || !mounted) return;
      if (onAuthenticated) {
        onAuthenticated();
        return;
      }
      router.replace(redirectTo);
    };

    resolveSession().catch(() => {
      if (mounted) {
        setErrorMessage('Não conseguimos abrir seu espaço agora. Tente novamente.');
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && mounted) {
        recoveryRequested.current = true;
        setResetMode(true);
        setLoading(false);
        return;
      }
      if (event === 'SIGNED_OUT' && mounted) {
        setUserId('');
        setStep(1);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [hydrateDraft, onAuthenticated, redirectTo, router, checkAssurance]);

  const updateField = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const toggleOption = (field: 'goals' | 'tools', value: string) => setForm((current) => ({ ...current, [field]: current[field].includes(value) ? current[field].filter((item) => item !== value) : [...current[field], value] }));

  const resumeAfterAuth = async (id: string) => {
    try {
      window.localStorage.setItem('clauthor_keep_signed_in', keepSignedIn ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    setUserId(id);
    if (!await checkAssurance()) return;
    try {
      await callEnsureProfile({ data: { fullName: form.fullName.trim() || undefined } });
    } catch {
      // non-blocking
    }
    if (onAuthenticated) {
      onAuthenticated();
      return;
    }
    router.replace(redirectTo);
  };

  const handleMfa = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mfaFactor || !/^\d{6}$/.test(mfaCode)) return;
    setSaving(true);
    setErrorMessage('');
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaFactor, code: mfaCode });
      if (error) throw error;
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error('session_unavailable');
      setMfaCode('');
      await resumeAfterAuth(data.session.user.id);
    } catch {
      setErrorMessage('Código inválido ou expirado. Confira o aplicativo autenticador e tente novamente.');
      setSaving(false);
    }
  };

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    if (mode === 'signup' && !termsAccepted) {
      setErrorMessage('Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.');
      setSaving(false);
      return;
    }

    if (!form.password || form.password.length < 6) {
      setErrorMessage('Digite uma senha com pelo menos 6 caracteres.');
      setSaving(false);
      return;
    }

    if (authMethod === 'whatsapp') {
      const normalizedDigits = normalizeWhatsappDigits(form.phone);
      if (!normalizedDigits) {
        setErrorMessage('Digite seu WhatsApp com DDD (11 dígitos), por exemplo (11) 99999-9999.');
        setSaving(false);
        return;
      }
      const pseudoEmail = whatsappPseudoEmail(normalizedDigits);
      const result = mode === 'signup'
        ? await supabase.auth.signUp({
            email: pseudoEmail,
            password: form.password,
            options: { data: { whatsapp: normalizedDigits, contact_method: 'whatsapp' } },
          })
        : await supabase.auth.signInWithPassword({ email: pseudoEmail, password: form.password });
      if (result.error) {
        setErrorMessage(result.error.message.includes('already registered')
          ? 'Este WhatsApp já possui uma conta. Clique em "Entrar" para continuar.'
          : mode === 'login' ? 'WhatsApp ou senha incorretos.' : 'Não foi possível criar a conta. Verifique o número e tente novamente.');
        setSaving(false);
        return;
      }
      if (!result.data.user) {
        setErrorMessage('Não conseguimos iniciar sua conta agora. Tente novamente.');
        setSaving(false);
        return;
      }
      if (mode === 'signup' && !result.data.session) {
        const retry = await supabase.auth.signInWithPassword({ email: pseudoEmail, password: form.password });
        if (retry.data.session && retry.data.user) {
          await resumeAfterAuth(retry.data.user.id);
          return;
        }
        setSuccessMessage('Conta criada! Agora clique em Entrar com seu WhatsApp e senha.');
        setMode('login');
        setSaving(false);
        return;
      }
      if (mode === 'signup') {
        void supabase.rpc('record_legal_acceptance', {
          p_terms_version: TERMS_VERSION,
          p_privacy_version: PRIVACY_VERSION,
        });
      }
      await resumeAfterAuth(result.data.user.id);
      return;
    }

    const result = mode === 'signup'
      ? await supabase.auth.signUp({ email: form.email.trim().toLowerCase(), password: form.password, options: { emailRedirectTo: `${window.location.origin}${redirectTo}` } })
      : await supabase.auth.signInWithPassword({ email: form.email.trim().toLowerCase(), password: form.password });
    if (result.error) {
      setErrorMessage(authErrorMessage(result.error, mode));
      setSaving(false);
      return;
    }
    if (!result.data.user) {
      setErrorMessage('Não conseguimos iniciar sua conta agora. Tente novamente.');
      setSaving(false);
      return;
    }
    if (mode === 'signup' && !result.data.session) {
      setSuccessMessage('Conta criada! Confira seu e-mail para confirmar e entrar direto no seu espaço.');
      setSaving(false);
      return;
    }
    if (mode === 'signup') {
      void supabase.rpc('record_legal_acceptance', {
        p_terms_version: TERMS_VERSION,
        p_privacy_version: PRIVACY_VERSION,
      });
    }
    await resumeAfterAuth(result.data.user.id);
  };

  const handleForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    const { error } = await supabase.auth.resetPasswordForEmail(form.email, { redirectTo: `${window.location.origin}/login?reset=1` });
    setSaving(false);
    if (error) {
      setErrorMessage('Não conseguimos enviar o e-mail de recuperação. Verifique o endereço e tente novamente.');
      return;
    }
    setSuccessMessage('Enviamos um link de recuperação para o seu e-mail. Abra o link para definir uma nova senha.');
  };

  const handleSetNewPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    if (!form.password || form.password.length < 8) {
      setErrorMessage('Digite uma senha com pelo menos 8 caracteres.');
      setSaving(false);
      return;
    }
    const { data, error } = await supabase.auth.updateUser({ password: form.password });
    if (error || !data.user) {
      setErrorMessage('Este link de recuperação expirou ou já foi usado. Solicite um novo e tente novamente.');
      setSaving(false);
      setResetMode(false);
      return;
    }
    await resumeAfterAuth(data.user.id);
  };

  const saveCompanyContext = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    const { error } = await supabase.from('company_onboarding_drafts').upsert({ user_id: userId, full_name: form.fullName, company_name: form.companyName, company_segment: form.companySegment, company_size: form.companySize, step: 3 });
    setSaving(false);
    if (error) {
      setErrorMessage('Não conseguimos salvar seu progresso. Tente novamente.');
      return;
    }
    setStep(3);
  };

  const finishOnboarding = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    if (!termsAccepted) {
      setErrorMessage('Você precisa aceitar os Termos de Uso e a Política de Privacidade para continuar.');
      setSaving(false);
      return;
    }
    const { error: consentError } = await supabase.rpc('record_legal_acceptance', {
      p_terms_version: TERMS_VERSION,
      p_privacy_version: PRIVACY_VERSION,
    });
    if (consentError) {
      setErrorMessage('Não conseguimos registrar seu aceite legal. Tente novamente antes de continuar.');
      setSaving(false);
      return;
    }
    const profileFields = { full_name: form.fullName, company_name: form.companyName, company_segment: form.companySegment, company_size: form.companySize, goals: form.goals, tools: form.tools, priority_problem: form.priorityProblem, onboarding_step: 3, onboarding_completed: true };
    const { data: updatedRows, error: updateError } = await supabase.from('company_profiles').update(profileFields).eq('id', userId).select('id');
    let profileError = updateError;
    if (!updateError && !updatedRows?.length) {
      ({ error: profileError } = await supabase.from('company_profiles').insert({ id: userId, ...profileFields }));
    }
    if (profileError) {
      setErrorMessage('Não conseguimos concluir seu perfil. Revise os campos e tente novamente.');
      setSaving(false);
      return;
    }
    await supabase.from('company_onboarding_drafts').upsert({ user_id: userId, full_name: form.fullName, company_name: form.companyName, company_segment: form.companySegment, company_size: form.companySize, goals: form.goals, tools: form.tools, priority_problem: form.priorityProblem, step: 3, completed: true });
    router.replace('/space');
  };

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#09090b] text-xs text-white/60">
        <Loader2 size={16} className="mr-2 animate-spin" /> Preparando seu chat…
      </div>
    );
  }

  return (
    <main className="flex min-h-[100dvh] w-full items-center justify-center bg-[#09090b] px-4 py-8 text-white">
      <div className="w-full max-w-[392px]">
        <div className="mb-6 flex justify-center">
          <a href="/" className="inline-flex items-center opacity-95 transition hover:opacity-100">
            <Image
              src="/Clauthor_Logo_with_Red_Dot.png"
              alt="ClauThor"
              width={132}
              height={36}
              priority
              onError={(e) => {
                e.currentTarget.src = '/White_C_with_Red_Accent_Dot.png';
              }}
            />
          </a>
        </div>

        <section
          aria-labelledby="auth-title"
          className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-2xl shadow-black/60 sm:p-7"
        >
          {mfaUnavailable || mfaFactor ? (
            <form className="space-y-4" onSubmit={handleMfa}>
              <div className="text-center">
                <LockKeyhole className="mx-auto mb-3 text-white/80" size={26} />
                <h1 id="auth-title" className="text-lg font-semibold">Verificação em duas etapas</h1>
                <p className="mt-2 text-xs text-white/60">Confirme sua identidade para acessar sua conta.</p>
              </div>
              {mfaFactor && !mfaUnavailable && <label className="block text-xs text-white/70">
                Código do aplicativo autenticador
                <input className="mt-2 w-full rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-center text-sm tracking-widest" value={mfaCode} onChange={e => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />
              </label>}
              {errorMessage && <p role="alert" className="text-xs text-red-400">{errorMessage}</p>}
              {mfaUnavailable ? <button type="button" className="w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black" onClick={() => void resumeAfterAuth(userId)}>Tentar novamente</button> : <button type="submit" disabled={saving || mfaCode.length !== 6} className="w-full rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black disabled:opacity-40">{saving ? 'Verificando…' : 'Confirmar e entrar'}</button>}
              <button type="button" className="w-full text-xs text-white/70" onClick={async () => { const { error } = await supabase.auth.signOut(); if (error) { setErrorMessage('Não foi possível sair. Tente novamente.'); return; } setMfaUnavailable(false); setMfaFactor(null); setMfaCode(''); setResetMode(false); setSaving(false); setErrorMessage(''); }}>Voltar ao login</button>
            </form>
          ) : resetMode ? (
            <>
              <div className="mb-5 text-center">
                <h1 id="auth-title" className="text-lg font-semibold tracking-tight">
                  Definir nova senha
                </h1>
                <p className="mt-1 text-xs text-white/55">Escolha uma nova senha para continuar.</p>
              </div>
              <form className="space-y-3.5" onSubmit={handleSetNewPassword}>
                <label className="block text-xs text-white/70">
                  Nova senha
                  <div className="relative mt-1.5">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(event) => updateField('password', event.target.value)}
                      placeholder="Mínimo de 8 caracteres"
                      minLength={8}
                      required
                      autoComplete="new-password"
                      className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </label>
                {errorMessage && <p className="text-xs text-red-400">{errorMessage}</p>}
                {successMessage && <p className="text-xs text-emerald-400">{successMessage}</p>}
                <button
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : 'Salvar nova senha'}
                </button>
                <button
                  type="button"
                  className="inline-flex w-full items-center justify-center gap-1 text-xs text-white/55 hover:text-white"
                  onClick={() => {
                    recoveryRequested.current = false;
                    setResetMode(false);
                    setMode('login');
                    router.replace('/login');
                  }}
                >
                  <ChevronLeft size={14} /> Voltar para o login
                </button>
              </form>
            </>
          ) : forgotMode ? (
            <>
              <div className="mb-5 text-center">
                <h1 id="auth-title" className="text-lg font-semibold tracking-tight">
                  Recuperar acesso
                </h1>
                <p className="mt-1 text-xs text-white/55">Enviaremos um link para redefinir sua senha.</p>
              </div>
              <form className="space-y-3.5" onSubmit={handleForgotPassword}>
                <label className="block text-xs text-white/70">
                  E-mail
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) => updateField('email', event.target.value)}
                    placeholder="voce@empresa.com"
                    required
                    autoComplete="email"
                    className="mt-1.5 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
                  />
                </label>
                {errorMessage && <p className="text-xs text-red-400">{errorMessage}</p>}
                {successMessage && <p className="text-xs text-emerald-400">{successMessage}</p>}
                <button
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : 'Enviar link de recuperação'}
                </button>
                <button
                  type="button"
                  className="inline-flex w-full items-center justify-center gap-1 text-xs text-white/55 hover:text-white"
                  onClick={() => {
                    setForgotMode(false);
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                >
                  <ChevronLeft size={14} /> Voltar para o login
                </button>
              </form>
            </>
          ) : step === 1 ? (
            <>
              <div className="mb-5 text-center">
                <h1 id="auth-title" className="text-xl font-semibold tracking-tight">
                  {mode === 'signup' ? 'Criar conta' : 'Entrar no ClauThor'}
                </h1>
                <p className="mt-1 text-xs text-white/55">
                  {mode === 'signup'
                    ? 'Comece a criar sua marca e seus projetos no chat.'
                    : 'Entre rápido e continue de onde parou.'}
                </p>
              </div>

              {/* 1-click Google OAuth */}
              <button
                type="button"
                disabled={oauthLoading || saving}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-[#111] transition hover:bg-white/92 disabled:opacity-50"
              >
                {oauthLoading ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58v2.98h3.85c2.25-2.07 3.57-5.13 3.57-8.59z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.27v3.08C3.24 21.29 7.3 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.25 14.29A7.18 7.18 0 0 1 4.87 12c0-.8.14-1.57.38-2.29V6.63H1.27A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.27 5.37l3.98-3.08z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.3 0 3.24 2.71 1.27 6.63l3.98 3.08c.95-2.85 3.61-4.96 6.75-4.96z"
                    />
                  </svg>
                )}
                Continuar com Google
              </button>

              <div className="my-4 flex items-center gap-3 text-[11px] text-white/35">
                <span className="h-px flex-1 bg-white/10" />
                <span>ou</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              {/* Minimal method toggle */}
              <div className="mb-3.5 grid grid-cols-2 rounded-xl border border-white/10 bg-white/[0.03] p-1 text-xs">
                <button
                  type="button"
                  className={`rounded-lg py-1.5 font-medium transition ${
                    authMethod === 'email' ? 'bg-white/12 text-white' : 'text-white/55 hover:text-white'
                  }`}
                  onClick={() => {
                    setAuthMethod('email');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                >
                  E-mail
                </button>
                <button
                  type="button"
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
                    authMethod === 'whatsapp' ? 'bg-white/12 text-white' : 'text-white/55 hover:text-white'
                  }`}
                  onClick={() => {
                    setAuthMethod('whatsapp');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                >
                  <MessageCircle size={12} /> WhatsApp
                </button>
              </div>

              <form className="space-y-3" method="post" autoComplete="on" onSubmit={handleAuth}>
                {authMethod === 'email' ? (
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={(event) => updateField('email', event.target.value)}
                    placeholder="Seu e-mail"
                    aria-label="E-mail"
                    required
                    autoComplete="username"
                    inputMode="email"
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
                  />
                ) : (
                  <input
                    id="auth-phone"
                    name="tel"
                    type="tel"
                    value={form.phone}
                    onChange={(event) => updateField('phone', formatBrPhone(event.target.value))}
                    placeholder="WhatsApp (11) 99999-9999"
                    aria-label="WhatsApp"
                    required
                    autoComplete="tel"
                    inputMode="tel"
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
                  />
                )}

                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(event) => updateField('password', event.target.value)}
                    placeholder="Senha (mín. 6 caracteres)"
                    aria-label="Senha"
                    minLength={6}
                    required
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>

                {mode === 'signup' && (
                  <label className="flex items-start gap-2 text-[11px] leading-snug text-white/55">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(event) => setTermsAccepted(event.target.checked)}
                      required
                      className="mt-0.5 accent-white"
                    />
                    <span>
                      Aceito os{' '}
                      <a href="/termos-uso" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                        Termos
                      </a>{' '}
                      e a{' '}
                      <a
                        href="/politica-privacidade"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-white"
                      >
                        Privacidade
                      </a>
                      .
                    </span>
                  </label>
                )}

                {errorMessage && <p className="text-xs text-red-400">{errorMessage}</p>}
                {successMessage && <p className="text-xs text-emerald-400">{successMessage}</p>}

                <button
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
                  type="submit"
                  disabled={saving || oauthLoading}
                >
                  {saving ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <>
                      {mode === 'signup' ? 'Criar conta' : 'Entrar'}
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white/55">
                <button
                  type="button"
                  className="hover:text-white"
                  onClick={() => {
                    setMode(mode === 'login' ? 'signup' : 'login');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                >
                  {mode === 'login' ? 'Criar conta grátis' : 'Já tenho conta'}
                </button>
                {mode === 'login' && authMethod === 'email' && (
                  <button
                    type="button"
                    className="hover:text-white"
                    onClick={() => {
                      setForgotMode(true);
                      setErrorMessage('');
                      setSuccessMessage('');
                    }}
                  >
                    Esqueci minha senha
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="auth-progress">
                <span className="is-active" />
                <span className="is-active" />
                <span className={step === 3 ? 'is-active' : ''} />
              </div>
              <div className="auth-card-header">
                <span className="auth-step-label">
                  PASSO {step} DE 3 · {step === 2 ? 'CONTEXTO' : 'PRIORIDADES'}
                </span>
                <h2 id="auth-title">{step === 2 ? 'Vamos conhecer sua operação.' : 'O que você quer melhorar primeiro?'}</h2>
                <p>
                  {step === 2
                    ? 'Salvamos seu progresso para você poder continuar depois.'
                    : 'Escolha prioridades e conte o problema que mais importa agora.'}
                </p>
              </div>
              {step === 2 ? (
                <form className="auth-form" onSubmit={saveCompanyContext}>
                  <label>
                    Seu nome
                    <input value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)} placeholder="Como podemos chamar você?" required />
                  </label>
                  <label>
                    Nome da empresa
                    <input value={form.companyName} onChange={(event) => updateField('companyName', event.target.value)} placeholder="Nome da empresa ou projeto" required />
                  </label>
                  <div className="auth-form-row">
                    <label>
                      Segmento
                      <select value={form.companySegment} onChange={(event) => updateField('companySegment', event.target.value)} required>
                        <option value="">Escolha</option>
                        {segments.map((segment) => (
                          <option key={segment} value={segment}>
                            {segment}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Tamanho
                      <select value={form.companySize} onChange={(event) => updateField('companySize', event.target.value)} required>
                        <option value="">Escolha</option>
                        {sizes.map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {errorMessage && <p className="auth-error">{errorMessage}</p>}
                  <button className="auth-primary" type="submit" disabled={saving}>
                    {saving ? <Loader2 size={16} className="auth-spinner" /> : 'Continuar'}
                    {!saving && <ArrowRight size={16} />}
                  </button>
                  <button type="button" className="auth-back" onClick={() => setStep(1)}>
                    <ChevronLeft size={15} /> Voltar
                  </button>
                </form>
              ) : (
                <form className="auth-form" onSubmit={finishOnboarding}>
                  <fieldset className="auth-choice-fieldset">
                    <legend>Prioridades da empresa</legend>
                    <div className="auth-choice-grid">
                      {goalOptions.map((goal) => (
                        <label className="auth-choice" key={goal}>
                          <input type="checkbox" checked={form.goals.includes(goal)} onChange={() => toggleOption('goals', goal)} />
                          <span>{goal}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="auth-choice-fieldset">
                    <legend>Ferramentas que já utiliza</legend>
                    <div className="auth-choice-grid">
                      {toolOptions.map((tool) => (
                        <label className="auth-choice" key={tool}>
                          <input type="checkbox" checked={form.tools.includes(tool)} onChange={() => toggleOption('tools', tool)} />
                          <span>{tool}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label>
                    Problema prioritário <span className="auth-label-hint">opcional</span>
                    <textarea value={form.priorityProblem} onChange={(event) => updateField('priorityProblem', event.target.value)} placeholder="Qual tarefa ou gargalo você quer resolver primeiro?" rows={4} />
                  </label>
                  <label className="auth-legal-consent">
                    <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} required />
                    <span>
                      Li e aceito os{' '}
                      <a href="/termos-uso" target="_blank" rel="noopener noreferrer">
                        Termos de Uso
                      </a>{' '}
                      e a{' '}
                      <a href="/politica-privacidade" target="_blank" rel="noopener noreferrer">
                        Política de Privacidade
                      </a>
                      .
                    </span>
                  </label>
                  {errorMessage && <p className="auth-error">{errorMessage}</p>}
                  <button className="auth-primary" type="submit" disabled={saving}>
                    {saving ? <Loader2 size={16} className="auth-spinner" /> : 'Concluir e entrar'}
                    {!saving && <ArrowRight size={16} />}
                  </button>
                  <button type="button" className="auth-back" onClick={() => setStep(2)}>
                    <ChevronLeft size={15} /> Voltar
                  </button>
                </form>
              )}
            </>
          )}
        </section>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-white/35">
          <LockKeyhole size={11} aria-hidden="true" /> Acesso privado e protegido
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] text-white/45">
          <a href="/?landing=1" className="transition-colors hover:text-white">
            Conhecer a plataforma
          </a>
          <span aria-hidden="true" className="text-white/20">·</span>
          <a href="/estudio" className="transition-colors hover:text-white">
            Estúdio de Fotos
          </a>
        </div>
      </div>
    </main>
  );
}
