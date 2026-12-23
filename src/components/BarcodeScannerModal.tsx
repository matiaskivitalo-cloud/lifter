"use client";

import { useEffect, useRef, useState } from "react";
import { X, Camera, Search } from "lucide-react";

interface BarcodeScannerModalProps {
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

export function BarcodeScannerModal({ onClose, onDetected }: BarcodeScannerModalProps) {
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);
  const readerId = "lifter-barcode-reader";

  useEffect(() => {
    let active = true;

    async function startCamera() {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (!active) return;
        const scanner = new Html5Qrcode(readerId);
        scannerRef.current = scanner;
        setScanning(true);
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 140 } },
          (decodedText: string) => {
            if (active && decodedText) {
              active = false;
              scanner.stop().catch(() => {});
              onDetected(decodedText.trim());
            }
          },
          () => {}
        );
      } catch (err) {
        setScanning(false);
        const msg = err instanceof Error ? err.message : "";
        setCameraError(
          msg.toLowerCase().includes("https") || msg.toLowerCase().includes("secure")
            ? "Live camera requires HTTPS on iPhone. Use Tailscale Serve or type the barcode below."
            : "Camera unavailable in this browser. Type the barcode number below."
        );
      }
    }

    startCamera();

    return () => {
      active = false;
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [onDetected]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3">
      <div className="w-full max-w-md bento-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Camera size={16} /> Scan Barcode
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full surface-pill flex items-center justify-center"
            aria-label="Close scanner"
          >
            <X size={16} />
          </button>
        </div>

        <div
          id={readerId}
          className="w-full overflow-hidden rounded-xl min-h-[180px] flex items-center justify-center"
          style={{ backgroundColor: "var(--surface)" }}
        >
          {!scanning && !cameraError && (
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              Starting camera...
            </span>
          )}
        </div>

        {cameraError && (
          <p className="text-xs leading-relaxed" style={{ color: "var(--status-low)" }}>
            {cameraError}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) onDetected(manualCode.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Enter EAN / UPC barcode..."
            className="flex-1 rounded-xl px-3 py-2.5 text-sm font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            <Search size={14} /> Lookup
          </button>
        </form>
      </div>
    </div>
  );
}
