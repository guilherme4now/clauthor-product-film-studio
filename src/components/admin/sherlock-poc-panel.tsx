import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileTerminal,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { invokeFunction } from "@/lib/backend/invoke";
import { SHERLOCK_TEST_USERNAME, validateSingleGithubUsername } from "@/lib/backend/handlers/shared/sherlock-poc";

type Execution = {
  completed: boolean;
  exitCode: number | null;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
};

type SherlockReport = {
  installed: boolean;
  version: string | null;
  expectedVersion: string;
  source: { repository: string; commit: string };
  scope: { sites: string[]; singleUsername: boolean; proxies: boolean };
  execution: Execution | null;
  username: string | null;
  sites: Array<{ name: string; status: string }>;
  results: Array<{ site: string; url: string }>;
  errors: string[];
  logs: string;
  technicalError: string | null;
};

function StatusBadge({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`ds-badge ${ok ? "ds-badge-success" : "ds-badge-danger"}`} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      {ok ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
      {children}
    </span>
  );
}

export function SherlockPocPanel() {
  const [username, setUsername] = useState(SHERLOCK_TEST_USERNAME);
  const [status, setStatus] = useState<SherlockReport | null>(null);
  const [report, setReport] = useState<SherlockReport | null>(null);
  const [checking, setChecking] = useState(true);
  const [running, setRunning] = useState(false);
  const [accessError, setAccessError] = useState("");

  const checkStatus = useCallback(async () => {
    setChecking(true);
    setAccessError("");
    const { data, error } = await invokeFunction<SherlockReport>("sherlock-poc", { body: { action: "status" } });
    if (error) setAccessError(error.message);
    if (data) setStatus(data);
    setChecking(false);
  }, []);

  useEffect(() => { void checkStatus(); }, [checkStatus]);

  const run = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateSingleGithubUsername(username) || running) return;
    setRunning(true);
    setAccessError("");
    setReport(null);
    const { data, error } = await invokeFunction<SherlockReport>("sherlock-poc", {
      body: { action: "run", username },
    });
    if (error) setAccessError(error.message);
    if (data) {
      setReport(data);
      setStatus((current) => ({ ...(current ?? data), ...data, execution: current?.execution ?? null, sites: current?.sites ?? [], results: current?.results ?? [] }));
    }
    setRunning(false);
  };

  const visible = report ?? status;
  const validUsername = validateSingleGithubUsername(username);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="ds-card ds-card-pad-lg" style={{ borderLeft: "3px solid hsl(var(--scheme-primary))" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <ShieldCheck size={22} style={{ color: "hsl(var(--scheme-primary))", flexShrink: 0 }} />
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Prova de conceito controlada</h2>
            <p style={{ fontSize: 13, color: "hsl(var(--scheme-muted-foreground))", marginTop: 6, lineHeight: 1.6 }}>
              Uma consulta pública por vez, somente no GitHub. Sem pesquisa em massa, proxies, automação de navegador, login ou coleta privada.
            </p>
            <a href="https://github.com/sherlock-project/sherlock" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, marginTop: 8 }}>
              Repositório oficial <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>

      {accessError && (
        <div role="alert" style={{ padding: 14, borderRadius: 10, background: "hsl(var(--scheme-destructive) / 0.08)", color: "hsl(var(--scheme-destructive))", fontSize: 13 }}>
          {accessError}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: 12 }}>
        <div className="ds-stat">
          <div className="ds-stat-label">Instalação no serviço</div>
          <div style={{ marginTop: 10 }}>{checking ? <LoaderCircle size={18} className="ds-spinner" /> : <StatusBadge ok={status?.installed === true}>{status?.installed ? "Instalado" : "Indisponível"}</StatusBadge>}</div>
        </div>
        <div className="ds-stat">
          <div className="ds-stat-label">Versão fixa</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 5 }}>{status?.version ?? "—"}</div>
          <small style={{ color: "hsl(var(--scheme-muted-foreground))" }}>Esperada: {status?.expectedVersion ?? "0.16.2"}</small>
        </div>
        <div className="ds-stat">
          <div className="ds-stat-label">Última execução</div>
          <div style={{ marginTop: 10 }}>{report?.execution ? <StatusBadge ok={report.execution.completed}>{report.execution.completed ? "Concluída" : "Não concluída"}</StatusBadge> : <span style={{ fontSize: 13, color: "hsl(var(--scheme-muted-foreground))" }}>Ainda não executada</span>}</div>
        </div>
      </div>

      <form className="ds-card ds-card-pad-lg" onSubmit={run}>
        <label htmlFor="sherlock-username" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Nome de usuário público autorizado</label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            id="sherlock-username"
            className="ds-input"
            value={username}
            onChange={(event) => setUsername(event.target.value.trim())}
            placeholder="sherlock-project"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={39}
            disabled={running}
            aria-describedby="sherlock-username-help"
            style={{ flex: "1 1 240px" }}
          />
          <button className="ds-btn ds-btn-primary" type="submit" disabled={!validUsername || running} style={{ flex: "0 1 auto" }}>
            {running ? <LoaderCircle size={15} className="ds-spinner" /> : <Search size={15} />}
            {running ? "Consultando GitHub..." : "Executar teste"}
          </button>
          <button className="ds-btn ds-btn-ghost" type="button" onClick={() => void checkStatus()} disabled={checking || running} title="Verificar instalação novamente">
            <RefreshCw size={15} /> <span className="sr-only">Atualizar status</span>
          </button>
        </div>
        <small id="sherlock-username-help" style={{ display: "block", marginTop: 8, color: validUsername ? "hsl(var(--scheme-muted-foreground))" : "hsl(var(--scheme-destructive))" }}>
          {validUsername ? "Escopo fixo: GitHub · tempo máximo: 45 segundos." : "Use apenas um nome válido do GitHub, sem espaços ou comandos."}
        </small>
      </form>

      {visible?.technicalError && (
        <section className="ds-card ds-card-pad-lg" aria-labelledby="sherlock-technical-error">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <AlertCircle size={17} style={{ color: "hsl(var(--scheme-destructive))" }} />
            <h3 id="sherlock-technical-error" style={{ fontSize: 15, margin: 0 }}>Erro técnico completo</h3>
          </div>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 360, overflow: "auto", margin: 0, fontSize: 12, lineHeight: 1.6 }}>{visible.technicalError}</pre>
        </section>
      )}

      {report && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16 }}>
            <section className="ds-card ds-card-pad-lg">
              <h3 style={{ fontSize: 15, marginBottom: 14 }}>Sites consultados</h3>
              {report.sites.length ? report.sites.map((site) => (
                <div key={site.name} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <strong style={{ fontSize: 13 }}>{site.name}</strong>
                  <span className="ds-badge">{site.status === "consulted" ? "Consultado" : site.status}</span>
                </div>
              )) : <p style={{ fontSize: 13, color: "hsl(var(--scheme-muted-foreground))" }}>Nenhum site confirmado como consultado.</p>}
              {report.execution && <small style={{ display: "block", marginTop: 14, color: "hsl(var(--scheme-muted-foreground))" }}>Duração: {(report.execution.durationMs / 1000).toFixed(2)}s · código: {report.execution.exitCode ?? "sem saída"}</small>}
            </section>

            <section className="ds-card ds-card-pad-lg">
              <h3 style={{ fontSize: 15, marginBottom: 14 }}>Resultados encontrados ({report.results.length})</h3>
              {report.results.length ? report.results.map((result) => (
                <a key={`${result.site}-${result.url}`} href={result.url} target="_blank" rel="noreferrer" style={{ display: "flex", alignItems: "center", gap: 7, overflowWrap: "anywhere", fontSize: 13 }}>
                  {result.site}: {result.url} <ExternalLink size={12} style={{ flexShrink: 0 }} />
                </a>
              )) : <p style={{ fontSize: 13, color: "hsl(var(--scheme-muted-foreground))" }}>Nenhum resultado encontrado.</p>}
            </section>
          </div>

          <section className="ds-card ds-card-pad-lg">
            <h3 style={{ fontSize: 15, marginBottom: 12 }}>Erros ({report.errors.length})</h3>
            {report.errors.length ? <ul style={{ margin: 0, paddingLeft: 20, color: "hsl(var(--scheme-destructive))", fontSize: 13 }}>{report.errors.map((error, index) => <li key={`${index}-${error}`} style={{ marginBottom: 6 }}>{error}</li>)}</ul> : <StatusBadge ok>Nenhum erro</StatusBadge>}
          </section>

          <section className="ds-card ds-card-pad-lg">
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}><FileTerminal size={17} /><h3 style={{ fontSize: 15, margin: 0 }}>Logs sanitizados</h3></div>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 440, overflow: "auto", margin: 0, padding: 14, borderRadius: 8, background: "hsl(var(--scheme-muted) / 0.35)", fontSize: 12, lineHeight: 1.6 }}>{report.logs || "Nenhum log produzido."}</pre>
          </section>
        </>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "hsl(var(--scheme-muted-foreground))", fontSize: 11 }}>
        <LockKeyhole size={13} /> Acesso validado no servidor pela função administrativa; credenciais nunca aparecem nos logs.
      </div>
    </div>
  );
}
