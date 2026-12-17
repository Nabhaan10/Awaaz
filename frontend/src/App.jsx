import React, { useEffect, useState } from "react";
import SiteApp from "./site/SiteApp";
import OfficerApp from "./officer/OfficerApp";
import InternalApp from "./internal/InternalApp";

export function parseRoute(hash) {
  const h = (hash || "").replace(/^#/, "");
  if (h.startsWith("/officer")) return { name: "officer" };
  if (h.startsWith("/internal")) return { name: "internal" };
  const simple = { "/report": "report", "/track": "track", "/nearby": "nearby", "/login": "login", "/signup": "signup", "/history": "history" };
  if (simple[h]) return { name: "citizen", tab: simple[h], trackId: "" };
  const track = h.match(/^\/track\/([A-Za-z0-9-]{3,32})$/);
  if (track) return { name: "citizen", tab: "track", trackId: track[1].toUpperCase() };
  return { name: "citizen", tab: "home", trackId: "" };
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
  return <SiteApp key={`${route.tab}:${route.trackId}`} tab={route.tab} trackId={route.trackId} />;
}
