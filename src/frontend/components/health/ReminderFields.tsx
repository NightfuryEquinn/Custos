import { TimePicker } from "@/frontend/components/DateTimePicker";
import { Icon, Segmented } from "@/frontend/components/ui";
import { weekdayLabels } from "@/frontend/lib/data";
import { useT } from "@/frontend/lib/hooks/useT";
import { pushStatus } from "@/frontend/lib/push/subscribe";
import type { ReminderRule } from "@/lib/health";
import { t } from "@/lib/i18n";
import { timesSpaced } from "@/lib/nudge";
import { useEffect, useId, useState } from "react";

export type ReminderDraft = {
  enabled: boolean;
  kind: "daily" | "weekdays";
  weekdays: number[];
};

/** Start a reminder form from a saved rule, or off with every day chosen. */
export const reminderDraft = (rule?: ReminderRule): ReminderDraft => ({
  enabled: rule?.enabled ?? false,
  kind: rule?.kind ?? "daily",
  weekdays: rule?.weekdays ?? [],
});

/** Check a reminder form and turn it into the saved rule. `times` may arrive in any order. */
export function reminderRule(
  draft: ReminderDraft,
  times: string[],
  today: string,
): ReminderRule | undefined {
  if (!draft.enabled) return undefined;
  if (!times.length) throw new Error(t("hr.needTime"));
  if (times.length > 1 && !timesSpaced([...times].sort())) throw new Error(t("hr.close"));
  if (draft.kind === "weekdays" && !draft.weekdays.length) throw new Error(t("daily.pickWeekday"));

  return {
    enabled: true,
    kind: draft.kind,
    ...(draft.kind === "weekdays" ? { weekdays: [...draft.weekdays].sort() } : {}),
    from: today,
  };
}

type ReminderFieldsProps = {
  value: ReminderDraft;
  onChange: (value: ReminderDraft) => void;
  /** One time box per meal, or a single one for a workout. An empty time means no reminder. */
  times: { id: string; label: string; clearLabel?: string; time: string }[];
  onTime: (id: string, time: string) => void;
  note: string;
};

/** Reminder switch, days and times shared by meal and workout templates. */
export function ReminderFields({ value, onChange, times, onTime, note }: ReminderFieldsProps) {
  const t = useT();
  const uid = useId();
  const [subscribed, setSubscribed] = useState(true);

  useEffect(() => {
    let active = true;
    /** Read whether this device can show a push. */
    const refresh = () => {
      void pushStatus()
        .then((state) => active && setSubscribed(state.subscribed))
        .catch(() => active && setSubscribed(false));
    };
    refresh();
    window.addEventListener("hushkeibo:preferences-closed", refresh);

    return () => {
      active = false;
      window.removeEventListener("hushkeibo:preferences-closed", refresh);
    };
  }, []);

  return (
    <>
      <div className="nudge-on-row">
        <label htmlFor={`${uid}-on`}>{t("hr.toggle")}</label>
        <label className="switch">
          <input
            id={`${uid}-on`}
            type="checkbox"
            checked={value.enabled}
            onChange={(event) => onChange({ ...value, enabled: event.target.checked })}
          />
          <span className="toggle-ui" />
        </label>
      </div>
      {value.enabled ? (
        <>
          <div className="editor-field">
            <span className="fld-label">{t("hr.days")}</span>
            <Segmented<ReminderDraft["kind"]>
              label={t("hr.days")}
              value={value.kind}
              onChange={(kind) => onChange({ ...value, kind })}
              options={[
                { v: "daily", label: t("daily.everyDay") },
                { v: "weekdays", label: t("daily.selectedDays") },
              ]}
            />
            {value.kind === "weekdays" ? (
              <div className="sub-row" role="group" aria-label={t("daily.weekdays")}>
                {weekdayLabels().map((label, day) => {
                  const on = value.weekdays.includes(day);

                  return (
                    <button
                      key={day}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      className={"sub-chip" + (on ? " active" : "")}
                      onClick={() =>
                        onChange({
                          ...value,
                          weekdays: on
                            ? value.weekdays.filter((d) => d !== day)
                            : [...value.weekdays, day],
                        })
                      }
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
          {times.map(({ id, label, clearLabel, time }) => (
            <div className="editor-field" key={id}>
              <span className="fld-label" id={`${uid}-${id}`}>
                {label}
              </span>
              <div className="health-time" role="group" aria-labelledby={`${uid}-${id}`}>
                <TimePicker
                  value={time}
                  placeholder={t("hr.none")}
                  onChange={(next) => onTime(id, next)}
                />
                {clearLabel && time ? (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={clearLabel}
                    onClick={() => onTime(id, "")}
                  >
                    <Icon name="close" size={16} />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
          <p className="fld-hint">{note}</p>
          {!subscribed ? (
            <button
              type="button"
              className="link-btn"
              onClick={() => window.dispatchEvent(new Event("hushkeibo:open-push-preferences"))}
            >
              {t("daily.setUpPush")}
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
}
