import { rich, useT } from "@/frontend/lib/hooks/useT";
import { Icon, IconButton } from "@/frontend/components/ui";
import type { ImportRowError, ImportRowNotice } from "@/frontend/auth/lib/csv";
import { useEffect, useRef, useState } from "react";

export type CsvImportPreview = {
  countLabel: string;
  extraStats?: string;
  errors: ImportRowError[];
  notices: ImportRowNotice[];
  canImport: boolean;
  importButtonLabel: string;
};

type CsvImportPanelProps = {
  importLead: string;
  /** Blocks export and file reading while the records they need are loading. */
  disabled?: boolean;
  exported: boolean;
  exportLabel: string;
  onExport: () => void;
  countNote: string;
  onReadFile: (file: File) => void | Promise<void>;
  preview: CsvImportPreview | null;
  importBusy: boolean;
  onImport: () => void;
  onClear: () => void;
  resultSummary?: string | null;
  resultPartial?: boolean;
  /** Read/import failure, shown inline under the panel. */
  error?: string;
  footnote?: string;
};

export function CsvImportPanel({
  importLead,
  disabled = false,
  exported,
  exportLabel,
  onExport,
  countNote,
  onReadFile,
  preview,
  importBusy,
  onImport,
  onClear,
  resultSummary,
  resultPartial,
  error,
  footnote,
}: CsvImportPanelProps) {
  const t = useT();
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!preview) {
      setFileName(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [preview]);

  const handleFiles = (files: FileList | null) => {
    if (disabled || !files?.length) return;
    const file = files[0];
    if (!file) return;
    setFileName(file.name);
    void onReadFile(file);
  };

  const clear = () => {
    setFileName(null);
    if (fileRef.current) fileRef.current.value = "";
    onClear();
  };

  return (
    <div className="csv-data-panel">
      <button className="primary-btn full" type="button" disabled={disabled} onClick={onExport}>
        <Icon name={exported ? "check" : "download"} size={17} />
        {exported ? t("state.downloaded") : exportLabel}
      </button>
      <p className="dm-note">{countNote}</p>

      <p className="dm-lead dm-lead--gap">{importLead}</p>
      <div
        className={`csv-dropzone${dragging ? " csv-dropzone--drag" : ""}`}
        role="button"
        tabIndex={0}
        aria-disabled={disabled}
        aria-label={t("csv.choose")}
        onClick={() => fileRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <Icon name="file" size={22} />
        <p className="csv-dropzone-text">
          {fileName ? (
            <>
              {rich(t("csv.selected", { fileName }), { strong: (text) => <strong>{text}</strong> })}
            </>
          ) : (
            <>
              {rich(t("csv.drop"), {
                span: (text) => <span className="csv-dropzone-link">{text}</span>,
              })}
            </>
          )}
        </p>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        disabled={disabled}
        onChange={(e) => handleFiles(e.target.files)}
      />

      {preview ? (
        <div className="csv-import-preview">
          <p className="csv-import-count">
            {preview.countLabel}
            {preview.extraStats ? ` · ${preview.extraStats}` : ""}
            {preview.errors.length ? t("csv.skipped", { count: preview.errors.length }) : ""}
          </p>
          {preview.notices.length ? (
            <ul className="csv-import-notices">
              {preview.notices.slice(0, 5).map((notice) => (
                <li key={`${notice.row}-${notice.message}`}>
                  {notice.row > 0 ? t("csv.row", { row: notice.row }) : ""}
                  {notice.message}
                </li>
              ))}
              {preview.notices.length > 5 ? (
                <li>{t("csv.more", { count: preview.notices.length - 5 })}</li>
              ) : null}
            </ul>
          ) : null}
          {preview.errors.length ? (
            <ul className="csv-import-errors">
              {preview.errors.slice(0, 5).map((err) => (
                <li key={`${err.row}-${err.message}`}>
                  {err.row > 0 ? t("csv.row", { row: err.row }) : ""}
                  {err.message}
                </li>
              ))}
              {preview.errors.length > 5 ? (
                <li>{t("csv.more", { count: preview.errors.length - 5 })}</li>
              ) : null}
            </ul>
          ) : null}
          <div className="csv-import-actions">
            <button
              className="primary-btn"
              type="button"
              disabled={!preview.canImport || importBusy}
              onClick={onImport}
            >
              {importBusy ? t("state.importing") : preview.importButtonLabel}
            </button>
            <IconButton
              icon="close"
              label={t("action.clear")}
              disabled={importBusy}
              onClick={clear}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="auth-error auth-error--gap" role="alert">
          {error}
        </p>
      ) : null}

      {resultSummary ? (
        <p className={`csv-import-summary${resultPartial ? " csv-import-summary--partial" : ""}`}>
          {resultSummary}
        </p>
      ) : null}

      {footnote ? <p className="dm-note">{footnote}</p> : null}
    </div>
  );
}
