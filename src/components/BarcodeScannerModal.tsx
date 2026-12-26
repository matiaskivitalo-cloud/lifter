"use client";

import { useEffect, useRef, useState } from "react";
import { X, Camera, Search, RefreshCw, ImagePlus } from "lucide-react";

interface BarcodeScannerModalProps {
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

interface CameraOption {
  id: string;
  label: string;
}

function formatCameraError(err: unknown): string {
  const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
  const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  const combined = `${name} ${msg}`.toLowerCase();

  if (combined.includes("notallowederror") || combined.includes("permission")) {
    return "Camera permission was denied. Allow camera access in your browser address bar, then click Retry Camera.";
  }
  if (combined.includes("notfounderror") || combined.includes("devicesnotfound")) {
    return "No camera was found on this device. Use Scan from Photo or enter the barcode below.";
  }
  if (combined.includes("notreadableerror") || combined.includes("trackstarterror") || combined.includes("in use")) {
    return "Camera is already in use by another app or tab. Close it and click Retry Camera.";
  }
  if (combined.includes("https") || combined.includes("secure")) {
    return "Live camera requires HTTPS (or http://localhost:3000 on your laptop). Use Scan from Photo or enter the barcode below.";
  }
  return msg
    ? `Could not start camera (${msg}). Try Retry Camera, Scan from Photo, or type the barcode below.`
    : "Camera unavailable in this browser. Try Retry Camera, Scan from Photo, or type the barcode below.";
}

export function BarcodeScannerModal({ onClose, onDetected }: BarcodeScannerModalProps) {
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(true);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const scannerRef = useRef<{
    isScanning: boolean;
    stop: () => Promise<void>;
    clear: () => void;
  } | null>(null);
  const readerId = "lifter-barcode-reader";
  const fileReaderId = "lifter-barcode-file-reader";

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      setCameraError("");
      setPhotoError("");
      setStarting(true);
      setScanning(false);

      if (typeof window === "undefined") return;

      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setStarting(false);
        setCameraError(
          "Live camera requires a secure context (use http://localhost:3000 on laptop or HTTPS via Tailscale on iPhone). You can still use Scan from Photo or type the barcode below."
        );
        return;
      }

      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (cancelled) return;

        const scanner = new Html5Qrcode(readerId, {
          verbose: false,
          useBarCodeDetectorIfSupported: true,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
        });
        scannerRef.current = scanner;

        const scanConfig = {
          fps: 10,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => ({
            width: Math.max(120, Math.min(260, Math.floor(viewfinderWidth * 0.8))),
            height: Math.max(80, Math.min(140, Math.floor(viewfinderHeight * 0.45))),
          }),
        };

        const handleSuccess = (decodedText: string) => {
          if (!cancelled && decodedText) {
            cancelled = true;
            if (scanner.isScanning) {
              scanner
                .stop()
                .then(() => {
                  try {
                    scanner.clear();
                  } catch {
                    // ignore clear errors
                  }
                })
                .catch(() => {});
            }
            onDetectedRef.current(decodedText.trim());
          }
        };

        // Enumerate cameras first so laptops/desktops with only a front webcam work seamlessly.
        let discovered: CameraOption[] = [];
        try {
          const list = await Html5Qrcode.getCameras();
          if (Array.isArray(list) && list.length > 0) {
            // Sort so rear/environment cameras appear first when present.
            const sorted = [...list].sort((a, b) => {
              const aBack = /back|rear|environment/i.test(a.label || "") ? 0 : 1;
              const bBack = /back|rear|environment/i.test(b.label || "") ? 0 : 1;
              return aBack - bBack;
            });
            discovered = sorted.map((c, idx) => ({
              id: c.id,
              label: c.label || `Camera ${idx + 1}`,
            }));
          }
        } catch {
          // Fall back to facingMode constraints below.
        }

        if (cancelled) return;

        if (discovered.length > 0) {
          setCameras(discovered);
          const safeIdx = cameraIndex % discovered.length;
          await scanner.start(discovered[safeIdx].id, scanConfig, handleSuccess, () => {});
        } else {
          // No enumerated device list — try environment first, then front ("user") camera.
          try {
            await scanner.start({ facingMode: "environment" }, scanConfig, handleSuccess, () => {});
          } catch {
            if (cancelled) return;
            await scanner.start({ facingMode: "user" }, scanConfig, handleSuccess, () => {});
          }
        }

        if (cancelled) {
          if (scanner.isScanning) {
            scanner
              .stop()
              .then(() => {
                try {
                  scanner.clear();
                } catch {
                  // ignore
                }
              })
              .catch(() => {});
          }
          return;
        }

        setStarting(false);
        setScanning(true);
      } catch (err) {
        if (cancelled) return;
        setStarting(false);
        setScanning(false);
        setCameraError(formatCameraError(err));
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance && instance.isScanning) {
        instance
          .stop()
          .then(() => {
            try {
              instance.clear();
            } catch {
              // ignore clear errors on unmount
            }
          })
          .catch(() => {});
      }
    };
  }, [cameraIndex, retryCount]);

  async function handlePhotoScan(file: File | undefined) {
    if (!file) return;
    setPhotoError("");
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      const fileScanner = new Html5Qrcode(fileReaderId, {
        verbose: false,
        useBarCodeDetectorIfSupported: true,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
      });
      const decoded = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // ignore
      }
      if (decoded?.trim()) {
        onDetectedRef.current(decoded.trim());
      } else {
        setPhotoError("No barcode detected in that image. Try a sharper, closer photo.");
      }
    } catch {
      setPhotoError("Could not read a barcode from that photo. Try a clearer image or enter the digits below.");
    }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/75 p-3">
      <div className="w-full max-w-md bento-card p-4 space-y-3.5">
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

        {/* Keep #lifter-barcode-reader completely empty so html5-qrcode mutations never crash React */}
        <div
          className="relative w-full overflow-hidden rounded-xl min-h-[220px]"
          style={{ backgroundColor: "var(--surface)" }}
        >
          <div id={readerId} className="w-full min-h-[220px]" />
          {!scanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-2">
              {starting && !cameraError && (
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  Starting camera...
                </span>
              )}
              {cameraError && (
                <>
                  <p className="text-xs leading-relaxed" style={{ color: "var(--status-low)" }}>
                    {cameraError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setRetryCount((c) => c + 1)}
                    className="px-3 py-1.5 rounded-xl surface-pill text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw size={13} /> Retry Camera
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Dedicated hidden container for file-based barcode decoding */}
        <div id={fileReaderId} className="hidden" />

        <div className="flex flex-wrap items-center gap-2">
          {cameras.length > 1 && (
            <button
              type="button"
              onClick={() => setCameraIndex((i) => (i + 1) % cameras.length)}
              className="flex-1 py-2 px-3 rounded-xl surface-pill text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <RefreshCw size={13} /> Switch Camera
            </button>
          )}
          <label className="flex-1 py-2 px-3 rounded-xl surface-pill text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
            <ImagePlus size={14} /> Scan from Photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handlePhotoScan(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {photoError && (
          <p className="text-xs leading-relaxed" style={{ color: "var(--status-low)" }}>
            {photoError}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) onDetectedRef.current(manualCode.trim());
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
