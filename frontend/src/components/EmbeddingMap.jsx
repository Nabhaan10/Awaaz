import React, { useMemo, useState } from "react";
import { Compass } from "lucide-react";
import { LANGUAGE_META } from "../api";

export default function EmbeddingMap({ embeddingData, departments }) {
  const [hovered, setHovered] = useState(null);
  const [filterDept, setFilterDept] = useState("");
  const [filterLang, setFilterLang] = useState("");

  const deptColorMap = useMemo(() => {
    const map = {};
    for (const d of departments) {
      map[d.id] = d.color;
    }
    return map;
  }, [departments]);

  const { scaledPoints, scaledCentroids } = useMemo(() => {
    const pts = embeddingData?.points || [];
    const cents = embeddingData?.department_centroids_2d || [];
    const allCoords = [...pts, ...cents];
    if (allCoords.length === 0) {
      return { scaledPoints: [], scaledCentroids: [] };
    }

    const xs = allCoords.map((p) => p.x);
    const ys = allCoords.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(1e-4, maxX - minX);
    const spanY = Math.max(1e-4, maxY - minY);

    const width = 680;
    const height = 380;
    const pad = 44;

    const project = (x, y) => ({
      cx: pad + ((x - minX) / spanX) * (width - 2 * pad),
      cy: height - pad - ((y - minY) / spanY) * (height - 2 * pad),
    });

    return {
      scaledPoints: pts.map((p) => ({ ...p, ...project(p.x, p.y) })),
      scaledCentroids: cents.map((c) => ({ ...c, ...project(c.x, c.y) })),
    };
  }, [embeddingData]);

  const visiblePoints = scaledPoints.filter((p) => {
    if (filterDept && p.department_id !== filterDept) return false;
    if (filterLang && p.language !== filterLang) return false;
    return true;
  });

  const variance = embeddingData?.explained_variance_ratio || [0, 0];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Compass className="w-5 h-5 text-indigo-600" />
            2D PCA Semantic Cluster Map
          </h2>
          <p className="text-sm text-slate-500">
            Projected via <code className="text-xs bg-slate-100 px-1 rounded">sklearn.decomposition.PCA(n_components=2)</code>{" "}
            alongside department centroids (◆). Variance: PC1 {(variance[0] * 100).toFixed(1)}% • PC2 {(variance[1] * 100).toFixed(1)}%
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.short_name}
              </option>
            ))}
          </select>

          <select
            value={filterLang}
            onChange={(e) => setFilterLang(e.target.value)}
            className="text-xs rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="">All Languages</option>
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="ml">ML</option>
            <option value="ta">TA</option>
            <option value="mr">MR</option>
            <option value="code-mixed">MIX</option>
          </select>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative rounded-xl border border-slate-200 bg-slate-950 overflow-hidden">
        <svg viewBox="0 0 680 380" className="w-full h-auto block">
          <line x1="44" y1="190" x2="636" y2="190" stroke="#1e293b" strokeDasharray="4 4" />
          <line x1="340" y1="44" x2="340" y2="336" stroke="#1e293b" strokeDasharray="4 4" />

          {visiblePoints.map((pt) => {
            const color = deptColorMap[pt.department_id] || "#94a3b8";
            const isHovered = hovered?.id === pt.id;
            const radius = pt.citizens_affected >= 8 ? 8 : pt.citizens_affected >= 5 ? 6.5 : pt.citizens_affected >= 3 ? 5.5 : 4.5;
            return (
              <g key={pt.id}>
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r={isHovered ? radius + 3 : radius}
                  fill={color}
                  fillOpacity={0.85}
                  stroke={isHovered ? "#ffffff" : "#0f172a"}
                  strokeWidth={isHovered ? 2 : 1}
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHovered(pt)}
                  onMouseLeave={() => setHovered(null)}
                />
                {isHovered && (
                  <text
                    x={pt.cx + 9}
                    y={pt.cy - 8}
                    fill="#f8fafc"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {(LANGUAGE_META[pt.language]?.label || pt.language.toUpperCase())} • {pt.cluster_id}
                  </text>
                )}
              </g>
            );
          })}

          {scaledCentroids.map((cent) => (
            <g key={cent.department_id}>
              <polygon
                points={`${cent.cx},${cent.cy - 8} ${cent.cx + 8},${cent.cy} ${cent.cx},${cent.cy + 8} ${cent.cx - 8},${cent.cy}`}
                fill={cent.color}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <text
                x={cent.cx}
                y={cent.cy - 12}
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="9.5"
                fontWeight="600"
              >
                {cent.short_name}
              </text>
            </g>
          ))}
        </svg>

        <div className="bg-slate-900/95 border-t border-slate-800 px-4 py-2.5 text-xs text-slate-300 min-h-[44px] flex items-center justify-between gap-4">
          {hovered ? (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-1.5 py-0.5 rounded border font-semibold ${
                    LANGUAGE_META[hovered.language]?.badgeClass || "bg-slate-100 text-slate-800"
                  }`}
                >
                  {LANGUAGE_META[hovered.language]?.label || hovered.language.toUpperCase()}
                </span>
                <span className="font-semibold text-white shrink-0">{hovered.department_name}</span>
                <span className="text-slate-400 truncate">{hovered.text}</span>
              </div>
              <span className="font-mono text-slate-400 shrink-0">
                {hovered.cluster_id} • {hovered.ward}
              </span>
            </>
          ) : (
            <span className="text-slate-400">
              Hover any point to inspect language, cluster ID, and complaint text across {visiblePoints.length} plotted points.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 mt-3">
        {departments.map((d) => (
          <div key={d.id} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
            <span>{d.short_name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
