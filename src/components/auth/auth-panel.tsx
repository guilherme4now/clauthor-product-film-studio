
import Image from '@/lib/next-compat/image';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Eye, EyeOff, Loader2, LockKeyhole, MessageCircle, Sparkles } from 'lucide-react';
import { useRouter } from '@/lib/next-compat/navigation';
import { supabase } from '@/lib/supabase';
import { lovable } from '@/integrations/lovable/index';
import { normalizeWhatsappDigits, whatsappPseudoEmail } from '@/lib/whatsapp-auth';

type AuthMode = 'login' | 'signup';
type AuthMethod = 'email' | 'whatsapp';
type OnboardingStep = 1 | 2 | 3;
const TERMS_VERSION = 'terms-v1-2026-11-15';
const PRIVACY_VERSION = 'privacy-v1-2026-11-15';
const isResetMode = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('reset') === '1';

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
  if (code === 'user_already_exists' || text.includes('already registered')) return 'Este e-mail já possui uma conta. Clique em "Entrar" para continuar.';
  if (code === 'weak_password' || text.includes('weak')) return 'Essa senha é fácil de adivinhar ou já apareceu em vazamentos na internet. Escolha outra, misturando letras, números e símbolos.';
  if (code === 'email_address_invalid' || text.includes('invalid') && text.includes('email')) return 'Esse e-mail não foi aceito. Use um endereço de e-mail real.';
  if (code.startsWith('over_') || text.includes('rate limit')) return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
  if (code === 'email_not_confirmed') return 'Seu e-mail ainda não foi confirmado. Abra o link que enviamos ou crie a conta novamente.';
  return mode === 'login' ? 'E-mail ou senha incorretos.' : 'Não foi possível criar a conta. Verifique os dados e tente novamente.';
}

