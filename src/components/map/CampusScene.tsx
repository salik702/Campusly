"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import { Component, useEffect, useState, type ReactNode } from "react";
import type { CampusSceneProps } from "./CampusScene.impl";

const CampusSceneImpl = dynamic(() => import("./CampusScene.impl"), {
  ssr: false,
  loading: () => <SceneSkeleton />,
});

function SceneSkeleton() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.14),transparent_65%)]">
      <Loader2 className="h-6 w-6 animate-spin text-sky-300" aria-hidden />
      <p className="text-xs font-medium tracking-wide text-mist-300">Building your 3D campus…</p>
    </div>
  );
}

class SceneErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  constructor(props: { onError: () => void; children: ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-8 text-center">
          <p className="font-display text-base font-semibold text-white">3D view is unavailable on this device</p>
          <p className="muted text-sm">Switching to the 2D campus map instead.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Lazy-loaded React Three Fiber campus with a graceful WebGL failure path.
 * If WebGL is missing or the scene crashes, `onUnsupported` lets the parent
 * switch to the Leaflet 2D fallback.
 */
export default function CampusScene(props: CampusSceneProps & { onUnsupported?: () => void }) {
  const { onUnsupported, ...sceneProps } = props;
  const [webgl, setWebgl] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void import("./CampusScene.impl").then((mod) => {
      if (!active) return;
      const ok = mod.supportsWebGL();
      setWebgl(ok);
      if (!ok) onUnsupported?.();
    });
    return () => {
      active = false;
    };
  }, [onUnsupported]);

  if (webgl === null) return <SceneSkeleton />;
  if (!webgl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="font-display text-base font-semibold text-white">3D view needs WebGL</p>
        <p className="muted max-w-xs text-sm">Your browser or device has WebGL turned off. Use the 2D campus map instead.</p>
      </div>
    );
  }

  return (
    <SceneErrorBoundary onError={() => onUnsupported?.()}>
      <CampusSceneImpl {...sceneProps} />
    </SceneErrorBoundary>
  );
}
