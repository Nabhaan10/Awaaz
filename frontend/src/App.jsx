import React, { useEffect, useState } from "react";
import CitizenApp from "./citizen/CitizenApp";
import OfficerApp from "./officer/OfficerApp";
import InternalApp from "./internal/InternalApp";

export function parseRoute(hash) {
  const h = (hash || "").replace(/^#/, "");
  if (h.startsWith("/officer")) return { name: "officer" };
  if (h.startsWith("/internal")) return { name: "internal" };
  if (h.startsWith("/nearby")) return { name: "citizen", tab: "nearby", trackId: "" };
  const track = h.match(/^\/track\/([A-Za-z0-9-]{3,32})$/);
  if (track) return { name: "citizen", tab: "track", trackId: track[1].toUpperCase() };
  return { name: "citizen", tab: "report", trackId: "" };
}

export default function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (route.name === "officer") return <OfficerApp />;
  if (route.name === "internal") return <InternalApp />;
  return <CitizenApp key={route.trackId || "home"} initialTab={route.tab} initialTrackId={route.trackId} />;
}
