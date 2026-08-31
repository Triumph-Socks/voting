import { useMemo } from "react";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  ChevronRight,
  Fuel,
  Loader2,
  Lock,
  Send,
  Vote,
  Wallet,
} from "lucide-react";
import { CANDIDATES, PROPOSAL, candidateById } from "../lib/chain";
import {
  pendingVotes,
  tallyVotes,
  useChainStore,
} from "../store/chainStore";
import { CopyChip, Sigil } from "./ui";

export default function BallotPanel() {
  const wallet = useChainStore((s) => s.wallet);
  const receipt = useChainStore((s) => s.receipt);
  const selectedCandidate = useChainStore((s) => s.selectedCandidate);
  const casting = useChainStore((s) => s.casting);
  const castVote = useChainStore((s) => s.castVote);
  const selectCandidate = useChainStore((s) => s.selectCandidate);
  const openWalletModal = useChainStore((s) => s.openWalletModal);
  const chain = useChainStore((s) => s.chain);
  const mempool = useChainStore((s) => s.mempool);
  const selectBlock = useChainStore((s) => s.selectBlock);
  const proposalDraft = useChainStore((s) => s.proposalDraft);
  const setProposalDraft = useChainStore((s) => s.setProposalDraft);
  const submitProposal = useChainStore((s) => s.submitProposal);

  const tally = useMemo(() => tallyVotes(chain), [chain]);
  const total = tally.forge + tally.meridian + tally.abstain;
  const pending = pendingVotes(mempool);
  const head = Math.max(0, chain.length - 1);
  const blocksLeft = Math.max(0, PROPOSAL.endsAtBlock - head);
  const cand = selectedCandidate ? candidateById(selectedCandidate) : null;
  const estGas = selectedCandidate ? 21000 + selectedCandidate.length * 137 : 0;
  const hasVoted = receipt != null;

  return (
    <div className="space-y-4">
      {/* proposal header */}
      <div className="panel p-4 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-70" style={{ background: "radial-gradient(360px 140px at 100% 0%, rgba(245,176,76,0.1), transparent 65%)" }} />
        <div className="flex items-center gap-2 relative">
          <span className="font-mono text-[10px] tracking-[0.2em] text-amber border border-[rgba(245,176,76,0.4)] bg-[rgba(245,176,76,0.08)] px-2 py-0.5">
            {PROPOSAL.code} · LIVE
          </span>
          <span className="ml-auto font-mono text-[10px] text-dim">
            closes in <span className="text-fog">{blocksLeft}</span> blocks
          </span>
        </div>
        <h2 className="font-display text-[17px] font-bold text-fog leading-snug mt-2.5 relative">
          {PROPOSAL.title}
        </h2>
        <p className="text-[12px] text-mist leading-relaxed mt-1.5 relative">{PROPOSAL.summary}</p>
        <div className="flex gap-4 mt-3 font-mono text-[10px] text-dim relative">
          <span>
            sealed ballots <span className="text-ember text-[13px] font-semibold">{total}</span>
          </span>
          <span>
            pending <span className="text-teal text-[13px] font-semibold">{pending}</span>
          </span>
          <span>
            quorum <span className="text-fog text-[13px] font-semibold">{PROPOSAL.quorum}%</span>
          </span>
        </div>
      </div>

      {/* live tally */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="mono-label">Live tally · sealed blocks only</h3>
          <span className="w-1.5 h-1.5 rounded-full bg-teal pulse-dot" />
        </div>
        <div className="space-y-2">
          {CANDIDATES.map((c) => {
            const count = tally[c.id];
            const pct = total === 0 ? 0 : Math.round((count / total) * 100);
            const isSel = selectedCandidate === c.id;
            const disabled = hasVoted || casting;
            return (
              <button
                key={c.id}
                disabled={disabled}
                onClick={() => selectCandidate(c.id)}
                className={`w-full text-left panel p-3 transition-all cursor-pointer group ${
                  disabled ? "cursor-default" : "hover:border-line-bright hover:-translate-y-px"
                }`}
                style={
                  isSel
                    ? { borderColor: c.color, boxShadow: `0 0 26px -10px ${c.color}66` }
                    : undefined
                }
              >
                <div className="flex items-center gap-3">
                  <span
                    className="shrink-0 w-8 h-8 grid place-items-center border transition-colors"
                    style={{
                      borderColor: isSel ? c.color : "#16283a",
                      background: isSel ? `${c.color}14` : "rgba(13,23,34,0.6)",
                    }}
                  >
                    <Sigil kind={c.sigil} color={isSel ? c.color : "#5f7890"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[13px] text-fog">{c.name}</span>
                      {isSel && !hasVoted && (
                        <span className="font-mono text-[9px] tracking-[0.18em]" style={{ color: c.color }}>
                          SELECTED
                        </span>
                      )}
                      {hasVoted && receipt?.candidateId === c.id && (
                        <BadgeCheck size={14} className="text-amber" />
                      )}
                    </div>
                    <div className="text-[11px] text-dim leading-snug mt-0.5">{c.tagline}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-lg font-bold leading-none" style={{ color: c.color }}>
                      {pct}%
                    </div>
                    <div className="font-mono text-[10px] text-dim mt-1">{count} votes</div>
                  </div>
                </div>
                <div className="h-1 bg-ink-700 mt-2.5 overflow-hidden">
                  <motion.div
                    className="h-full"
                    style={{ background: c.color }}
                    animate={{ width: `${total === 0 ? 0 : (count / total) * 100}%` }}
                    transition={{ type: "spring", stiffness: 90, damping: 20 }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* cast / status */}
      {!wallet ? (
        <div className="panel p-4 text-center">
          <Wallet size={20} className="mx-auto text-teal" />
          <p className="text-[12px] text-mist mt-2 leading-relaxed">
            Link a wallet to receive a blind voting credential.
            <br />
            <span className="text-dim font-mono text-[10px]">simulated web3 provider — no real funds</span>
          </p>
          <button
            onClick={openWalletModal}
            className="mt-3 w-full py-2.5 bg-teal text-ink-950 font-display text-[12px] font-bold tracking-wide hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer"
          >
            CONNECT WALLET
          </button>
        </div>
      ) : hasVoted && receipt ? (
        <div className="panel p-4 border-[rgba(245,176,76,0.45)]" style={{ boxShadow: "0 0 30px -12px rgba(245,176,76,0.4)" }}>
          <div className="flex items-center gap-2 text-amber font-mono text-[11px] tracking-[0.14em]">
            <BadgeCheck size={15} /> BALLOT SEALED & BROADCAST
          </div>
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 font-mono text-[10px] text-dim">
              commitment <CopyChip value={receipt.commitment} head={10} tail={6} />
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] text-dim">
              tx hash <CopyChip value={receipt.txHash} head={10} tail={6} />
            </div>
          </div>
          {receipt.blockIndex != null ? (
            <button
              onClick={() => selectBlock(receipt.blockIndex!)}
              className="mt-3 w-full py-2 border border-[rgba(245,176,76,0.5)] text-amber font-mono text-[11px] tracking-[0.12em] hover:bg-[rgba(245,176,76,0.1)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Vote size={13} /> INSPECT BLOCK #{receipt.blockIndex} IN 3D <ChevronRight size={13} />
            </button>
          ) : (
            <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-mist sheen px-3 py-2 border border-line">
              <Loader2 size={13} className="animate-spin text-teal" />
              waiting for the next sealed block…
            </div>
          )}
        </div>
      ) : (
        <div className="panel p-4">
          <div className="flex items-center justify-between font-mono text-[10px] text-dim">
            <span className="flex items-center gap-1.5"><Fuel size={12} className="text-amber" /> gas estimate</span>
            <span>
              {estGas > 0 ? `${estGas.toLocaleString()} units · ≈ ${(estGas * 2e-8).toFixed(5)} VTC` : "select an option"}
            </span>
          </div>
          <button
            disabled={!selectedCandidate || casting}
            onClick={() => void castVote()}
            className="mt-3 w-full py-3 bg-amber text-ink-950 font-display text-[13px] font-bold tracking-wide disabled:opacity-35 disabled:cursor-not-allowed hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {casting ? (
              <>
                <Loader2 size={15} className="animate-spin" /> SEALING BALLOT…
              </>
            ) : (
              <>
                <Lock size={14} /> CAST BLIND BALLOT{cand ? ` — ${cand.name.toUpperCase()}` : ""}
              </>
            )}
          </button>
          <p className="mt-2 text-[10px] font-mono text-dim leading-relaxed">
            Your vote is hashed into a commitment with a private salt — the ledger
            records the ballot, never your address. One credential, one ballot.
          </p>
        </div>
      )}

      {/* draft proposal */}
      <div className="panel p-4">
        <h3 className="mono-label mb-2.5">Propose to the ledger</h3>
        <div className="flex gap-2">
          <input
            value={proposalDraft}
            onChange={(e) => setProposalDraft(e.target.value)}
            placeholder="e.g. Fund a public ballot-audit node…"
            disabled={!wallet}
            className="flex-1 min-w-0 bg-ink-900 border border-line focus:border-line-bright outline-none px-3 py-2 text-[12px] text-fog placeholder:text-dim font-mono disabled:opacity-40 transition-colors"
          />
          <button
            disabled={!wallet || proposalDraft.trim().length < 4}
            onClick={() => void submitProposal()}
            className="shrink-0 px-3.5 border border-[rgba(255,111,97,0.45)] text-coral font-mono text-[11px] tracking-[0.1em] hover:bg-[rgba(255,111,97,0.1)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Send size={12} /> QUEUE
          </button>
        </div>
        <p className="mt-2 font-mono text-[10px] text-dim">
          proposal tx · 53,210 gas · sealed into a future block{!wallet && " · wallet required"}
        </p>
      </div>
    </div>
  );
}
