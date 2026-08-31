/* Personal cryptographic receipt — downloadable JSON plus an
   independent, client-side verification routine. */

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  Download,
  FileJson,
  Loader2,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { hashBlock } from "../lib/chain";
import { applyProof, sha256, shortHash } from "../lib/crypto";
import { useChainStore } from "../store/chainStore";
import { CopyChip } from "./ui";

type StepStatus = "idle" | "run" | "ok" | "fail";
interface Step {
  label: string;
  status: StepStatus;
  detail?: string;
}

const INITIAL_STEPS: Step[] = [
  { label: "Recompute commitment · sha256(address ∥ candidate ∥ salt)", status: "idle" },
  { label: "Locate sealing block & header", status: "idle" },
  { label: "Re-hash block header → compare block hash", status: "idle" },
  { label: "Walk merkle audit path → compare merkle root", status: "idle" },
];

export default function ReceiptPanel() {
  const receipt = useChainStore((s) => s.receipt);
  const chain = useChainStore((s) => s.chain);
  const selectBlock = useChainStore((s) => s.selectBlock);
  const [steps, setSteps] = useState<Step[]>(INITIAL_STEPS);
  const [verifying, setVerifying] = useState(false);
  const [verdict, setVerdict] = useState<"none" | "pass" | "fail">("none");

  const patch = (i: number, p: Partial<Step>) =>
    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, ...p } : s)));

  const verify = async () => {
    if (!receipt || verifying) return;
    setVerifying(true);
    setVerdict("none");
    setSteps(INITIAL_STEPS);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let pass = true;

    // 1 — commitment
    patch(0, { status: "run" });
    await wait(420);
    const recomputed = await sha256(`${receipt.address}|${receipt.candidateId}|${receipt.salt}`);
    const okCommit = recomputed === receipt.commitment;
    patch(0, { status: okCommit ? "ok" : "fail", detail: shortHash(recomputed, 10, 8) });
    pass = pass && okCommit;

    // 2 — block exists
    patch(1, { status: "run" });
    await wait(380);
    const block =
      receipt.blockIndex != null ? chain.find((b) => b.index === receipt.blockIndex) : undefined;
    const okBlock = !!block && block.txs.some((t) => t.hash === receipt.txHash);
    patch(1, {
      status: okBlock ? "ok" : "fail",
      detail: block ? `block #${block.index} · tx present` : "not yet sealed — retry once mined",
    });
    pass = pass && okBlock;

    // 3 — header re-hash
    patch(2, { status: "run" });
    await wait(380);
    let okHeader = false;
    if (block) {
      const h = await hashBlock(block.index, block.timestamp, block.prevHash, block.merkleRoot, block.nonce);
      okHeader = h === block.hash;
      patch(2, { status: okHeader ? "ok" : "fail", detail: shortHash(h, 10, 8) });
    } else patch(2, { status: "fail", detail: "skipped — no block" });
    pass = pass && okHeader;

    // 4 — merkle path
    patch(3, { status: "run" });
    await wait(420);
    let okMerkle = false;
    if (block && receipt.merkleProof) {
      const root = await applyProof(receipt.txHash, receipt.merkleProof);
      okMerkle = root === block.merkleRoot && root === (receipt.merkleRoot ?? root);
      patch(3, {
        status: okMerkle ? "ok" : "fail",
        detail: `${receipt.merkleProof.length}-step path → ${shortHash(root, 10, 8)}`,
      });
    } else patch(3, { status: "fail", detail: "no audit path available yet" });
    pass = pass && okMerkle;

    setVerdict(pass ? "pass" : "fail");
    setVerifying(false);
  };

  const download = () => {
    if (!receipt) return;
    const payload = {
      network: "VoteChain Testnet",
      proposal: "VCIP-007",
      receipt: {
        txHash: receipt.txHash,
        voterCommitment: receipt.commitment,
        candidateId: receipt.candidateId,
        salt: receipt.salt,
        gasUsed: receipt.gasUsed,
        castAt: new Date(receipt.castAt).toISOString(),
        sealedIn: receipt.blockIndex ?? null,
        merkleRoot: receipt.merkleRoot ?? null,
        merkleProof: receipt.merkleProof ?? [],
      },
      verify: "sha256(address|candidateId|salt) === voterCommitment",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `votechain-receipt-${shortHash(receipt.txHash, 6, 4).replace("…", "")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!receipt) {
    return (
      <div className="panel p-8 text-center">
        <LockKeyhole size={22} className="mx-auto text-dim" />
        <h3 className="font-display text-[14px] font-bold text-mist mt-3">No receipt issued yet</h3>
        <p className="text-[11.5px] text-dim leading-relaxed mt-1.5 max-w-[260px] mx-auto">
          Cast a ballot on the Ballot tab — your personal cryptographic receipt,
          merkle audit path and verification suite will materialise here.
        </p>
      </div>
    );
  }

  const sealed = receipt.blockIndex != null;

  return (
    <div className="space-y-4">
      {/* status */}
      <div
        className={`panel p-4 ${sealed ? "border-[rgba(245,176,76,0.45)]" : ""}`}
        style={sealed ? { boxShadow: "0 0 28px -12px rgba(245,176,76,0.4)" } : undefined}
      >
        <div className="flex items-center gap-2">
          <FileJson size={15} className={sealed ? "text-amber" : "text-teal"} />
          <span className={`font-mono text-[11px] tracking-[0.16em] ${sealed ? "text-amber" : "text-teal"}`}>
            {sealed ? `RECEIPT SEALED IN BLOCK #${receipt.blockIndex}` : "RECEIPT ISSUED · AWAITING SEAL"}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 mt-3">
          {[
            ["tx hash", receipt.txHash],
            ["voter commitment", receipt.commitment],
            ["private salt", receipt.salt],
            ["candidate", receipt.candidateId],
            ["wallet", receipt.address],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 min-w-0">
              <span className="mono-label shrink-0">{k}</span>
              <CopyChip value={v} head={10} tail={6} className="truncate" />
            </div>
          ))}
          <div className="flex items-center justify-between gap-3">
            <span className="mono-label">merkle root</span>
            {receipt.merkleRoot ? (
              <CopyChip value={receipt.merkleRoot} head={10} tail={6} />
            ) : (
              <span className="font-mono text-[10px] text-dim">pending…</span>
            )}
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button
            onClick={download}
            className="flex-1 py-2 border border-[rgba(57,226,207,0.45)] text-teal font-mono text-[11px] tracking-[0.1em] hover:bg-[rgba(57,226,207,0.08)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download size={13} /> DOWNLOAD JSON
          </button>
          {sealed && (
            <button
              onClick={() => selectBlock(receipt.blockIndex!)}
              className="flex-1 py-2 border border-[rgba(245,176,76,0.45)] text-amber font-mono text-[11px] tracking-[0.1em] hover:bg-[rgba(245,176,76,0.08)] transition-colors cursor-pointer"
            >
              VIEW IN 3D LEDGER
            </button>
          )}
        </div>
      </div>

      {/* verification suite */}
      <div className="panel p-4">
        <div className="flex items-center justify-between">
          <h3 className="mono-label">Independent verification suite</h3>
          <span className="font-mono text-[9px] text-dim">web crypto · sha-256</span>
        </div>
        <div className="space-y-2 mt-3">
          {steps.map((s, i) => (
            <div key={i} className="flex items-start gap-2.5 border border-line bg-ink-900/60 px-3 py-2.5">
              <span className="mt-0.5 shrink-0">
                {s.status === "idle" && <span className="block w-3 h-3 rounded-full border border-line-bright" />}
                {s.status === "run" && <Loader2 size={12} className="animate-spin text-teal" />}
                {s.status === "ok" && <BadgeCheck size={13} className="text-teal" />}
                {s.status === "fail" && <span className="block w-3 h-3 rounded-full bg-coral mt-0.5" />}
              </span>
              <div className="min-w-0">
                <div className="text-[11px] text-mist leading-snug">{s.label}</div>
                {s.detail && (
                  <div className={`font-mono text-[10px] mt-0.5 ${s.status === "fail" ? "text-coral" : "text-dim"}`}>
                    {s.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <button
          onClick={() => void verify()}
          disabled={verifying}
          className="mt-3.5 w-full py-2.5 bg-ink-700 border border-line-bright text-fog font-display text-[11px] font-bold tracking-[0.1em] hover:bg-ink-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <ShieldCheck size={14} className="text-teal" />
          {verifying ? "VERIFYING ON-DEVICE…" : "RUN FULL VERIFICATION"}
        </button>
        <AnimatePresence>
          {verdict !== "none" && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`mt-3 px-3 py-2.5 font-mono text-[11px] tracking-[0.1em] border ${
                verdict === "pass"
                  ? "border-[rgba(57,226,207,0.4)] bg-[rgba(57,226,207,0.08)] text-teal"
                  : "border-[rgba(255,111,97,0.4)] bg-[rgba(255,111,97,0.08)] text-coral"
              }`}
            >
              {verdict === "pass"
                ? "✓ RECEIPT AUTHENTIC — your ballot is provably inside the merkle root"
                : "✗ VERIFICATION INCOMPLETE — seal pending or path unavailable"}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* raw json */}
      <div className="panel p-4">
        <h3 className="mono-label mb-2">Raw receipt payload</h3>
        <pre className="font-mono text-[10px] leading-relaxed text-steel bg-ink-950 border border-line p-3 overflow-x-auto scroll-slim max-h-52 overflow-y-auto">
          {JSON.stringify(
            {
              txHash: receipt.txHash,
              commitment: receipt.commitment,
              candidateId: receipt.candidateId,
              salt: receipt.salt,
              gasUsed: receipt.gasUsed,
              sealedIn: receipt.blockIndex ?? null,
              merkleRoot: receipt.merkleRoot ?? null,
              proof: (receipt.merkleProof ?? []).map((p) => `${p.side}:${shortHash(p.hash, 8, 6)}`),
            },
            null,
            2
          )}
        </pre>
      </div>
    </div>
  );
}
