import { useT } from "@/frontend/lib/hooks/useT";
import { barcodeOf } from "@/frontend/lib/open-food-facts";
import { BrowserMultiFormatOneDReader, type IScannerControls } from "@zxing/browser";
import { useEffect, useRef, useState } from "react";

/**
 * Reads one barcode with the camera. Loaded only when opened. The picture is read on this device
 * and never sent; the camera stops as soon as a code is found or this leaves the screen.
 */
export default function BarcodeScanner({ onFound }: { onFound: (code: string) => void }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<"blocked" | "none" | null>(null);
  const latest = useRef(onFound);
  useEffect(() => {
    latest.current = onFound;
  });

  useEffect(() => {
    let over = false;
    let controls: IScannerControls | undefined;

    new BrowserMultiFormatOneDReader()
      .decodeFromConstraints(
        { video: { facingMode: "environment" } },
        video.current!,
        (result, _error, running) => {
          const code = result && !over ? barcodeOf(result.getText()) : null;
          if (!code) return;
          over = true;
          running.stop();
          latest.current(code);
        },
      )
      .then(
        (running) => {
          controls = running;
          /* Closed while the browser was still asking for permission. */
          if (over) running.stop();
        },
        (err: unknown) => {
          if (over) return;
          const blocked = err instanceof DOMException && err.name === "NotAllowedError";
          setError(blocked ? "blocked" : "none");
        },
      );

    return () => {
      over = true;
      controls?.stop();
    };
  }, []);

  return error ? (
    <p className="auth-error" role="alert">
      {t(error === "blocked" ? "off.cameraBlocked" : "off.cameraNone")}
    </p>
  ) : (
    <>
      <video ref={video} className="health-camera" muted playsInline aria-label={t("off.scan")} />
      <p className="fld-hint">{t("off.scanHint")}</p>
    </>
  );
}
