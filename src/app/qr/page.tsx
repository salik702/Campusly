"use client";

import { ArrowRight, Camera, CheckCircle, QrCode, Scan, Smartphone, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCampus } from "@/components/providers/CampusProvider";
import { EmptyState, LoadingPanel } from "@/components/ui/Primitives";
import { STATUS_META } from "@/lib/categories";
import type { QrCheckpoint } from "@/lib/types";

const containerClasses = "container-page py-7 sm:py-9";

export default function QrPage() {
  const router = useRouter();
  const { data, loading, error, reload } = useCampus();
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<QrCheckpoint | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraMessage, setCameraMessage] = useState("Starting camera…");

  const checkpoints: QrCheckpoint[] = useMemo(() => data?.qrCheckpoints ?? [], [data?.qrCheckpoints]);
  const activeCheckpoints = checkpoints.filter((c) => c.status === "active");

  const findByCode = useCallback((code: string): QrCheckpoint | null => {
    return checkpoints.find((c) => c.code.toUpperCase() === code.trim().toUpperCase()) ?? null;
  }, [checkpoints]);

  const handleScanDemo = useCallback((code: string) => {
    setErrorMessage(null);
    const checkpoint = findByCode(code);
    if (checkpoint) {
      setSelectedCheckpoint(checkpoint);
      setManualCode("");
      setScanning(false);
    } else {
      setErrorMessage(`No checkpoint registered for code “${code}”. Ask an administrator to add it in the Admin console.`);
    }
  }, [findByCode]);

  useEffect(() => {
    if (!scanning) return;
    let stopped = false;
    let timer = 0;
    let detecting = false;
    const Detector = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]> } }).BarcodeDetector;
    if (!Detector) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- report an unsupported browser capability
      setCameraMessage("This browser does not provide QR decoding. Enter the printed code below or use a current Chrome/Android browser.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage("Camera access is unavailable. Enter the printed QR code below.");
      return;
    }
    let detector: InstanceType<NonNullable<typeof Detector>>;
    try { detector = new Detector({ formats: ["qr_code"] }); }
    catch {
      setCameraMessage("QR scanning is unsupported here. Enter the printed code below."); return;
    }
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }).then(async (stream) => {
      if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => undefined);
      setCameraMessage("Point the camera at a registered campus QR code.");
      timer = window.setInterval(async () => {
        if (stopped || detecting || !videoRef.current || videoRef.current.readyState < 2) return;
        detecting = true;
        try {
          const hits = await detector.detect(videoRef.current);
          const code = hits.find((hit) => hit.rawValue)?.rawValue;
          if (code) handleScanDemo(code);
        } catch { setCameraMessage("The camera is open, but QR decoding failed. You can still enter the code manually."); }
        finally { detecting = false; }
      }, 300);
    }).catch((reason: unknown) => {
      const error = reason as { name?: string };
      setCameraMessage(error.name === "NotAllowedError" ? "Camera permission was denied. Enter the printed code below or allow camera access in browser settings." : "Could not open a camera. Enter the printed code below.");
    });
    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [handleScanDemo, scanning]);

  const handleManualSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!manualCode.trim()) return;
      handleScanDemo(manualCode);
    },
    [manualCode, handleScanDemo],
  );

  const navigateToCheckpoint = useCallback(() => {
    if (!selectedCheckpoint || !data) return;
    const destinationId = data.destinations.find((d) => d.buildingId === selectedCheckpoint?.buildingId)?.id;
    if (destinationId) {
      router.push(`/navigate?to=${destinationId}`);
    } else if (selectedCheckpoint.nodeId) {
      router.push(`/navigate?from=${selectedCheckpoint.nodeId}`);
    } else {
      router.push("/navigate");
    }
  }, [selectedCheckpoint, data, router]);

  const categoryBadge = useMemo(() => {
    if (!data || !selectedCheckpoint) return null;
    const category = data.categories.find((c) => c.id === selectedCheckpoint.category);
    if (!category) return null;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/4 px-2.5 py-1 text-[11px] font-semibold text-mist-200">
        <span className={`h-3 w-3 shrink-0 rounded-full ${category.color.replace("#", "") ? "" : ""}`} style={{ backgroundColor: category.color }} aria-hidden />
        {category.name}
      </span>
    );
  }, [selectedCheckpoint, data]);

  if (loading && !data) {
    return (
      <div className={containerClasses}>
        <LoadingPanel label="Preparing QR scanner…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className={containerClasses}>
        <div className="panel">
          <EmptyState
            icon={<TriangleAlert className="h-6 w-6" aria-hidden />}
            title="Campus data unavailable"
            message={error ?? "The campus dataset could not be loaded."}
            action={<button type="button" onClick={() => void reload()} className="btn-secondary">Try again</button>}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={containerClasses}>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow">
            <QrCode className="h-3.5 w-3.5" aria-hidden /> Indoor QR navigation
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-white sm:text-4xl">Scan a campus QR code</h1>
          <p className="muted mt-2 max-w-2xl">
            Scan a QR checkpoint at any building entrance, classroom, lab or service desk to see floor, room and
            wayfinding instructions. Codes are short (for example HBS-LAB-01) and work offline once the campus data
            is loaded.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-[340px]">
          <button
            type="button"
            onClick={() => setScanning(true)}
            className="btn-primary w-full flex items-center justify-center gap-2"
            disabled={!data}
          >
            <Smartphone className="h-4 w-4" aria-hidden />
            {scanning ? "Scanning…" : "Open scanner"}
          </button>
          <p className="text-xs text-mist-400 text-center">
            Camera QR scanning uses the device when the browser supports it. Printed codes can also be entered manually.
          </p>
        </div>
      </div>

      {scanning ? (
        <div className="mt-6 flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_420px] lg:gap-6">
          {/* Scanner viewfinder */}
          <section className="panel relative overflow-hidden rounded-[2rem] border border-sky-300/15 min-h-[420px]">
            <div className="absolute inset-0 bg-black/90 flex items-center justify-center">
              <div className="relative z-10 flex flex-col items-center gap-3">
                <video ref={videoRef} className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75" muted playsInline aria-label="Camera QR preview" />
                <div className="relative h-[260px] w-[260px] max-w-[260px] rounded-[2rem] border-4 border-dashed border-sky-400/60 bg-black/20 overflow-hidden flex items-center justify-center">
                  <div className="absolute inset-0 border-2 border-white/20 rounded-[1.8rem] animate-pulse" />
                  <Camera className="h-12 w-12 text-white/40" aria-hidden />
                </div>
                <div className="flex items-center gap-1.5 text-xs text-mist-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {cameraMessage}
                </div>
              </div>
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScanning(false)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
                >
                  <Scan className="h-5 w-5" aria-hidden />
                </button>
              </div>
            </div>
          </section>

          {/* Manual entry + demo list */}
          <aside className="flex flex-col gap-4">
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <label className="block">
                <span className="block text-xs font-semibold text-mist-300 mb-1">Enter QR code</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="e.g. HBS-LAB-01"
                    className="flex-1 rounded-xl border border-white/12 bg-ink-950/60 px-4 py-3 text-white placeholder-mist-500 focus:border-sky-300 focus:outline-none transition uppercase"
                    autoCapitalize="characters"
                    spellCheck={false}
                  />
                  <button type="submit" className="btn-secondary px-4">
                    Scan
                  </button>
                </div>
              </label>
              {errorMessage ? (
                <div className="rounded-xl border border-rose-400/25 bg-rose-500/8 px-3 py-2 text-sm text-rose-200" role="alert">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden />
                  <span className="ml-2">{errorMessage}</span>
                </div>
              ) : null}
            </form>

            <div className="border-t border-white/8 pt-4">
              <p className="label mb-3">Demo checkpoints</p>
              <div className="space-y-2">
                {activeCheckpoints.map((checkpoint) => (
                  <button
                    key={checkpoint.id}
                    type="button"
                    onClick={() => handleScanDemo(checkpoint.code)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5 text-left transition hover:border-sky-300/30 hover:bg-sky-400/8"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-mist-100 group-hover:text-white">
                        {checkpoint.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-mist-400">
                        {checkpoint.code} · {checkpoint.buildingId ? checkpoint.buildingId : "Outdoor"}
                      </span>
                    </div>
                    <QrCode className="h-4 w-4 text-mist-500 group-hover:text-sky-300" aria-hidden />
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Checkpoint result panel */}
      {selectedCheckpoint ? (
        <div className="mt-6 animate-rise">
          <section className="panel relative overflow-hidden">
            <div className="relative h-48 lg:h-56">
              {selectedCheckpoint.floorPlanImageId ? (
                <div className="h-full w-full bg-ink-800" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(37,99,235,0.12),transparent_70%)]">
                  <QrCode className="h-16 w-16 text-sky-400/40" aria-hidden />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink-950/95 via-ink-950/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${STATUS_META[selectedCheckpoint.status as keyof typeof STATUS_META]?.badgeClass ?? "bg-white/8 text-mist-200"}`}>
                    {selectedCheckpoint.status}
                  </span>
                  {categoryBadge}
                </div>
                <h2 className="font-display mt-2 text-2xl font-semibold text-white sm:text-3xl">
                  {selectedCheckpoint.name}
                </h2>
                <p className="mt-1 text-xs font-mono text-sky-200">{selectedCheckpoint.code}</p>
              </div>
            </div>
            <div className="space-y-4 p-5 sm:p-6">
              <p className="muted text-sm">{selectedCheckpoint.description || "No description recorded for this checkpoint."}</p>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-mist-400">Building</span>
                  <p className="mt-1 text-sm font-semibold text-white truncate">
                    {data.buildings.find((b) => b.id === selectedCheckpoint.buildingId)?.name ?? "Outdoor / plaza"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-mist-400">Floor</span>
                  <p className="mt-1 text-sm font-semibold text-mist-200">{selectedCheckpoint.floor ?? "—"}</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-mist-400">Room</span>
                  <p className="mt-1 text-sm font-semibold text-mist-200">{selectedCheckpoint.roomNumber ?? "—"}</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-mist-400">Status</span>
                  <p className="mt-1 text-sm font-semibold text-mist-200">{selectedCheckpoint.status}</p>
                </div>
              </div>

              {selectedCheckpoint.instructions ? (
                <div className="rounded-xl border border-sky-300/20 bg-sky-500/8 px-4 py-3">
                  <div className="flex items-start gap-2">
                    <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                    <p className="flex-1 text-sm leading-relaxed text-mist-200">
                      <span className="font-semibold text-sky-200">Inside: </span>
                      {selectedCheckpoint.instructions}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Link
                  href={"/navigate"}
                  className="btn-secondary shrink-0 px-4 py-2.5 text-sm"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToCheckpoint();
                  }}
                >
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden /> Navigate here
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedCheckpoint(null)}
                  className="text-sm font-semibold text-mist-400 transition hover:text-white"
                >
                  Scan another
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {!selectedCheckpoint && !scanning && activeCheckpoints.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-6 py-16 text-center">
          <QrCode className="h-12 w-12 text-mist-500" aria-hidden />
          <p className="font-display text-base font-semibold text-white">No active QR checkpoints yet</p>
          <p className="text-sm text-mist-400">Ask an administrator to register QR codes in the Admin console.</p>
        </div>
      ) : null}
    </div>
  );
}
