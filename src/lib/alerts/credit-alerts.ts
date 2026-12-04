export type CreditAlertLevel = "ok" | "warning" | "critical";

export interface AdminCreditAlertStatus {
  level: CreditAlertLevel;
  usedPercent: number;
  title: string;
  detail: string;
}

export interface UserCreditAlertStatus {
  level: CreditAlertLevel;
  title: string;
  detail: string;
}

const ADMIN_SOUND_MUTE_KEY = "clauthor_admin_alert_sound_muted_v1";

export function isAdminAlertSoundMuted(): boolean {
  try {
    return localStorage.getItem(ADMIN_SOUND_MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setAdminAlertSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(ADMIN_SOUND_MUTE_KEY, muted ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

/**
 * Pure threshold evaluator for global Admin API/token reserve.
 */
export function evaluateAdminReserveStatus(input: {
  reserveTotal: number;
  consumedTotal: number;
  available: number;
}): AdminCreditAlertStatus {
  const { reserveTotal, consumedTotal, available } = input;
  if (reserveTotal <= 0) {
    return {
      level: "ok",
      usedPercent: 0,
      title: "Reserva sem limite configurado",
      detail: "Defina uma reserva global de tokens para ativar alertas automáticos.",
    };
  }
  const usedPercent = Math.min(100, Math.round((consumedTotal / reserveTotal) * 100));
  if (available <= 0 || usedPercent >= 95) {
    return {
      level: "critical",
      usedPercent,
      title: "Alerta crítico: créditos de API quase esgotados",
      detail: `${usedPercent}% da reserva global foi consumida (${available.toLocaleString("pt-BR")} tokens disponíveis). Recarregue as APIs para evitar interrupções.`,
    };
  }
  if (usedPercent >= 80) {
    return {
      level: "warning",
      usedPercent,
      title: "Atenção: reserva de créditos das APIs abaixo de 20%",
      detail: `${usedPercent}% da reserva global já foi utilizada (${available.toLocaleString("pt-BR")} tokens restantes).`,
    };
  }
  return {
    level: "ok",
    usedPercent,
    title: "Reserva saudável",
    detail: `${usedPercent}% utilizado.`,
  };
}

/**
 * Pure threshold evaluator for gentle signed-in user low-credit notifications.
 */
export function evaluateUserCreditStatus(input: {
  tokenPercent: number;
  credits: number;
}): UserCreditAlertStatus {
  const { tokenPercent, credits } = input;
  if (tokenPercent >= 95) {
    return {
      level: "critical",
      title: "Seu limite de palavras está quase no fim",
      detail: `Você já usou ${tokenPercent}% do seu saldo. Recarregue quando quiser para continuar criando sem pausas.`,
    };
  }
  if (tokenPercent >= 80) {
    return {
      level: "warning",
      title: "Saldo de palavras abaixo de 20%",
      detail: `Você já utilizou ${tokenPercent}% do seu saldo mensal.`,
    };
  }
  if (credits <= 1) {
    return {
      level: "warning",
      title: credits === 0 ? "Seus créditos de vídeo acabaram" : "Resta apenas 1 crédito de vídeo",
      detail: "Recarregue créditos avulsos em Conta quando precisar gerar novos vídeos.",
    };
  }
  return { level: "ok", title: "", detail: "" };
}

/**
 * Synthesizes a clean, subtle two- or three-tone alert chime via Web Audio API.
 * Safe in SSR / headless / restricted autoplay environments.
 */
export function playAdminAlertChime(severity: "warning" | "critical" = "warning"): boolean {
  if (typeof window === "undefined") return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    const notes = severity === "critical" ? [880, 659.25, 880] : [659.25, 880];
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.26);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
    return true;
  } catch {
    return false;
  }
}
