/* Live ledger stream — cryptographic verification log of every
   contract event emitted by the voting engine. */

import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Box,
  FileText,
  GitFork,
  Network,
  Vote,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { type EventKind, clockTime } from "../lib/chain";
import { useChainStore } from "../store/chainStore";

const KIND_META: Record<EventKind, { icon: LucideIcon; color: string }> = {
  VoteCast: { icon: Vote, color: "#ffd27f" },
  BlockMined: { icon: Box, color: "#f5b04c" },
  ProposalCreated: { icon: FileText, color: "#ff9d92" },
  ChainForkResolved: { icon: GitFork, color: "#f5b04c" },
  MerkleSealed: { icon: Network, color: "#9ff5ea" },
  WalletConnected: { icon: Wallet, color: "#39e2cf" },
  Network: { icon: Activity, color: "#7fa3c0" },
  Genesis: { icon: Box, color: "#39e2cf" },
};

export default function LedgerFeed({ compact = false }: { compact?: boolean }) {
  const events = useChainStore((s) => s.events);
  const selectBlock = useChainStore((s) => s.selectBlock);
  const shown = events.slice(0, compact ? 12 : 60);

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-teal pulse-dot" />
        <h3 className="mono-label">live ledger stream</h3>
        <span className="ml-auto font-mono text-[9px] text-dim">{events.length} events</span>
      </div>
      <div className="flex-1 overflow-y-auto scroll-slim min-h-0 px-2 py-1.5">
        <AnimatePresence initial={false}>
          {shown.map((e) => {
            const meta = KIND_META[e.kind];
            const Icon = meta.icon;
            return (
              <motion.div
                key={e.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className={`flex items-start gap-2.5 px-2 py-[7px] border-b border-[rgba(22,40,58,0.5)] last:border-0 group ${
                  e.blockIndex != null ? "cursor-pointer hover:bg-ink-800/70" : ""
                }`}
                onClick={() => e.blockIndex != null && selectBlock(e.blockIndex!)}
                title={e.blockIndex != null ? `Inspect block #${e.blockIndex}` : undefined}
              >
                <Icon size={12} className="mt-[3px] shrink-0" style={{ color: meta.color }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono text-[8.5px] tracking-[0.16em] shrink-0"
                      style={{ color: e.level === "warn" ? "#f5b04c" : meta.color }}
                    >
                      {e.kind}
                    </span>
                    <span className="font-mono text-[9px] text-dim ml-auto shrink-0">{clockTime(e.at)}</span>
                  </div>
                  <div className="text-[10.5px] text-mist leading-snug mt-0.5 break-words">{e.message}</div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {shown.length === 0 && (
          <div className="px-3 py-4 font-mono text-[10px] text-dim">awaiting genesis…</div>
        )}
      </div>
    </div>
  );
}
