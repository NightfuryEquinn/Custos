import { useLocale, useT } from "@/frontend/lib/hooks/useT";
import { Icon } from "@/frontend/components/ui";
import { Seal } from "@/frontend/components/Seal";
import { navLabel, type resolveNav, type NavItem } from "@/frontend/lib/nav";
import { getStoredSidebarCollapsed, setStoredSidebarCollapsed } from "@/frontend/lib/theme";
import { dismissActiveTour } from "@/frontend/lib/tour";
import { bindMegaMenu } from "@/lib/mega-menu";
import type { ViewId } from "@/lib/views";
import { List, SidebarSimple } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

type Group = ReturnType<typeof resolveNav>["groups"][number];
type NavProps = { view: ViewId; favorites: readonly NavItem[]; setView: (view: ViewId) => void };

const WEBSITE = "https://intro-custos.nightfuryequinn.app/";

/** Follow a view link in place, leaving modified clicks to the browser. */
function followLink(event: MouseEvent, id: ViewId, setView: NavProps["setView"]) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  setView(id);
}

function MenuGroup({
  label,
  items,
  view,
}: {
  label: string;
  items: readonly NavItem[];
  view: ViewId;
}) {
  return (
    <section className="mega-menu-group">
      <h3>{label}</h3>
      <ul>
        {items.map(([id, icon]) => (
          <li key={id}>
            <a
              className="mega-menu-link"
              href={`#${id}`}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon name={icon} size={20} />
              <span>{navLabel(id)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The logo, linking to the public website. A new tab, because leaving the app would lock the ledger. */
export function BrandLink({ size }: { size: number }) {
  const t = useT();
  const locale = useLocale();
  return (
    <a
      className="journal-brand"
      href={locale === "zh-Hans" ? `${WEBSITE}zh-hans/` : WEBSITE}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={t("shell.website")}
      data-hint={t("shell.website")}
    >
      <Seal size={size} />
      <span>Hushkeibo</span>
    </a>
  );
}

/** Desktop navigation: favorites first, then every other view by group. */
export function Sidebar({
  view,
  favorites,
  groups,
  setView,
}: NavProps & { groups: readonly Group[] }) {
  const t = useT();
  const [collapsed, setCollapsed] = useState(getStoredSidebarCollapsed);
  const sections = [
    { id: "favorites", label: t("nav.favorites"), items: favorites },
    ...groups.map(({ id, items }) => ({ id, label: t(`nav.group.${id}`), items })),
  ];

  /** Collapse or expand, and remember it for the next visit. */
  const toggle = () => {
    setCollapsed(!collapsed);
    setStoredSidebarCollapsed(!collapsed);
  };

  return (
    <aside className="sidebar" data-collapsed={collapsed || undefined}>
      <BrandLink size={30} />
      <button
        type="button"
        className="sidebar-link"
        aria-expanded={!collapsed}
        aria-label={t(collapsed ? "shell.sidebarExpand" : "shell.sidebarCollapse")}
        data-hint={collapsed ? t("shell.sidebarExpand") : undefined}
        onClick={toggle}
      >
        <SidebarSimple size={18} aria-hidden="true" />
        <span>{t("shell.sidebarCollapse")}</span>
      </button>
      <nav aria-label={t("nav.pages")} data-tour="tour-nav">
        {sections.map(({ id: section, label, items }) => (
          <section key={section}>
            <h2>{label}</h2>
            <ul>
              {items.map(([id, icon]) => (
                <li key={id}>
                  <a
                    className="sidebar-link"
                    href={`#${id}`}
                    aria-current={view === id ? "page" : undefined}
                    data-hint={collapsed ? navLabel(id) : undefined}
                    onClick={(event) => followLink(event, id, setView)}
                  >
                    <Icon name={icon} size={18} />
                    <span>{navLabel(id)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </aside>
  );
}

/** Phone and tablet navigation: the favorite views, with everything else behind Menu. */
export function TabBar({ children, ...props }: NavProps & { children: ReactNode }) {
  const t = useT();
  const { view, favorites, setView } = props;

  return (
    <nav className="tabbar" aria-label={t("nav.favorites")}>
      {favorites.map(([id, icon]) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={view === id ? "page" : undefined}
          onClick={(event) => followLink(event, id, setView)}
        >
          <Icon name={icon} size={21} />
          <span>{navLabel(id)}</span>
        </a>
      ))}
      {children}
    </nav>
  );
}

/** Every view in one full-screen menu, opened from the tab bar. */
export function MegaMenu({
  view,
  favorites,
  groups,
  setView,
}: NavProps & { groups: readonly Group[] }) {
  const t = useT();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const trigger = triggerRef.current;
    const dialog = dialogRef.current;
    if (!trigger || !dialog) return;

    return bindMegaMenu(trigger, dialog, (link) => setView(link.hash.slice(1) as ViewId), {
      onOpen: dismissActiveTour,
    });
  }, [setView]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="mega-menu-control mega-menu-trigger"
        aria-haspopup="dialog"
        aria-expanded="false"
        aria-controls="journal-menu"
        data-tour="tour-nav"
      >
        <List size={21} aria-hidden="true" />
        <span>{t("nav.menu")}</span>
      </button>
      <dialog
        ref={dialogRef}
        className="mega-menu mega-menu--app"
        id="journal-menu"
        aria-labelledby="journal-menu-title"
      >
        <div className="mega-menu-panel">
          <header className="mega-menu-head">
            <h2 id="journal-menu-title">{t("nav.pages")}</h2>
            <button type="button" className="mega-menu-control" data-mega-close>
              <Icon name="close" size={18} />
              {t("action.close")}
            </button>
          </header>
          <nav className="mega-menu-body" aria-label={t("nav.pages")}>
            <div className="mega-menu-favorites">
              <MenuGroup label={t("nav.favorites")} items={favorites} view={view} />
            </div>
            <div className="mega-menu-groups">
              {groups.map((group) => (
                <MenuGroup
                  key={group.id}
                  label={t(`nav.group.${group.id}`)}
                  items={group.items}
                  view={view}
                />
              ))}
            </div>
          </nav>
        </div>
      </dialog>
    </>
  );
}
