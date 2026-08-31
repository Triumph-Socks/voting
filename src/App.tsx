import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileCode2, FileJson, Loader2, Network, Vote } from "lucide-react";
import AuditPanel from "./components/AuditPanel";
import BallotPanel from "./components/BallotPanel";
import BlockInspectorDrawer from "./components/BlockInspectorDrawer";
import ContractPanel from "./components/ContractPanel";
import HeaderBar from "./components/HeaderBar";
import LedgerFeed from "./components/LedgerFeed";
import ReceiptPanel from "./components/ReceiptPanel";
import BlockchainCanvas3D from "./components/three/BlockchainCanvas3D";
import { clockTime, timeAgo } from "./lib/chain";
import { shortHash } from "./lib/crypto";
import { useChainStore, type TabId } from "./store/chainStore";

const TABS: { id: TabId; label: string; icon: typeof Vote }[] = [
  { id: "ballot", label: "Ballot", icon: Vote },
  { id: "receipt", label: "Receipt", icon: FileJson },
  { id: "audit", label: "Audit", icon: Network },
  { id: "contract", label: "Contract", icon: FileCode2 },
];

export default function App() {
  const boot = useChainStore((s) => s.boot);
  const booted = useChainStore((s) => s.booted);
  const chain = useChainStore((s) => s.chain);
  const mempool = useChainStore((s) => s.mempool);
  const wallet = useChainStore((s) => s.wallet);
  const receipt = useChainStore((s) => s.receipt);
  const activeTab = useChainStore((s) => s.activeTab);
  const setTab = useChainStore((s) => s.setTab);
  const selectBlock = useChainStore((s) => s.selectBlock);

  useEffect(() => {
    void boot();
  }, [boot]);

  const head = chain.length > 0 ? chain[chain.length - 1] : null;

  return (
    <div className="h-full flex flex-col bg-ink-900 text-fog overflow-hidden">
      <HeaderBar />

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* ---------------- 3D viewport ---------------- */}
        <main className="relative order-1 md:order-2 h-[46vh] md:h-auto md:flex-1 min-w-0 bg-ink-900">
          <div className="absolute inset-0">
            <BlockchainCanvas3D />
          </div>

          {/* boot splash */}
          <AnimatePresence>
            {!booted && (
              <motion.div
                key="boot"
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 grid place-items-center bg-ink-900"
              >
                <div className="text-center">
                  <Loader2 size={22} className="animate-spin text-amber mx-auto" />
                  <div className="font-mono text-[11px] tracking-[0.2em] text-mist mt-3">
                    SEALING GENESIS BLOCK…
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* top-left HUD */}
          <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 pointer-events-none">
            <div className="flex items-center gap-2 border border-line bg-ink-900/80 backdrop-blur px-3 py-1.5 w-fit">
              <span className="w-1.5 h-1.5 rounded-full bg-teal pulse-dot" />
              <span className="font-mono text-[10px] tracking-[0.14em] text-mist">
                MEMPOOL <span className="text-teal font-semibold">{mempool.length}</span> PENDING
              </span>
            </div>
            {wallet && (
              <div className="flex items-center gap-2 border border-[rgba(245,176,76,0.35)] bg-ink-900/80 backdrop-blur px-3 py-1.5 w-fit">
                <span className="w-1.5 h-1.5 rounded-full bg-amber pulse-ring" />
                <span className="font-mono text-[10px] tracking-[0.14em] text-mist">
                  BLIND CREDENTIAL <span className="text-amber">LINKED</span>
                </span>
              </div>
            )}
          </div>

          {/* bottom-center chain ticker */}
          {head && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 max-w-[94%]">
              <div
                key={head.index}
                className="ticker-in flex items-center gap-3 border border-[rgba(245,176,76,0.35)] bg-ink-900/85 backdrop-blur px-4 py-2.5"
              >
                <span className="font-display text-lg font-bold text-ember leading-none whitespace-nowrap">
                  #{head.index}
                </span>
                <span className="font-mono text-[10px] text-dim leading-tight hidden sm:block">
                  {shortHash(head.hash, 10, 8)}
                  <br />
                  {head.txs.length} tx · nonce {head.nonce} · {clockTime(head.timestamp)} ({timeAgo(head.timestamp)})
                </span>
                <button
                  onClick={() => selectBlock(head.index)}
                  className="shrink-0 px-3 py-1.5 border border-amber/60 text-amber font-mono text-[10px] tracking-[0.14em] hover:bg-[rgba(245,176,76,0.12)] transition-colors cursor-pointer"
                >
                  INSPECT
                </button>
              </div>
            </div>
          )}

          {/* bottom-right legend */}
          <div className="absolute bottom-3 right-3 z-10 hidden sm:block pointer-events-none">
            <div className="border border-line bg-ink-900/80 backdrop-blur px-3 py-2.5 space-y-1.5">
              {[
                ["#f5b04c", "sealed block — click to inspect"],
                ["#39e2cf", "consensus energy link"],
                ["#ffd27f", "ballot particle → mempool"],
              ].map(([c, label]) => (
                <div key={label} className="flex items-center gap-2">
                  <span className="w-2 h-2 shrink-0" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />
                  <span className="font-mono text-[9px] text-dim">{label}</span>
                </div>
              ))}
              <div className="pt-1 border-t border-line font-mono text-[9px] text-dim">
                drag orbit · scroll zoom · click block
              </div>
            </div>
          </div>

          {/* inspector drawer (slides over the viewport) */}
          <BlockInspectorDrawer />
        </main>

        {/* ---------------- sidebar ---------------- */}
        <aside className="order-2 md:order-1 md:w-[380px] xl:w-[404px] shrink-0 border-t md:border-t-0 md:border-r border-line flex flex-col min-h-0 flex-1 md:flex-none ambient-bg">
          {/* tabs */}
          <div className="flex shrink-0 border-b border-line">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`relative flex-1 flex items-center justify-center gap-1.5 py-3 font-display text-[10.5px] font-bold tracking-[0.08em] transition-colors cursor-pointer ${
                    active ? "text-amber" : "text-dim hover:text-mist"
                  }`}
                >
                  <Icon size={13} />
                  <span className="hidden min-[420px]:inline">{t.label.toUpperCase()}</span>
                  {t.id === "receipt" && receipt && (
                    <span className="absolute top-2 right-[18%] w-1.5 h-1.5 rounded-full bg-amber pulse-dot" />
                  )}
                  {active && (
                    <motion.span
                      layoutId="tab-underline"
                      className="absolute bottom-0 left-3 right-3 h-[2px] bg-amber"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* tab content */}
          <div className="flex-1 overflow-y-auto scroll-slim min-h-0 p-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {activeTab === "ballot" && <BallotPanel />}
                {activeTab === "receipt" && <ReceiptPanel />}
                {activeTab === "audit" && <AuditPanel />}
                {activeTab === "contract" && <ContractPanel />}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* live ledger stream */}
          <div className="h-44 sm:h-52 shrink-0 border-t border-line bg-ink-900/60">
            <LedgerFeed compact />
          </div>
        </aside>
      </div>
    </div>
  );
}
