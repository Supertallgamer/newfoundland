"use client";

import dynamic from "next/dynamic";

/** Client-only SPA shell. No splash copy on reload — blank paint until the chunk mounts. */
const ClientApp = dynamic(() => import("../../src/ClientApp"), {
  ssr: false,
  loading: () => <div className="site-boot" aria-hidden />,
});

export default function CatchAllPage() {
  return <ClientApp />;
}
