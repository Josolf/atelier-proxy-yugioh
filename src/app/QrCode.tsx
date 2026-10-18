import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

// QR code drawn locally as SVG (dark modules on white, readable in both themes).
export function QrCode({ value, label, size = 220 }: { value: string; label: string; size?: number }) {
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    QRCode.toString(value, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: { dark: "#0f1f33", light: "#ffffff" } })
      .then((text) => active && setSvg(text))
      .catch(() => active && setError("Lien trop long pour un QR code."));
    return () => {
      active = false;
    };
  }, [value]);
  if (error) return <p className="fine">{error}</p>;
  return <div className="qr-code" role="img" aria-label={label} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
