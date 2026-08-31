/* Transparency suite — merkle audit of any sealed block plus
   network health & chain-integrity analytics. */

import { useMemo, useState } from "react";
import { Blocks, GitFork, HeartPulse, Network } from "lucide-react";
import { VALIDATORS, timeAgo } from "../lib/chain";
import { useChainStore } from "../store/chainStore";
import MerkleViz from "./MerkleViz";

export default function AuditPanel() {
  const chain = useChainStore((s) => s.chain);
  const receipt = useChainStore((s) => s.receipt);
  const stats = useChainStore((s) => s.stats);
  const integrity = useChainStore((s) => s.integrity);
  const mempool = useChainStore((s) => s.mempool);
  const head = chain.length - 1;

  const [pick, setPick] = useState<number>(-1); // -1 = latest
  const targetIdx = pick === -1 ? head : pick;
  const block = chain.find((b) => b.index === targetIdx) ?? chain[chain.length - 1];

  const totalVotes = useMemo(
    () => chain.reduce((a, b) => a + b.txs.filter((t) => t.type === "VOTE").length, 0),
    [chain]
  );

  const recentBlocks = useMemo(() => [...chain].slice(-14).reverse(), [chain]);

  return (
    <div className="space-y-4">
      {/* network health */}
      <div className="panel p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="mono-label flex items-center gap-1.5"><HeartPulse size={12} className="text-teal" /> network health</h3>
          <span
            className={`font-mono text-[9px] tracking-[0.16em] px-1.5 py-0.5 border ${
              integrity === "verified"
                ? "text-teal border-[rgba(57,226,207,0.4)]"
                : "text-amber border-[rgba(245,176,76,0.4)]"
            }`}
          >
            {integrity === "verified" ? "CHAIN INTEGRITY ✓" : "VERIFYING TIP…"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { k: "hashrate", v: `${stats.hashRate.toFixed(1)}`, u: "MH/s" },
            { k: "block time", v: stats.avgBlockTime.toFixed(1), u: "sec" },
            { k: "peers", v: `${stats.peers}`, u: "nodes" },
          ].map((m) => (
            <div key={m.k} className="border border-line bg-ink-900/60 px-2.5 py-2">
              <div className="mono-label">{m.k}</div>
              <div className="font-display text-lg font-bold text-fog leading-tight mt-0.5">
                {m.v}
                <span className="text-[9px] font-mono text-dim ml-1">{m.u}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3">
          <div className="mono-label mb-1.5">validator set · proposer rotation</div>
          <div className="space-y-1">
            {VALIDATORS.map((v, i) => {
              const st = stats.validatorStatus[i] ?? "active";
              const proposing = head >= 0 && head % VALIDATORS.length === i;
              return (
                <div key={v.id} className="flex items-center gap-2 font-mono text-[10.5px]">
                  <span className={`w-1.5 h-1.5 rounded-full ${st === "active" ? "bg-teal" : "bg-amber pulse-dot"}`} />
                  <span className="text-mist">{v.name}</span>
                  <span className="text-dim">{v.region}</span>
                  {proposing && (
                    <span className="ml-auto text-amber text-[9px] tracking-[0.14em] border border-[rgba(245,176,76,0.35)] px-1 py-px">
                      SEALING
                    </span>
                  )}
                  {!proposing && st === "syncing" && (
                    <span className="ml-auto text-amber text-[9px] tracking-[0.14em]">SYNC</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3 font-mono text-[10px]">
          <div className="border border-line px-2.5 py-2">
            <div className="mono-label mb-0.5">blocks</div>
            <span className="text-fog text-[13px] font-semibold">{chain.length}</span>
          </div>
          <div className="border border-line px-2.5 py-2">
            <div className="mono-label mb-0.5">votes sealed</div>
            <span className="text-ember text-[13px] font-semibold">{totalVotes}</span>
          </div>
          <div className="border border-line px-2.5 py-2">
            <div className="mono-label mb-0.5">mempool</div>
            <span className="text-teal text-[13px] font-semibold">{mempool.length}</span>
          </div>
        </div>
      </div>

      {/* merkle audit */}
      <div className="panel p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="mono-label flex items-center gap-1.5"><GitFork size={12} className="text-amber" /> merkle tree visualiser</h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <button
            onClick={() => setPick(-1)}
            className={`px-2 py-1 font-mono text-[10px] border transition-colors cursor-pointer ${
              pick === -1 ? "border-amber text-amber bg-[rgba(245,176,76,0.1)]" : "border-line text-dim hover:text-fog"
            }`}
          >
            LATEST #{head}
          </button>
          {recentBlocks.slice(0, 7).map((b) => (
            <button
              key={b.index}
              onClick={() => setPick(b.index)}
              className={`px-2 py-1 font-mono text-[10px] border transition-colors cursor-pointer ${
                pick === b.index ? "border-amber text-amber bg-[rgba(245,176,76,0.1)]" : "border-line text-dim hover:text-fog"
              }`}
            >
              #{b.index}
            </button>
          ))}
        </div>
        {block && (
          <MerkleViz
            leaves={block.txs.map((t) => t.hash)}
            highlightLeaf={receipt && receipt.blockIndex === block.index ? receipt.txHash : null}
          />
        )}
      </div>

      {/* block production feed */}
      <div className="panel p-4">
        <h3 className="mono-label flex items-center gap-1.5 mb-2.5"><Blocks size={12} className="text-teal" /> recent seals</h3>
        <div className="space-y-1.5">
          {recentBlocks.map((b) => (
            <div key={b.index} className="flex items-center gap-2.5 font-mono text-[10.5px]">
              <span className="text-ember w-10 shrink-0">#{b.index}</span>
              <span className="text-dim truncate">{b.txs.length} tx · nonce {b.nonce}</span>
              <span className="ml-auto text-dim shrink-0">{timeAgo(b.timestamp)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-start gap-2 text-[10.5px] text-dim font-mono leading-relaxed px-1 pb-1">
        <Network size={12} className="shrink-0 mt-0.5 text-steel" />
        Every hash above is recomputed in your browser with the Web Crypto API —
        nothing is trusted, everything is re-derived from the ledger.
      </div>
    </div>
  );
}
