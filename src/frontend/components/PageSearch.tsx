import { useT } from "@/frontend/lib/hooks/useT";
import { Icon, IconButton } from "@/frontend/components/ui";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { useModalMotion } from "@/frontend/lib/animate";
import { useSearchData } from "@/frontend/lib/search/useSearchData";
import type { SearchHistory, SearchLedger } from "@/frontend/lib/search/documents";
import type { SearchTarget } from "@/frontend/lib/search/model";
import { useNetworkStatus } from "@/frontend/lib/hooks/useNetworkStatus";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";

type SearchProps = {
  address: string;
  ledger: SearchLedger;
  open: boolean;
  setOpen: (open: boolean) => void;
  onSelect: (target: SearchTarget, history: SearchHistory) => void;
};

/** Keep the shortcut available while unmounting private search state when closed. */
export function PageSearch(props: SearchProps) {
  const { open, setOpen } = props;
  useEffect(() => {
    /** Leave other editors' keyboard shortcuts and unsaved changes alone. */
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('dialog[open], [aria-modal="true"]') && !open) return;
      event.preventDefault();
      setOpen(!open);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [open, setOpen]);
  return open ? <SearchDialog key={props.address} {...props} /> : null;
}

/** Search account content locally, keeping download coverage distinct from match count. */
function SearchDialog({ address, ledger, setOpen, onSelect }: SearchProps) {
  const t = useT();
  const { data, documents, loading, unavailable, retry } = useSearchData(address, ledger);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [keys, setKeys] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const [limit, setLimit] = useState(40);
  const [searching, setSearching] = useState(true);
  const [workerError, setWorkerError] = useState(false);
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const indexed = useRef<typeof documents | null>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { isOffline } = useNetworkStatus();
  const { dismiss } = useModalMotion(scrim, panel, {
    variant: "sheet",
    onDismiss: () => setOpen(false),
  });
  useEffect(() => {
    let instance: Worker;
    try {
      instance = new Worker("/search-worker.js", { type: "module" });
    } catch {
      setWorkerError(true);
      setSearching(false);
      return;
    }
    worker.current = instance;
    instance.onmessage = (event: MessageEvent<{ sequence: number; keys: string[] }>) => {
      if (event.data.sequence !== sequence.current) return;
      setKeys(event.data.keys);
      setSearching(false);
    };
    instance.onerror = () => {
      setWorkerError(true);
      setSearching(false);
    };
    return () => {
      instance.terminate();
      worker.current = null;
      indexed.current = null;
    };
  }, []);
  useEffect(() => {
    if (!worker.current) return;
    const next = ++sequence.current;
    setSearching(true);
    worker.current.postMessage({
      documents: indexed.current === documents ? undefined : documents,
      query,
      group,
      sequence: next,
    });
    indexed.current = documents;
  }, [documents, query, group]);
  const byKey = useMemo(
    () => new Map(documents.map((document) => [document.key, document])),
    [documents],
  );
  const groupOptions = useMemo(() => {
    const labels = [...new Set(documents.map((row) => row.group))];

    return [
      { id: "", label: t("search.everything") },
      ...labels.map((label) => ({ id: label, label })),
    ];
  }, [documents, t]);
  const ranked = keys.map((key) => byKey.get(key)).filter((row) => row !== undefined);
  const resultGroups = new Map<string, typeof ranked>();
  for (const row of ranked) {
    const rows = resultGroups.get(row.group) ?? [];
    rows.push(row);
    resultGroups.set(row.group, rows);
  }
  const matches = [...resultGroups.values()].flat();
  const visible = matches.slice(0, limit);
  const selected = Math.min(active, Math.max(0, visible.length - 1));
  useEffect(() => {
    panel.current
      ?.querySelector(`[data-result-index="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  /** Release this dialog's focus and scroll ownership before opening the selected editor. */
  const go = (index: number) => {
    const document = visible[index];
    if (!document || searching || workerError) return;
    flushSync(() => setOpen(false));
    onSelect(document.target, data);
  };
  return createPortal(
    <div
      ref={scrim}
      className="modal-scrim journal-command-scrim global-search-scrim"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div
        ref={panel}
        className="modal journal-command global-search"
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-search-title"
      >
        <div className="modal-head">
          <h2 id="global-search-title">{t("search.title")}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("search.close")}
            onClick={dismiss}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="global-search-controls">
          <div className="journal-search">
            <Icon name="search" />
            <input
              role="combobox"
              aria-label={t("search.title")}
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls="global-search-results"
              aria-activedescendant={visible[selected] ? `search-result-${selected}` : undefined}
              placeholder={t("search.placeholder")}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
                setLimit(40);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive(
                    Math.max(
                      0,
                      Math.min(visible.length - 1, selected + (event.key === "ArrowDown" ? 1 : -1)),
                    ),
                  );
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  go(selected);
                }
              }}
            />
          </div>
          <OptionPicker
            options={groupOptions}
            label={t("search.type")}
            className="search-group-picker"
            triggerLabel={t("search.type")}
            value={group}
            onChange={(next) => {
              setGroup(next);
              setActive(0);
              setLimit(40);
            }}
          />
        </div>
        <p className="global-search-status" role="status" aria-live="polite">
          {workerError
            ? t("search.failed")
            : searching
              ? t("search.searching")
              : t("search.count", { count: matches.length })}
          {loading
            ? t("search.loadingHistory")
            : isOffline
              ? t("search.downloadedOnly")
              : unavailable.length
                ? t("search.someMissing")
                : t("search.allScopes")}
        </p>
        {!loading && unavailable.length > 0 && (
          <div className="global-search-status">
            {t("search.unavailable", { value: unavailable.join(t("common.listSeparator")) })}
            <IconButton
              icon="recurring"
              label={t("action.retry")}
              className="link-btn"
              onClick={retry}
            />
          </div>
        )}
        <div
          className="modal-body global-search-results"
          id="global-search-results"
          role="listbox"
          aria-label={t("search.results")}
          aria-busy={searching}
        >
          {visible.map((row, index) => (
            <div key={row.key} role="presentation">
              {(index === 0 || visible[index - 1]?.group !== row.group) && (
                <p className="global-search-group" aria-hidden="true">
                  {row.group}
                </p>
              )}
              <button
                type="button"
                role="option"
                id={`search-result-${index}`}
                data-result-index={index}
                aria-selected={index === selected}
                className="global-search-result"
                onClick={() => go(index)}
              >
                <span>
                  <strong>{row.title}</strong>
                  <small>{row.context}</small>
                </span>
                <Icon name="chevR" size={16} />
              </button>
            </div>
          ))}
          {!visible.length && !searching && !workerError && (
            <p className="global-search-empty">
              {loading || unavailable.length || isOffline
                ? t("search.noneAvailable")
                : t("search.none")}
            </p>
          )}
        </div>
        {matches.length > limit && (
          <div className="modal-foot">
            <button className="ghost-btn" onClick={() => setLimit((value) => value + 40)}>
              {t("search.showMore")}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
