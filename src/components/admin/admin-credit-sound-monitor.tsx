import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Volume2, VolumeX } from "lucide-react";
import { getAdminTokenOverview } from "@/lib/admin/admin-dashboard.functions";
import {
  evaluateAdminReserveStatus,
  isAdminAlertSoundMuted,
  playAdminAlertChime,
  setAdminAlertSoundMuted,
  type AdminCreditAlertStatus,
} from "@/lib/alerts/credit-alerts";

/**
 * Monitors global API/token reserve in the Admin panel (initial load + every 90s).
 * Triggers a clean Web Audio chime + banner when credits drop below 20% or are depleted.
 */
export function AdminCreditSoundMonitor({ onOpenReserve }: { onOpenReserve?: () => void }) {
  const fetchOverview = useServerFn(getAdminTokenOverview);
  const [status, setStatus] = useState<AdminCreditAlertStatus | null>(null);
  const [muted, setMuted] = useState<boolean>(() => isAdminAlertSoundMuted());
  const lastAlertedLevelRef = useRef<"ok" | "warning" | "critical">("ok");

  const checkReserve = useCallback(async () => {
    try {
      const res = await fetchOverview();
      if (!res.ok) return;
      const evaluated = evaluateAdminReserveStatus({
        reserveTotal: res.data.reserve_total,
        consumedTotal: res.data.consumed_total,
        available: res.data.available,
      });
      setStatus(evaluated);

      if (
        (evaluated.level === "warning" || evaluated.level === "critical") &&
        lastAlertedLevelRef.current !== evaluated.level
      ) {
        lastAlertedLevelRef.current = evaluated.level;
        if (!isAdminAlertSoundMuted()) {
          playAdminAlertChime(evaluated.level);
        }
      } else if (evaluated.level === "ok") {
        lastAlertedLevelRef.current = "ok";
      }
    } catch {
      // silent background check
    }
  }, [fetchOverview]);

  useEffect(() => {
    void checkReserve();
    const id = window.setInterval(() => {
      void checkReserve();
    }, 90_000);
    return () => window.clearInterval(id);
  }, [checkReserve]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAdminAlertSoundMuted(next);
  };

  if (!status || status.level === "ok") {
    return null;
  }

  return (
    <div className={`admin-credit-alert is-${status.level}`} role="alert" aria-live="assertive">
      <div className="admin-credit-alert-body">
        <AlertTriangle size={16} aria-hidden="true" />
        <div>
          <strong>{status.title}</strong>
          <span>{status.detail}</span>
        </div>
      </div>
      <div className="admin-credit-alert-actions">
        <button
          type="button"
          className="ds-btn ds-btn-ghost ds-btn-sm"
          onClick={() => playAdminAlertChime(status.level === "critical" ? "critical" : "warning")}
          title="Testar aviso sonoro"
        >
          <Volume2 size={13} /> Testar som
        </button>
        <button
          type="button"
          className="ds-btn ds-btn-ghost ds-btn-sm"
          onClick={toggleMute}
          title={muted ? "Ativar aviso sonoro" : "Silenciar aviso sonoro"}
        >
          {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          {muted ? "Som silenciado" : "Som ativo"}
        </button>
        {onOpenReserve && (
          <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={onOpenReserve}>
            Ver reserva
          </button>
        )}
      </div>
    </div>
  );
}
