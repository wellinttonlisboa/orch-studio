import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "../../shared/lib/cn.ts";
import { t } from "../i18n/index.ts";

export function PairingQrImage({ url, className }: { url: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(url, { margin: 1, width: 168, color: { dark: "#070a16", light: "#f7f8fc" } }).then((data) => {
      if (!cancelled) setSrc(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <div
      className={cn("flex size-[168px] shrink-0 items-center justify-center rounded-[14px] bg-text p-3", className)}
      role="img"
      aria-label={url ? t("ui.pairing.mac.qr_alt") : undefined}
    >
      {src ? (
        <img src={src} alt="" className="block size-full rounded-[10px]" width={168} height={168} />
      ) : (
        <span className="size-full animate-pulse rounded-[10px] bg-panel-2" />
      )}
    </div>
  );
}