export function AuthPanel() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>('signup');
  const [authMethod, setAuthMethod] = useState<AuthMethod>('email');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<OnboardingStep>(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [userId, setUserId] = useState('');
  const [resetMode, setResetMode] = useState(isResetMode);
  const [forgotMode, setForgotMode] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', phone: '', fullName: '', companyName: '', companySegment: '', companySize: '', goals: [] as string[], tools: [] as string[], priorityProblem: '' });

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
      const { data: profile, error: profileError } = await supabase.from('company_profiles').select('id, onboarding_completed, role').eq('id', id).maybeSingle();
      if (!mounted) return;
      if (profileError) {
        setErrorMessage('Não conseguimos verificar seu espaço agora. Tente novamente.');
        setLoading(false);
        return;
      }
      setUserId(id);
      if (profile?.role === 'admin') {
        router.replace('/admin');
        return;
      }
      if (profile?.onboarding_completed !== false && profile) {
        router.replace('/space');
        return;
      }
      const restored = await hydrateDraft(id);
      if (mounted) {
        if (!restored) setStep(2);
        setLoading(false);
      }
    };

    resolveSession().catch(() => {
      if (mounted) {
        setErrorMessage('Não conseguimos abrir seu espaço agora. Tente novamente.');
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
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
  }, [hydrateDraft, router]);

  const updateField = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const toggleOption = (field: 'goals' | 'tools', value: string) => setForm((current) => ({ ...current, [field]: current[field].includes(value) ? current[field].filter((item) => item !== value) : [...current[field], value] }));

  const resumeAfterAuth = async (id: string) => {
    const { data: profile, error: profileError } = await supabase.from('company_profiles').select('id, onboarding_completed, role').eq('id', id).maybeSingle();
    if (profileError) {
      setErrorMessage('Não conseguimos verificar seu espaço agora. Tente novamente.');
      setSaving(false);
      return;
    }
    setUserId(id);
    if (profile?.role === 'admin') {
      router.replace('/admin');
      return;
    }
    if (profile?.onboarding_completed !== false && profile) {
      router.replace('/space');
      return;
    }
    const restored = await hydrateDraft(id);
    if (!restored) setStep(2);
    setSaving(false);
  };

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    if (mode === 'signup' && authMethod === 'whatsapp') {
      setErrorMessage('Cadastro por WhatsApp está pausado até ativarmos a confirmação do número por código. Use seu e-mail para criar a conta.');
      setSaving(false);
      return;
    }
    if (mode === 'signup' && !termsAccepted) {
      setErrorMessage('Para criar a conta, você precisa aceitar os Termos de Uso e a Política de Privacidade.');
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
        setErrorMessage('Digite um número de celular com DDD (11 dígitos), por exemplo (11) 99999-9999.');
        setSaving(false);
        return;
      }
      const pseudoEmail = whatsappPseudoEmail(normalizedDigits);
      const result = mode === 'signup'
        ? await supabase.auth.signUp({ email: pseudoEmail, password: form.password })
        : await supabase.auth.signInWithPassword({ email: pseudoEmail, password: form.password });
      if (result.error) {
        setErrorMessage(result.error.message.includes('already registered')
          ? 'Este número já possui uma conta. Entre para continuar.'
          : mode === 'login' ? 'Número ou senha incorretos.' : 'Não foi possível criar a conta. Verifique o número e tente novamente.');
        setSaving(false);
        return;
      }
      if (!result.data.user) {
        setErrorMessage('Não conseguimos iniciar sua conta agora. Tente novamente.');
        setSaving(false);
        return;
      }
      if (mode === 'signup' && !result.data.session) {
        setSuccessMessage('Quase lá! Volte e entre com seu número e senha para continuar.');
        setMode('login');
        setSaving(false);
        return;
      }
      await resumeAfterAuth(result.data.user.id);
      return;
    }

    const result = mode === 'signup'
      ? await supabase.auth.signUp({ email: form.email, password: form.password, options: { emailRedirectTo: `${window.location.origin}/login` } })
      : await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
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
      setSuccessMessage('Confira seu e-mail para confirmar a conta e depois volte para entrar.');
      setSaving(false);
      return;
    }
    if (mode === 'signup') {
      const { error: consentError } = await supabase.rpc('record_legal_acceptance', {
        p_terms_version: TERMS_VERSION,
        p_privacy_version: PRIVACY_VERSION,
      });
      if (consentError) {
        setErrorMessage('A conta foi criada, mas não conseguimos registrar seu aceite. Tente entrar novamente e concluir o onboarding.');
        setSaving(false);
        return;
      }
    }
    await resumeAfterAuth(result.data.user.id);
  };

  const handleGoogle = async () => {
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    const result = await lovable.auth.signInWithOAuth('google', { redirect_uri: `${window.location.origin}/login` });
    if (result.error) {
      setErrorMessage('Não foi possível entrar com o Google. Tente novamente.');
      setSaving(false);
      return;
    }
    if (result.redirected) return;
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      await resumeAfterAuth(data.session.user.id);
      return;
    }
    setSaving(false);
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
    if (!form.password || form.password.length < 6) {
      setErrorMessage('Digite uma senha com pelo menos 6 caracteres.');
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
    const { data: updatedProfile } = await supabase.from('company_profiles').select('role').eq('id', userId).maybeSingle();
    router.replace(updatedProfile?.role === 'admin' ? '/admin' : '/space');
  };

  if (loading) return <div className="auth-loading"><Loader2 size={18} className="auth-spinner" />Preparando seu espaço</div>;

  return (
    <main className="auth-page auth-page-dark">
      <div className="auth-aurora" aria-hidden="true">
        <span className="auth-aurora-blob auth-aurora-1" />
        <span className="auth-aurora-blob auth-aurora-2" />
        <span className="auth-aurora-blob auth-aurora-3" />
        <span className="auth-grid-overlay" />
      </div>

      <div className="auth-layout">
        <section className="auth-pitch">
          <a href="/" className="auth-logo"><Image src="/Clauthor_Logo_with_Red_Dot.png" alt="clauthor" width={150} height={42} priority onError={(e) => { e.currentTarget.src = '/White_C_with_Red_Accent_Dot.png'; }} /></a>
          <div className="auth-pitch-copy">
            <span className="auth-eyebrow"><Sparkles size={13} /> Um lugar. Muitos times.</span>
            <h1>Trabalho pronto, no seu ritmo.</h1>
            <p>Conte como sua empresa trabalha e prepare um espaço com agentes alinhados aos seus objetivos.</p>
            <ul className="auth-pitch-list"><li><Check size={13} /> Contexto organizado antes do primeiro passo</li><li><Check size={13} /> Próximos passos claros para sua equipe</li><li><Check size={13} /> Revisão humana antes de qualquer decisão</li></ul>
          </div>
          <div className="auth-pitch-footer">
            <span className="auth-pitch-status"><span className="auth-pitch-dot" /> Sistema ativo</span>
          </div>
        </section>

        <section className="auth-card" aria-labelledby="auth-title">
          {resetMode ? (
            <>
              <div className="auth-card-header">
                <span className="auth-step-label">RECUPERAÇÃO DE CONTA</span>
                <h2 id="auth-title">Defina uma nova senha.</h2>
                <p>Escolha uma senha nova para continuar acessando seu espaço.</p>
              </div>
              <form className="auth-form" onSubmit={handleSetNewPassword}>
                <label>Nova senha
                  <div className="auth-password-field">
                    <input type={showPassword ? 'text' : 'password'} value={form.password} onChange={(event) => updateField('password', event.target.value)} placeholder="Mínimo de 6 caracteres" minLength={6} required autoComplete="new-password" />
                    <button type="button" className="auth-password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
                {errorMessage && <p className="auth-error">{errorMessage}</p>}
                {successMessage && <p className="auth-success">{successMessage}</p>}
                <button className="auth-primary" type="submit" disabled={saving}>
                  {saving ? <Loader2 size={16} className="auth-spinner" /> : 'Salvar nova senha'}
                  {!saving && <ArrowRight size={16} />}
                </button>
                <button type="button" className="auth-back" onClick={() => { setResetMode(false); setMode('login'); }}><ChevronLeft size={15} /> Voltar para o login</button>
              </form>
            </>
          ) : forgotMode ? (
            <>
              <div className="auth-card-header">
                <span className="auth-step-label">RECUPERAÇÃO DE CONTA</span>
                <h2 id="auth-title">Recuperar acesso.</h2>
                <p>Informe seu e-mail e enviaremos um link para você definir uma nova senha.</p>
              </div>
              <form className="auth-form" onSubmit={handleForgotPassword}>
                <label>E-mail
                  <input type="email" value={form.email} onChange={(event) => updateField('email', event.target.value)} placeholder="voce@empresa.com" required autoComplete="email" />
                </label>
                {errorMessage && <p className="auth-error">{errorMessage}</p>}
                {successMessage && <p className="auth-success">{successMessage}</p>}
                <button className="auth-primary" type="submit" disabled={saving}>
                  {saving ? <Loader2 size={16} className="auth-spinner" /> : 'Enviar link de recuperação'}
                  {!saving && <ArrowRight size={16} />}
                </button>
                <button type="button" className="auth-back" onClick={() => { setForgotMode(false); setErrorMessage(''); setSuccessMessage(''); }}><ChevronLeft size={15} /> Voltar para o login</button>
              </form>
            </>
          ) : step === 1 ? (
            <>
              <div className="auth-card-header">
                <span className="auth-step-label">{mode === 'signup' ? 'COMECE AGORA' : 'BEM-VINDO DE VOLTA'}</span>
                <h2 id="auth-title">{mode === 'signup' ? 'Crie seu espaço de trabalho.' : 'Entre no seu espaço.'}</h2>
                <p>{mode === 'signup' ? 'Seu primeiro passo para colocar um time em campo.' : 'Continue de onde você parou.'}</p>
              </div>

              <div className="auth-tabs">
                <button className={mode === 'signup' ? 'is-active' : ''} onClick={() => { setMode('signup'); setErrorMessage(''); setSuccessMessage(''); }}>Criar conta</button>
                <button className={mode === 'login' ? 'is-active' : ''} onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}>Entrar</button>
              </div>

              <button type="button" className="auth-google" onClick={handleGoogle} disabled={saving}>
                <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
                <span>Continuar com Google</span>
              </button>
              <div className="auth-divider"><span>ou use seu e-mail</span></div>

              <div className="auth-method-switch">
                <button type="button" className={authMethod === 'email' ? 'is-active' : ''} onClick={() => { setAuthMethod('email'); setErrorMessage(''); setSuccessMessage(''); }}>
                  <span className="auth-method-icon">@</span> E-mail
                </button>
                <button type="button" className={authMethod === 'whatsapp' ? 'is-active' : ''} onClick={() => { setAuthMethod('whatsapp'); setErrorMessage(''); setSuccessMessage(''); }}>
                  <MessageCircle size={14} /> WhatsApp
                </button>
              </div>

              <form className="auth-form" onSubmit={handleAuth}>
                {authMethod === 'email' ? (
                  <label>E-mail
                    <input type="email" value={form.email} onChange={(event) => updateField('email', event.target.value)} placeholder="voce@empresa.com" required autoComplete="email" />
                  </label>
                ) : (
                  <label>WhatsApp
                    <input type="tel" value={form.phone} onChange={(event) => updateField('phone', event.target.value)} placeholder="(11) 99999-9999" required autoComplete="tel" />
                    <span className="auth-form-hint">
                      {mode === 'signup'
                        ? 'Novos cadastros por WhatsApp estão pausados até a confirmação do número por código. Selecione E-mail para criar sua conta.'
                        : 'Este acesso legado ainda não confirma a titularidade do número por código.'}
                    </span>
                  </label>
                )}
                <label>Senha
                  <div className="auth-password-field">
                    <input type={showPassword ? 'text' : 'password'} value={form.password} onChange={(event) => updateField('password', event.target.value)} placeholder="Mínimo de 6 caracteres" minLength={6} required autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
                    <button type="button" className="auth-password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                {mode === 'signup' && authMethod === 'email' ? (
                  <label className="auth-legal-consent">
                    <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} required />
                    <span>
                      Li e aceito os <a href="/termos-uso" target="_blank" rel="noopener noreferrer">Termos de Uso</a> e a{' '}
                      <a href="/politica-privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.
                    </span>
                  </label>
                ) : null}

                {errorMessage && <p className="auth-error">{errorMessage}</p>}
                {successMessage && <p className="auth-success">{successMessage}</p>}
                <button className="auth-primary" type="submit" disabled={saving}>
                  {saving ? <Loader2 size={16} className="auth-spinner" /> : mode === 'signup' ? 'Continuar' : 'Entrar'}
                  {!saving && <ArrowRight size={16} />}
                </button>
                {mode === 'login' && authMethod === 'email' && (
                  <button type="button" className="auth-back" onClick={() => { setForgotMode(true); setErrorMessage(''); setSuccessMessage(''); }} style={{ justifyContent: 'center' }}>Esqueci minha senha</button>
                )}
              </form>

              <div className="auth-safe-note"><LockKeyhole size={13} /> Seus dados ficam privados e protegidos.</div>
            </>
          ) : (
            <>
              <div className="auth-progress"><span className="is-active" /><span className="is-active" /><span className={step === 3 ? 'is-active' : ''} /></div>
              <div className="auth-card-header">
                <span className="auth-step-label">PASSO {step} DE 3 · {step === 2 ? 'CONTEXTO' : 'PRIORIDADES'}</span>
                <h2 id="auth-title">{step === 2 ? 'Vamos conhecer sua operação.' : 'O que você quer melhorar primeiro?'}</h2>
                <p>{step === 2 ? 'Salvamos seu progresso para você poder continuar depois.' : 'Escolha prioridades e conte o problema que mais importa agora.'}</p>
              </div>
              {step === 2 ? (
                <form className="auth-form" onSubmit={saveCompanyContext}>
                  <label>Seu nome<input value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)} placeholder="Como podemos chamar você?" required /></label>
                  <label>Nome da empresa<input value={form.companyName} onChange={(event) => updateField('companyName', event.target.value)} placeholder="Nome da empresa ou projeto" required /></label>
                  <div className="auth-form-row">
                    <label>Segmento<select value={form.companySegment} onChange={(event) => updateField('companySegment', event.target.value)} required><option value="">Escolha</option>{segments.map((segment) => <option key={segment} value={segment}>{segment}</option>)}</select></label>
                    <label>Tamanho<select value={form.companySize} onChange={(event) => updateField('companySize', event.target.value)} required><option value="">Escolha</option>{sizes.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
                  </div>
                  {errorMessage && <p className="auth-error">{errorMessage}</p>}
                  <button className="auth-primary" type="submit" disabled={saving}>{saving ? <Loader2 size={16} className="auth-spinner" /> : 'Continuar'}{!saving && <ArrowRight size={16} />}</button>
                  <button type="button" className="auth-back" onClick={() => setStep(1)}><ChevronLeft size={15} /> Voltar</button>
                </form>
              ) : (
                <form className="auth-form" onSubmit={finishOnboarding}>
                  <fieldset className="auth-choice-fieldset"><legend>Prioridades da empresa</legend><div className="auth-choice-grid">{goalOptions.map((goal) => <label className="auth-choice" key={goal}><input type="checkbox" checked={form.goals.includes(goal)} onChange={() => toggleOption('goals', goal)} /><span>{goal}</span></label>)}</div></fieldset>
                  <fieldset className="auth-choice-fieldset"><legend>Ferramentas que já utiliza</legend><div className="auth-choice-grid">{toolOptions.map((tool) => <label className="auth-choice" key={tool}><input type="checkbox" checked={form.tools.includes(tool)} onChange={() => toggleOption('tools', tool)} /><span>{tool}</span></label>)}</div></fieldset>
                  <label>Problema prioritário <span className="auth-label-hint">opcional</span><textarea value={form.priorityProblem} onChange={(event) => updateField('priorityProblem', event.target.value)} placeholder="Qual tarefa ou gargalo você quer resolver primeiro?" rows={4} /></label>
                  <label className="auth-legal-consent">
                    <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} required />
                    <span>
                      Li e aceito os <a href="/termos-uso" target="_blank" rel="noopener noreferrer">Termos de Uso</a> e a{' '}
                      <a href="/politica-privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.
                    </span>
                  </label>
                  {errorMessage && <p className="auth-error">{errorMessage}</p>}
                  <button className="auth-primary" type="submit" disabled={saving}>{saving ? <Loader2 size={16} className="auth-spinner" /> : 'Concluir e entrar'}{!saving && <ArrowRight size={16} />}</button>
                  <button type="button" className="auth-back" onClick={() => setStep(2)}><ChevronLeft size={15} /> Voltar</button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
