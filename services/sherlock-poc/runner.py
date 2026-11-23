"""Isolated, single-username Sherlock proof-of-concept HTTP runner.

Only the official Sherlock package is executed. The wrapper uses Python's
standard library and never passes its own environment or secrets to Sherlock.
"""

from __future__ import annotations

import hmac
import importlib.metadata
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import traceback
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

EXPECTED_VERSION = "0.16.2"
SOURCE_REPOSITORY = "https://github.com/sherlock-project/sherlock"
SOURCE_COMMIT = "a38ba54fda799cd786a2ab67a50143e1a63169e6"
SITE_NAME = "GitHub"
USERNAME_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$")
FOUND_RE = re.compile(r"^\[\+\]\s+([^:]+):\s+(https?://\S+)\s*$", re.MULTILINE)
ANSI_RE = re.compile(r"\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))")
SECRET_RE = re.compile(
    r"(?i)\b(authorization|api[_-]?key|apikey|token|secret|password)"
    r"(\s*[:=]\s*)(?:bearer\s+)?([^\s,;]+)"
)
URL_CREDENTIALS_RE = re.compile(r"(https?://)[^/@\s]+:[^/@\s]+@")
RUN_LOCK = threading.Lock()
MAX_LOG_CHARS = 60_000


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_log(value: str) -> str:
    """Remove terminal controls and common credential shapes, not failures."""
    clean = ANSI_RE.sub("", value.replace("\x00", "�"))
    clean = URL_CREDENTIALS_RE.sub(r"\1[REDACTED]@", clean)
    clean = SECRET_RE.sub(lambda match: f"{match.group(1)}{match.group(2)}[REDACTED]", clean)
    if len(clean) > MAX_LOG_CHARS:
        return clean[:MAX_LOG_CHARS] + "\n[log truncado pelo limite de segurança]"
    return clean


def installed_version() -> str | None:
    try:
        return importlib.metadata.version("sherlock-project")
    except importlib.metadata.PackageNotFoundError:
        return None


def base_report() -> dict[str, Any]:
    version = installed_version()
    return {
        "installed": version == EXPECTED_VERSION,
        "version": version,
        "expectedVersion": EXPECTED_VERSION,
        "source": {"repository": SOURCE_REPOSITORY, "commit": SOURCE_COMMIT},
        "scope": {"sites": [SITE_NAME], "singleUsername": True, "proxies": False},
        "execution": None,
        "username": None,
        "sites": [],
        "results": [],
        "errors": [],
        "logs": "",
        "technicalError": None,
    }


def run_sherlock(username: str) -> tuple[int, dict[str, Any]]:
    report = base_report()
    report["username"] = username
    if not USERNAME_RE.fullmatch(username):
        report["errors"] = ["Informe um único nome de usuário válido do GitHub (1–39 caracteres)."]
        return 400, report
    if not report["installed"]:
        report["technicalError"] = (
            f"Sherlock instalado: {report['version'] or 'não encontrado'}; "
            f"versão obrigatória: {EXPECTED_VERSION}."
        )
        return 500, report
    if not RUN_LOCK.acquire(blocking=False):
        report["errors"] = ["Já existe uma consulta em andamento. Aguarde ela terminar."]
        return 409, report

    started_at = datetime.now(timezone.utc)
    command = [
        sys.executable,
        "-m",
        "sherlock_project.sherlock",
        username,
        "--site",
        SITE_NAME,
        "--local",
        "--print-found",
        "--no-color",
        "--timeout",
        "15",
    ]
    try:
        with tempfile.TemporaryDirectory(prefix="sherlock-poc-") as workdir:
            # Deliberately omit runner credentials and unrelated environment values.
            child_env = {
                "PATH": os.environ.get("PATH", ""),
                "HOME": workdir,
                "LANG": "C.UTF-8",
                "PYTHONNOUSERSITE": "1",
                "NO_COLOR": "1",
            }
            # Native wheels may need the host's runtime library path (not a secret).
            for runtime_key in ("LD_LIBRARY_PATH", "SSL_CERT_FILE"):
                if os.environ.get(runtime_key):
                    child_env[runtime_key] = os.environ[runtime_key]
            try:
                process = subprocess.run(
                    command,
                    cwd=workdir,
                    env=child_env,
                    stdin=subprocess.DEVNULL,
                    capture_output=True,
                    text=True,
                    timeout=45,
                    check=False,
                )
                stdout = sanitize_log(process.stdout)
                stderr = sanitize_log(process.stderr)
                exit_code = process.returncode
                errors = [line for line in stderr.splitlines() if line.strip()]
                if exit_code != 0:
                    errors.append(f"Sherlock terminou com código de saída {exit_code}.")
                report["execution"] = {
                    "completed": exit_code == 0,
                    "exitCode": exit_code,
                    "startedAt": started_at.isoformat(),
                    "finishedAt": utc_now(),
                    "durationMs": round((datetime.now(timezone.utc) - started_at).total_seconds() * 1000),
                }
                report["sites"] = [{"name": SITE_NAME, "status": "consulted" if exit_code == 0 else "unknown"}]
                report["results"] = [
                    {"site": match.group(1).strip(), "url": match.group(2).strip()}
                    for match in FOUND_RE.finditer(stdout)
                ]
                report["errors"] = errors
                if exit_code != 0:
                    report["technicalError"] = stderr or f"Sherlock terminou com código de saída {exit_code}, sem stderr."
                report["logs"] = (
                    "$ sherlock <username> --site GitHub --local --print-found --no-color --timeout 15\n"
                    f"--- stdout ---\n{stdout}\n--- stderr ---\n{stderr or '(vazio)'}"
                )
                return (200 if exit_code == 0 else 500), report
            except subprocess.TimeoutExpired as error:
                stdout = sanitize_log(error.stdout.decode() if isinstance(error.stdout, bytes) else error.stdout or "")
                stderr = sanitize_log(error.stderr.decode() if isinstance(error.stderr, bytes) else error.stderr or "")
                report["execution"] = {
                    "completed": False,
                    "exitCode": None,
                    "startedAt": started_at.isoformat(),
                    "finishedAt": utc_now(),
                    "durationMs": round((datetime.now(timezone.utc) - started_at).total_seconds() * 1000),
                }
                report["sites"] = [{"name": SITE_NAME, "status": "timeout"}]
                report["errors"] = ["Tempo limite de 45 segundos excedido; o processo foi encerrado."]
                report["technicalError"] = "subprocess.TimeoutExpired: Sherlock excedeu 45 segundos."
                report["logs"] = f"--- stdout ---\n{stdout}\n--- stderr ---\n{stderr or '(vazio)'}"
                return 504, report
    except Exception:
        report["execution"] = {
            "completed": False,
            "exitCode": None,
            "startedAt": started_at.isoformat(),
            "finishedAt": utc_now(),
            "durationMs": round((datetime.now(timezone.utc) - started_at).total_seconds() * 1000),
        }
        report["technicalError"] = sanitize_log(traceback.format_exc())
        report["errors"] = ["Falha inesperada ao iniciar ou controlar o Sherlock."]
        return 500, report
    finally:
        RUN_LOCK.release()


