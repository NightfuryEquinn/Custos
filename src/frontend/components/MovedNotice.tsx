import { Icon } from "@/frontend/components/ui";
import { useT } from "@/frontend/lib/hooks/useT";
import { APP_URL, OLD_APP_HOST } from "@/frontend/lib/old-name";

/** On the old address only: say where the app went and what to do before leaving. */
export function MovedNotice() {
  const t = useT();
  if (location.hostname !== OLD_APP_HOST) return null;

  return (
    <aside className="moved-notice" aria-label={t("moved.title")}>
      <details open>
        <summary>
          {t("moved.title")}
          <Icon name="chevD" size={16} />
        </summary>
        <p>{t("moved.body")}</p>
      </details>
      <a className="ghost-btn" href={APP_URL}>
        {t("moved.open")}
      </a>
    </aside>
  );
}
