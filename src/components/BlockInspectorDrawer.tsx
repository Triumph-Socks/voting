/* Block Inspector — slide-over drawer with full block telemetry,
   client-side SHA-256 re-verification and the block's merkle tree. */

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Crosshair,
  FileJson,
  Loader2,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  type Block,
  clockTime,
  timeAgo,
  PROPOSAL,
} from "../lib/chain";
import { hashBlock } from "../lib/chain";
import { shortHash } from "../lib/crypto";
import { useChainStore } from "../store/chainStore";
import MerkleViz from "./MerkleViz";
import { CopyChip, Field, TypeBadge } from "./ui";

function VerifyBanner({ block }: { block: Block }) {
  const [state, setState] = useState<"checking" | "ok" | "fail">("checking");
  const [recomputed, setRecomputed] = useState("");

  useEffect(() => {
    let live = true;
    setState("checking");
    hashBlock(block.index, block.timestamp, block.prevHash, block.merkleRoot, block.nonce).then(
      (h) => {
        if (!live) return;
        setRecomputed(h);
        setState(h === block.hash ? "ok" : "fail");
      }
    );
    return () => {
      live = false;
    };
  }, [block.hash, block.index, block.timestamp, block.prevHash, block.merkleRoot, block.nonce]);

  if (state === "checking")
    return (
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 border border-line bg-ink-800/70 text-mist font-mono text-[11px]">
        <Loader2 size={13} className="animate-spin text-teal" />
        re-hashing header with SHA-256…
      </div>
    );
  if (state === "ok")
    return (
      <div className="px-3.5 py-2.5 border border-[rgba(57,226,207,0.35)] bg-[rgba(57,226,207,0.08)]">
        <div className="flex items-center gap-2 text-teal font-mono text-[11px] tracking-[0.14em]">
          <BadgeCheck size={14} /> INTEGRITY VERIFIED — RECOMPUTED HASH MATCHES
        </div>
        <div className="mt-1.5 font-mono text-[10px] text-dim break-all">{recomputed}</div>
      </div>
    );
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-2.5 border border-[rgba(255,111,97,0.4)] bg-[rgba(255,111,97,0.1)] text-coral font-mono text-[11px]">
      <ShieldAlert size={14} /> CHAIN CORRUPTION DETECTED — HASH MISMATCH
    </div>
  );
}

