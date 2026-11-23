export const SHERLOCK_TEST_USERNAME = "sherlock-project";
export const SHERLOCK_VERSION = "0.16.2";
export const SHERLOCK_COMMIT = "a38ba54fda799cd786a2ab67a50143e1a63169e6";

const GITHUB_USERNAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const ANSI = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007]*(?:\u0007|\u001b\\))/g;
const URL_CREDENTIALS = /(https?:\/\/)[^/@\s]+:[^/@\s]+@/gi;
const SECRET_ASSIGNMENT = /\b(authorization|api[_-]?key|apikey|token|secret|password)(\s*[:=]\s*)(?:bearer\s+)?([^\s,;]+)/gi;

export function validateSingleGithubUsername(value: unknown): value is string {
  return typeof value === "string" && GITHUB_USERNAME.test(value);
}

export function resolveRunnerUrl(configured: string | undefined, production: boolean): string {
  const candidate = configured?.trim() || (production ? "" : "http://127.0.0.1:8765");
  if (!candidate) return "";
  try {
    const url = new URL(candidate);
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback && !production)) return "";
    if (url.username || url.password || url.search || url.hash) return "";
    return url.origin;
  } catch {
    return "";
  }
}

export function sanitizeTechnicalText(value: string, maxLength = 60_000): string {
  const clean = value
    .replace(/\0/g, "�")
    .replace(ANSI, "")
    .replace(URL_CREDENTIALS, "$1[REDACTED]@")
    .replace(SECRET_ASSIGNMENT, (_match, key: string, separator: string) => `${key}${separator}[REDACTED]`);
  return clean.length > maxLength
    ? `${clean.slice(0, maxLength)}\n[log truncado pelo limite de segurança]`
    : clean;
}

export function fullTechnicalError(error: unknown): string {
  const detail = error instanceof Error
    ? `${error.name}: ${error.message}${error.stack ? `\n${error.stack}` : ""}`
    : String(error);
  return sanitizeTechnicalText(detail);
}
