import { Icon } from "@/frontend/components/ui";
import { dayLabel } from "@/frontend/lib/data";
import { errorText } from "@/frontend/lib/error-text";
import { toast } from "@/frontend/lib/feedback";
import { useT } from "@/frontend/lib/hooks/useT";
import type { WaterState } from "@/frontend/lib/hooks/useWaterLink";
import { formatLocale } from "@/lib/i18n";
import { useRef, useState } from "react";
import { HealthDialog, needNumber, NumberField } from "./HealthDialog";

/** The most one day can hold, far above what is safe to drink. */
const MAX_ML = 20000;

/** Millilitres are whole numbers, unlike the other health figures. */
const whole = (n: number) => n.toLocaleString(formatLocale());

/** Type a day's exact total. */
function WaterDialog({
  water,
  day,
  onClose,
}: {
  water: WaterState;
  day: string;
  onClose: () => void;
}) {
  const t = useT();
  const [ml, setMl] = useState(String(water.on(day)));

  return (
    <HealthDialog
      title={t("water.edit")}
      value={ml}
      onClose={onClose}
      onSubmit={async () => {
        const total = Math.round(needNumber(t("water.title"), ml, 0, MAX_ML));
        const change = total - water.on(day);
        if (change) await water.add(day, change);
        toast(t("health.saved"));
      }}
    >
      <p className="fld-hint">{dayLabel(day, true)}</p>
      <NumberField label={t("water.total")} value={ml} onChange={setMl} />
    </HealthDialog>
  );
}

/** Water for the day shown: the amount against its goal, quick buttons and the link to Nudge. */
export function WaterPanel({
  water,
  day,
  onLink,
  onProfile,
}: {
  water: WaterState;
  day: string;
  onLink: () => void;
  onProfile: () => void;
}) {
  const t = useT();
  const { goal, step, nudge } = water;
  const amount = water.on(day);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  /** One change at a time, so a fast double tap never counts from a stale number. */
  const add = async (ml: number) => {
    if (busy.current) return;
    busy.current = true;
    setError("");
    try {
      await water.add(day, ml);
    } catch (err) {
      setError(errorText(err, t("health.saveFailed")));
    } finally {
      busy.current = false;
    }
  };

  return (
    <section className="panel" data-tour="tour-meals-water">
      <div className="panel-head">
        <h2>{t("water.title")}</h2>
        {goal ? (
          <button type="button" className="link-btn" disabled={!water.ready} onClick={onLink}>
            <Icon name="bell" size={15} /> {t(nudge ? "water.settings" : "water.link")}
          </button>
        ) : (
          <button type="button" className="link-btn" onClick={onProfile}>
            {t("water.setGoal")}
          </button>
        )}
      </div>
      <div className="water-row">
        <p className="nudge-count" role="status" aria-atomic="true">
          <strong>{whole(amount)}</strong>
          <span>{goal ? t("water.ofGoal", { goal: whole(goal) }) : t("water.ml")}</span>
        </p>
        <div className="nudge-actions">
          <button
            type="button"
            className="ghost-btn"
            disabled={!water.ready || amount === 0}
            aria-label={t("water.remove", { n: step })}
            onClick={() => void add(-step)}
          >
            <span aria-hidden="true">−</span> {step}
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={!water.ready}
            aria-label={t("water.add", { n: step })}
            onClick={() => void add(step)}
          >
            <span aria-hidden="true">+</span> {step}
          </button>
        </div>
      </div>
      {goal ? (
        <div className="nutrient-line" aria-hidden="true">
          <i style={{ width: `${Math.min(100, (amount / goal) * 100)}%` }} />
        </div>
      ) : null}
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        className="link-btn"
        disabled={!water.ready}
        onClick={() => setEditing(true)}
      >
        <Icon name="edit" size={15} /> {t("water.edit")}
      </button>
      <p className="fld-hint">{t("water.note")}</p>
      {editing ? <WaterDialog water={water} day={day} onClose={() => setEditing(false)} /> : null}
    </section>
  );
}