class Handler(BaseHTTPRequestHandler):
    server_version = "ClAuthorSherlockPoC/1.0"

    def log_message(self, format_string: str, *args: Any) -> None:
        # BaseHTTPRequestHandler's default log can include untrusted control characters.
        sys.stderr.write(f"[runner] {self.command} {self.path.split('?')[0]}\n")

    def send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def authorized(self) -> bool:
        secret = os.environ.get("SHERLOCK_POC_SHARED_SECRET", "")
        if secret:
            provided = self.headers.get("Authorization", "")
            return hmac.compare_digest(provided, f"Bearer {secret}")
        local_exception = os.environ.get("SHERLOCK_POC_ALLOW_LOOPBACK_WITHOUT_AUTH") == "1"
        return local_exception and self.client_address[0] in {"127.0.0.1", "::1"}

    def do_GET(self) -> None:  # noqa: N802 - stdlib HTTP handler API
        if self.path != "/health":
            self.send_json(404, {"error": "Rota não encontrada."})
            return
        if not self.authorized():
            self.send_json(401, {"error": "Autenticação do runner ausente ou inválida."})
            return
        self.send_json(200, base_report())

    def do_POST(self) -> None:  # noqa: N802 - stdlib HTTP handler API
        if self.path != "/run":
            self.send_json(404, {"error": "Rota não encontrada."})
            return
        if not self.authorized():
            self.send_json(401, {"error": "Autenticação do runner ausente ou inválida."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 4096:
                self.send_json(400, {"error": "Corpo JSON obrigatório, com no máximo 4096 bytes."})
                return
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict) or set(payload) != {"username"}:
                self.send_json(400, {"error": "Envie somente o campo username."})
                return
            username = payload.get("username")
            if not isinstance(username, str):
                self.send_json(400, {"error": "username deve ser um único texto."})
                return
            status, report = run_sherlock(username.strip())
            self.send_json(status, report)
        except Exception:
            report = base_report()
            report["technicalError"] = sanitize_log(traceback.format_exc())
            report["errors"] = ["Não foi possível interpretar a solicitação."]
            self.send_json(400, report)


def main() -> None:
    host = os.environ.get("SHERLOCK_POC_HOST", "127.0.0.1")
    port = int(os.environ.get("SHERLOCK_POC_PORT", "8765"))
    if host not in {"127.0.0.1", "::1"} and not os.environ.get("SHERLOCK_POC_SHARED_SECRET"):
        raise RuntimeError("SHERLOCK_POC_SHARED_SECRET é obrigatório fora de loopback.")
    server = ThreadingHTTPServer((host, port), Handler)
    print(f"Sherlock PoC {installed_version()} ouvindo em {host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
