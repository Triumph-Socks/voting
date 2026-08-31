/* Merkle tree visualiser — renders the audit tree of a block and
   highlights the proof path of a given leaf (the voter's ballot). */

import { useEffect, useMemo, useState } from "react";
import { merkleTree } from "../lib/crypto";
import { shortHash } from "../lib/crypto";
import { CopyChip } from "./ui";

export default function MerkleViz({
  leaves,
  highlightLeaf,
}: {
  leaves: string[];
  highlightLeaf?: string | null;
}) {
  const [levels, setLevels] = useState<string[][] | null>(null);

  const leavesKey = useMemo(() => leaves.join(","), [leaves]);

  useEffect(() => {
    let live = true;
    setLevels(null);
    merkleTree(leaves).then((t) => {
      if (live) setLevels(t);
    });
    return () => {
      live = false;
    };
  }, [leavesKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const highlightIdx = highlightLeaf ? leaves.indexOf(highlightLeaf) : -1;

  if (!levels) {
    return (
      <div className="flex items-center gap-2 py-6 font-mono text-[11px] text-dim">
        <span className="w-1.5 h-1.5 rounded-full bg-teal pulse-dot" />
        recomputing tree…
      </div>
    );
  }

  const maxW = levels[0].length;
  const W = Math.max(320, maxW * 132);
  const H = levels.length * 74 + 20;

  const xOf = (level: number, i: number) => {
    const n = levels[level].length;
    return ((i + 0.5) / n) * W;
  };
  const yOf = (level: number) => H - 34 - level * 74;

  // path nodes for highlight
  const pathNodes = new Set<string>();
  if (highlightIdx >= 0) {
    let idx = highlightIdx;
    for (let l = 0; l < levels.length; l++) {
      pathNodes.add(`${l}:${idx}`);
      idx = Math.floor(idx / 2);
    }
  }

  return (
    <div>
      <div className="overflow-x-auto scroll-slim pb-1">
        <svg width={W} height={H} className="block">
          {/* edges */}
          {levels.slice(0, -1).map((level, l) =>
            level.map((_, i) => {
              const parent = Math.floor(i / 2);
              const onPath =
                highlightIdx >= 0 && pathNodes.has(`${l}:${i}`) && pathNodes.has(`${l + 1}:${parent}`);
              return (
                <line
                  key={`e${l}-${i}`}
                  x1={xOf(l, i)}
                  y1={yOf(l) - 12}
                  x2={xOf(l + 1, parent)}
                  y2={yOf(l + 1) + 12}
                  stroke={onPath ? "#f5b04c" : "#1b2e40"}
                  strokeWidth={onPath ? 1.8 : 1}
                  opacity={onPath ? 0.9 : 0.8}
                />
              );
            })
          )}
          {/* nodes */}
          {levels.map((level, l) =>
            level.map((h, i) => {
              const onPath = highlightIdx >= 0 && pathNodes.has(`${l}:${i}`);
              const isRoot = l === levels.length - 1;
              const isLeaf = l === 0;
              const stroke = onPath ? "#f5b04c" : isRoot ? "#39e2cf" : "#25425c";
              return (
                <g key={`n${l}-${i}`}>
                  <rect
                    x={xOf(l, i) - 52}
                    y={yOf(l) - 12}
                    width={104}
                    height={24}
                    rx={4}
                    fill={onPath ? "rgba(245,176,76,0.1)" : isRoot ? "rgba(57,226,207,0.08)" : "rgba(13,23,34,0.9)"}
                    stroke={stroke}
                    strokeWidth={isRoot || onPath ? 1.4 : 1}
                  />
                  <text
                    x={xOf(l, i)}
                    y={yOf(l) + 3.5}
                    textAnchor="middle"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize={9.5}
                    fill={onPath ? "#ffd27f" : isRoot ? "#9ff5ea" : isLeaf ? "#93aabf" : "#5f7890"}
                  >
                    {isRoot ? shortHash(h, 8, 6) : shortHash(h, 5, 4)}
                  </text>
                </g>
              );
            })
          )}
        </svg>
      </div>
      <div className="flex items-center justify-between gap-2 mt-2">
        <div className="mono-label">
          {levels[0].length} leaves · {levels.length} levels
          {highlightIdx >= 0 && (
            <span className="text-amber normal-case tracking-normal ml-2">— amber path = your ballot's audit proof</span>
          )}
        </div>
        <CopyChip value={levels[levels.length - 1][0]} head={10} tail={8} />
      </div>
    </div>
  );
}
