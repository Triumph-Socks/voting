import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, LogOut, ShieldCheck, X } from "lucide-react";
import { CONTRACT_ADDRESS, VALIDATORS } from "../lib/chain";
import { shortHash } from "../lib/crypto";
import { useChainStore } from "../store/chainStore";
import { CopyChip } from "./ui";

function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" className="shrink-0">
      <path d="M16 2 29 9.5v15L16 32 3 24.5v-15z" stroke="#f5b04c" strokeWidth="1.8" fill="rgba(245,176,76,0.06)" />
      <path d="M16 2v15m0 0 13-7.5M16 17 3 9.5m13 7.5v15" stroke="#39e2cf" strokeWidth="1.1" opacity="0.8" />
      <circle cx="16" cy="17" r="2.4" fill="#ffd27f" />
    </svg>
  );
}

const PROVIDERS = [
  { id: "MetaMask", note: "browser extension", hue: "#f5b04c" },
  { id: "WalletConnect", note: "qr relay", hue: "#39e2cf" },
  { id: "VoteChain Pass", note: "simulated local key", hue: "#ff9d92" },
];

function WalletModal() {
  const open = useChainStore((s) => s.walletModalOpen);
  const close = useChainStore((s) => s.closeWalletModal);
  const connectWallet = useChainStore((s) => s.connectWallet);
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-ink-950/80 backdrop-blur-sm grid place-items-center p-4"
          onClick={() => !busy && close()}
        >
          <motion.div
            initial={{ scale: 0.94, y: 14, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="panel w-full max-w-sm p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="mono-label">link wallet</div>
                <h3 className="font-display text-lg font-bold text-fog mt-1">Choose a provider</h3>
              </div>
              <button onClick={close} disabled={!!busy} className="p-2 border border-line text-mist hover:text-fog transition-colors disabled:opacity-40 cursor-pointer" aria-label="Close">
                <X size={14} />
              </button>
            </div>
            <div className="space-y-2 mt-4">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  disabled={busy != null}
                  onClick={async () => {
                    setBusy(p.id);
                    await connectWallet(p.id);
                    setBusy(null);
                  }}
                  className="w-full flex items-center gap-3 border border-line hover:border-line-bright bg-ink-900/70 px-3.5 py-3 transition-all hover:-translate-y-px disabled:opacity-60 cursor-pointer group"
                >
                  <span className="w-8 h-8 grid place-items-center border" style={{ borderColor: p.hue + "55", background: p.hue + "12" }}>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <rect x="2" y="4" width="12" height="9" rx="1.5" stroke={p.hue} strokeWidth="1.4" />
                      <path d="M10 4V3a2 2 0 0 0-4 0v1" stroke={p.hue} strokeWidth="1.4" />
                      <circle cx="8" cy="8.6" r="1.3" fill={p.hue} />
                    </svg>
                  </span>
                  <span className="text-left flex-1">
                    <span className="block text-[13px] font-semibold text-fog">{p.id}</span>
                    <span className="block font-mono text-[9.5px] text-dim">{p.note}</span>
                  </span>
                  {busy === p.id ? (
                    <Loader2 size={14} className="animate-spin text-teal" />
                  ) : (
                    <span className="font-mono text-[9px] text-dim group-hover:text-teal transition-colors">LINK →</span>
                  )}
                </button>
              ))}
            </div>
            <p className="mt-3.5 font-mono text-[9.5px] text-dim leading-relaxed">
              Demo environment — wallets are simulated in-browser. A blind voting
              credential is derived on link; no keys leave your device.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function HeaderBar() {
  const head = useChainStore((s) => Math.max(0, s.chain.length - 1));
  const stats = useChainStore((s) => s.stats);
  const integrity = useChainStore((s) => s.integrity);
  const wallet = useChainStore((s) => s.wallet);
  const openWalletModal = useChainStore((s) => s.openWalletModal);
  const disconnectWallet = useChainStore((s) => s.disconnectWallet);

  return (
    <header className="h-14 shrink-0 border-b border-line ambient-bg flex items-center gap-3 px-3 sm:px-4 relative z-30">
      <div className="flex items-center gap-2.5 min-w-0">
        <Logo />
        <div className="leading-none min-w-0">
          <div className="font-display font-extrabold text-[15px] text-fog tracking-tight whitespace-nowrap">
            VOTECHAIN<span className="text-amber align-super text-[10px] ml-0.5">3D</span>
          </div>
          <div className="mono-label mt-1 hidden sm:block !text-[8.5px]">cryptographic voting ledger</div>
        </div>
      </div>

      {/* network strip */}
      <div className="hidden lg:flex items-center gap-2 mx-auto">
        <div className="flex items-center gap-2 border border-line bg-ink-900/70 px-3 py-1.5">
          <span className="mono-label !text-[8.5px]">height</span>
          <span className="font-display text-[13px] font-bold text-ember leading-none">#{head}</span>
        </div>
        <div className="flex items-center gap-2 border border-line bg-ink-900/70 px-3 py-1.5">
          <span className="mono-label !text-[8.5px]">hashrate</span>
          <span className="font-mono text-[11px] text-fog">{stats.hashRate.toFixed(1)} MH/s</span>
        </div>
        <div className="flex items-center gap-2 border border-line bg-ink-900/70 px-3 py-1.5">
          <span className="mono-label !text-[8.5px]">block</span>
          <span className="font-mono text-[11px] text-fog">{stats.avgBlockTime.toFixed(1)}s</span>
        </div>
        <div className="flex items-center gap-2 border border-line bg-ink-900/70 px-3 py-1.5">
          <span className="mono-label !text-[8.5px]">validators</span>
          <span className="flex gap-1">
            {VALIDATORS.map((v, i) => (
              <span
                key={v.id}
                className={`w-1.5 h-1.5 rounded-full ${
                  (stats.validatorStatus[i] ?? "active") === "active" ? "bg-teal" : "bg-amber pulse-dot"
                }`}
                title={`${v.name} · ${stats.validatorStatus[i] ?? "active"}`}
              />
            ))}
          </span>
        </div>
        <div
          className={`flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[9.5px] tracking-[0.14em] ${
            integrity === "verified"
              ? "border-[rgba(57,226,207,0.4)] text-teal"
              : "border-[rgba(245,176,76,0.4)] text-amber"
          }`}
        >
          <ShieldCheck size={12} />
          {integrity === "verified" ? "INTEGRITY ✓" : "SEALING…"}
        </div>
      </div>

      <div className="flex items-center gap-2 ml-auto lg:ml-0">
        <div className="hidden md:block">
          <CopyChip value={CONTRACT_ADDRESS} head={6} tail={4} />
        </div>
        {wallet ? (
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-2 border border-[rgba(245,176,76,0.4)] bg-[rgba(245,176,76,0.07)] px-3 py-1.5">
              <span className="w-2 h-2 rounded-full pulse-ring" style={{ background: "#f5b04c" }} />
              <span className="font-mono text-[11px] text-fog">{shortHash(wallet.address, 6, 4)}</span>
              <span className="font-mono text-[10px] text-dim hidden sm:inline">{wallet.balance.toFixed(4)} VTC</span>
            </div>
            <button
              onClick={disconnectWallet}
              title="Disconnect wallet"
              className="p-2 border border-line text-mist hover:text-coral hover:border-[rgba(255,111,97,0.4)] transition-colors cursor-pointer"
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          <button
            onClick={openWalletModal}
            className="px-3.5 py-2 bg-amber text-ink-950 font-display text-[11px] font-bold tracking-wide hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
          >
            CONNECT
          </button>
        )}
      </div>

      <WalletModal />
    </header>
  );
}