export default function BlockInspectorDrawer() {
  const selected = useChainStore((s) => s.selectedBlockIndex);
  const chain = useChainStore((s) => s.chain);
  const receipt = useChainStore((s) => s.receipt);
  const selectBlock = useChainStore((s) => s.selectBlock);
  const setTab = useChainStore((s) => s.setTab);

  const block = useMemo(
    () => (selected != null ? chain.find((b) => b.index === selected) ?? null : null),
    [selected, chain]
  );
  const open = block != null;

  const gasTotal = block ? block.txs.reduce((a, t) => a + t.gasUsed, 0) : 0;

  return (
    <AnimatePresence>
      {open && block && (
        <motion.aside
          key="drawer"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
          className="fixed top-14 right-0 bottom-0 z-40 w-full sm:w-[440px] md:w-[470px] flex flex-col border-l border-line bg-ink-900/95 backdrop-blur-md"
        >
          {/* header */}
          <div className="shrink-0 px-5 pt-5 pb-4 border-b border-line relative overflow-hidden">
            <div className="absolute inset-0 opacity-60 pointer-events-none" style={{ background: "radial-gradient(420px 120px at 80% -20%, rgba(245,176,76,0.14), transparent 70%)" }} />
            <div className="flex items-start justify-between gap-3 relative">
              <div>
                <div className="mono-label">Block inspector · PoA seal</div>
                <div className="flex items-baseline gap-2.5 mt-1">
                  <h2 className="font-display text-4xl font-extrabold text-fog leading-none">
                    #{block.index}
                  </h2>
                  <span className="font-mono text-[11px] text-dim">
                    {clockTime(block.timestamp)} · {timeAgo(block.timestamp)}
                  </span>
                </div>
              </div>
              <button
                onClick={() => selectBlock(null)}
                className="p-2 -mr-1.5 border border-line hover:border-line-bright text-mist hover:text-fog transition-colors cursor-pointer"
                aria-label="Close inspector"
              >
                <X size={15} />
              </button>
            </div>
            <div className="flex gap-2 mt-3.5 relative">
              <button
                disabled={block.index === 0}
                onClick={() => selectBlock(block.index - 1)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 border border-line text-[11px] font-mono text-mist hover:text-fog hover:border-line-bright disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ArrowLeft size={12} /> PREV
              </button>
              <button
                disabled={block.index >= chain.length - 1}
                onClick={() => selectBlock(block.index + 1)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 border border-line text-[11px] font-mono text-mist hover:text-fog hover:border-line-bright disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                NEXT <ArrowRight size={12} />
              </button>
              <span className="ml-auto font-mono text-[10px] text-dim self-center">
                mined by <span className="text-steel">{block.miner}</span>
              </span>
            </div>
          </div>

          {/* body */}
          <div className="flex-1 overflow-y-auto scroll-slim px-5 py-4 space-y-5">
            <VerifyBanner block={block} />

            {/* header fields */}
            <div className="grid grid-cols-1 gap-3.5">
              <Field label="Block hash · sha256(header)">
                <div className="font-mono text-[11px] text-ember break-all leading-relaxed">{block.hash}</div>
                <div className="mt-1.5"><CopyChip value={block.hash} head={14} tail={10} /></div>
              </Field>
              <div className="grid grid-cols-2 gap-3.5">
                <Field label="Previous hash">
                  <button
                    className="hash-chip hover:bg-[rgba(57,226,207,0.16)] transition-colors cursor-pointer disabled:cursor-default"
                    disabled={block.index === 0}
                    onClick={() => selectBlock(block.index - 1)}
                    title={block.index === 0 ? "Genesis — no parent" : "Jump to parent block"}
                  >
                    {block.index === 0 ? "0×00 · genesis" : shortHash(block.prevHash, 10, 8)}
                  </button>
                </Field>
                <Field label="Merkle root">
                  <CopyChip value={block.merkleRoot} head={10} tail={8} />
                </Field>
                <Field label="Nonce">
                  <div className="font-mono text-sm text-fog">{block.nonce}</div>
                </Field>
                <Field label="Difficulty">
                  <div className="font-mono text-sm text-fog">0x{"0".repeat(block.difficulty)} <span className="text-dim text-[10px]">({block.difficulty} leading zeros)</span></div>
                </Field>
                <Field label="Block size">
                  <div className="font-mono text-sm text-fog">{block.sizeBytes.toLocaleString()} B</div>
                </Field>
                <Field label="Gas used">
                  <div className="font-mono text-sm text-fog">{gasTotal.toLocaleString()} <span className="text-dim text-[10px]">units</span></div>
                </Field>
              </div>
            </div>

            {/* merkle */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="mono-label">Merkle audit tree</h3>
                <span className="font-mono text-[10px] text-dim">{PROPOSAL.code} ledger</span>
              </div>
              <div className="panel p-3">
                <MerkleViz
                  leaves={block.txs.map((t) => t.hash)}
                  highlightLeaf={receipt && receipt.blockIndex === block.index ? receipt.txHash : null}
                />
              </div>
            </div>

            {/* transactions */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="mono-label">Sealed transactions · {block.txs.length}</h3>
                <span className="font-mono text-[10px] text-dim">encrypted vote receipts</span>
              </div>
              <div className="space-y-2">
                {block.txs.map((tx) => {
                  const mine = receipt?.txHash === tx.hash;
                  return (
                    <div
                      key={tx.hash}
                      className={`panel p-3 transition-colors ${mine ? "border-[rgba(245,176,76,0.5)]" : ""}`}
                      style={mine ? { boxShadow: "0 0 24px -8px rgba(245,176,76,0.35)" } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <TypeBadge type={tx.type} />
                        <span className="font-mono text-[10px] text-dim">{clockTime(tx.timestamp)}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-dim">tx</span>
                        <CopyChip value={tx.hash} head={10} tail={8} />
                        {mine && (
                          <span className="font-mono text-[9px] tracking-[0.16em] text-amber border border-[rgba(245,176,76,0.4)] bg-[rgba(245,176,76,0.1)] px-1.5 py-0.5">
                            YOUR BALLOT
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-[12px] text-mist leading-snug">{tx.note}</div>
                      <div className="mt-1.5 flex items-center gap-3 font-mono text-[10px] text-dim">
                        <span>
                          from <span className="text-steel">{shortHash(tx.from, 8, 6)}</span>
                        </span>
                        <span>gas {tx.gasUsed.toLocaleString()}</span>
                      </div>
                      {mine && (
                        <button
                          onClick={() => setTab("receipt")}
                          className="mt-2.5 flex items-center gap-1.5 text-[11px] font-mono text-teal hover:text-fog transition-colors cursor-pointer"
                        >
                          <FileJson size={12} /> open cryptographic receipt →
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-dim font-mono pb-2">
              <Crosshair size={12} className="text-amber" />
              camera is focused on this block — drag to orbit, scroll to zoom
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
