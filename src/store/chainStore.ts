/* ------------------------------------------------------------------ */
/*  VoteChain 3D — ledger engine (TypeScript EVM emulator)            */
/*  Mirrors VotingLedger.sol: blind commitments, mempool, PoW seal,   */
/*  merkle construction, round-robin validators, event emission.      */
/* ------------------------------------------------------------------ */

import { create } from "zustand";
import {
  type Block,
  type CandidateId,
  type EventKind,
  type LedgerEvent,
  type Tx,
  type V3,
  CANDIDATES,
  PROPOSAL,
  candidateById,
  hashBlock,
  makeGenesisBlock,
  makeProposalTx,
  makeVoteTx,
  mempoolPosition,
  sealBlock,
  voterNodePosition,
} from "../lib/chain";
import { merkleProof, randomHex, sha256, shortHash } from "../lib/crypto";
import type { MerkleStep } from "../lib/crypto";

export type TabId = "ballot" | "receipt" | "audit" | "contract";

export interface WalletInfo {
  address: string;
  provider: string;
  balance: number;
}

export interface Receipt {
  txHash: string;
  address: string;
  candidateId: CandidateId;
  candidateName: string;
  salt: string;
  commitment: string;
  gasUsed: number;
  castAt: number;
  blockIndex?: number;
  merkleRoot?: string;
  merkleProof?: MerkleStep[];
  minedAt?: number;
}

export interface Flight {
  id: number;
  from: V3;
  to: V3;
  t0: number;
  dur: number;
}

export interface NetStats {
  hashRate: number;
  peers: number;
  avgBlockTime: number;
  validatorStatus: ("active" | "syncing")[];
}

interface ChainState {
  booted: boolean;
  chain: Block[];
  mempool: Tx[];
  events: LedgerEvent[];
  wallet: WalletInfo | null;
  walletModalOpen: boolean;
  activeTab: TabId;
  selectedCandidate: CandidateId | null;
  casting: boolean;
  receipt: Receipt | null;
  selectedBlockIndex: number | null;
  flights: Flight[];
  lastMined: { index: number; id: number } | null;
  integrity: "verified" | "verifying" | "genesis";
  stats: NetStats;
  proposalDraft: string;

  boot: () => Promise<void>;
  openWalletModal: () => void;
  closeWalletModal: () => void;
  connectWallet: (provider: string) => Promise<void>;
  disconnectWallet: () => void;
  setTab: (t: TabId) => void;
  selectCandidate: (c: CandidateId) => void;
  castVote: () => Promise<void>;
  submitProposal: () => Promise<void>;
  setProposalDraft: (s: string) => void;
  selectBlock: (i: number | null) => void;
  removeFlight: (id: number) => void;
  tickStats: () => void;
  mineIfPending: () => Promise<void>;
  ambientActivity: () => Promise<void>;
}

/* ---------------- module-scope engine guards ---------------- */
let engineStarted = false;
let miningBusy = false;
let eventSeq = 1;
let flightSeq = 1;

const FAKE_VOTERS = [
  "0x7a3f…9c2e", "0xb1d4…44aa", "0x09ef…71b3", "0xc8a2…0f5d",
  "0x51d0…e6c7", "0x3f98…a210", "0x8e6b…3d49", "0xd40c…97e1",
];

function ev(
  kind: EventKind,
  message: string,
  level: LedgerEvent["level"] = "info",
  extra?: Partial<LedgerEvent>
): LedgerEvent {
  return { id: eventSeq++, at: Date.now(), kind, message, level, ...extra };
}

const pickWeighted = (): CandidateId => {
  const r = Math.random();
  if (r < 0.44) return "forge";
  if (r < 0.84) return "meridian";
  return "abstain";
};

export const useChainStore = create<ChainState>((set, get) => ({
  booted: false,
  chain: [],
  mempool: [],
  events: [],
  wallet: null,
  walletModalOpen: false,
  activeTab: "ballot",
  selectedCandidate: null,
  casting: false,
  receipt: null,
  selectedBlockIndex: null,
  flights: [],
  lastMined: null,
  integrity: "genesis",
  proposalDraft: "",
  stats: {
    hashRate: 41.7,
    peers: 128,
    avgBlockTime: 5.0,
    validatorStatus: ["active", "active", "active", "active", "active"],
  },

  /* ------------------------------------------------ boot ------- */
  boot: async () => {
    if (engineStarted) return;
    engineStarted = true;

    const genesis = await makeGenesisBlock();
    set({
      chain: [genesis],
      booted: true,
      events: [
        ev("Genesis", `Genesis sealed · ${shortHash(genesis.hash, 10, 8)}`, "ok", { blockIndex: 0 }),
        ev("Network", "5 validators online · PoA round-robin · difficulty 0x00", "info"),
        ev(
          "ProposalCreated",
          `${PROPOSAL.code} · “${PROPOSAL.title}” — ballot open until block #${PROPOSAL.endsAtBlock}`,
          "info"
        ),
      ],
    });

    setInterval(() => void get().mineIfPending(), 5000);
    setInterval(() => void get().ambientActivity(), 4100);
    setInterval(() => get().tickStats(), 2400);

    // seed a little traffic so the chain is alive on arrival
    setTimeout(() => void get().ambientActivity(), 900);
    setTimeout(() => void get().ambientActivity(), 2100);
  },

  /* --------------------------------------------- wallet ------- */
  openWalletModal: () => set({ walletModalOpen: true }),
  closeWalletModal: () => set({ walletModalOpen: false }),

  connectWallet: async (provider: string) => {
    await new Promise((r) => setTimeout(r, 850));
    const address = `0x${randomHex(20)}`;
    set((s) => ({
      wallet: { address, provider, balance: 12.5 },
      walletModalOpen: false,
      events: [
        ev(
          "WalletConnected",
          `${provider} linked · ${shortHash(address, 6, 4)} · blind credential issued`,
          "ok"
        ),
        ...s.events,
      ].slice(0, 90),
    }));
  },

  disconnectWallet: () => set({ wallet: null, receipt: null, selectedCandidate: null }),

  /* ------------------------------------------------- ui ------- */
  setTab: (t) => set({ activeTab: t }),
  selectCandidate: (c) => set({ selectedCandidate: c }),
  setProposalDraft: (s) => set({ proposalDraft: s }),
  selectBlock: (i) => set({ selectedBlockIndex: i }),
  removeFlight: (id) => set((s) => ({ flights: s.flights.filter((f) => f.id !== id) })),

  /* --------------------------------------------- voting ------- */
  castVote: async () => {
    const { wallet, receipt, casting, selectedCandidate, chain, mempool } = get();
    if (!wallet || receipt || casting || !selectedCandidate) return;
    set({ casting: true });

    const salt = randomHex(16);
    const commitment = await sha256(`${wallet.address}|${selectedCandidate}|${salt}`);
    const cand = candidateById(selectedCandidate);
    const tx = await makeVoteTx(
      commitment,
      selectedCandidate,
      salt,
      `Blind ballot for ${cand.name}`
    );

    const head = chain.length - 1;
    const flight: Flight = {
      id: flightSeq++,
      from: voterNodePosition(head),
      to: mempoolPosition(head),
      t0: performance.now(),
      dur: 1700,
    };

    set((s) => ({
      mempool: [tx, ...mempool],
      flights: [...s.flights, flight].slice(-14),
      casting: false,
      wallet: s.wallet ? { ...s.wallet, balance: s.wallet.balance - tx.gasUsed * 2e-8 } : null,
      receipt: {
        txHash: tx.hash,
        address: wallet.address,
        candidateId: selectedCandidate,
        candidateName: cand.name,
        salt,
        commitment,
        gasUsed: tx.gasUsed,
        castAt: Date.now(),
      },
      events: [
        ev("VoteCast", `Ballot sealed → ${shortHash(commitment, 10, 6)} · tx ${shortHash(tx.hash)}`, "ok", { txHash: tx.hash }),
        ...s.events,
      ].slice(0, 90),
    }));
  },

  submitProposal: async () => {
    const { wallet, proposalDraft, mempool, chain } = get();
    const title = proposalDraft.trim();
    if (!wallet || title.length < 4) return;

    const tx = await makeProposalTx(title, wallet.address);
    const nextCode = `VCIP-${String(
      8 + chain.flatMap((b) => b.txs).filter((t) => t.type === "PROPOSAL").length
    ).padStart(3, "0")}`;

    set((s) => ({
      mempool: [tx, ...mempool],
      proposalDraft: "",
      wallet: s.wallet ? { ...s.wallet, balance: s.wallet.balance - 0.0021 } : null,
      events: [
        ev("ProposalCreated", `${nextCode} · “${title}” queued for the next sealed block`, "info", { txHash: tx.hash }),
        ...s.events,
      ].slice(0, 90),
    }));
  },

  /* --------------------------------------------- mining ------- */
  mineIfPending: async () => {
    const { mempool, chain } = get();
    if (miningBusy || mempool.length === 0 || chain.length === 0) return;
    miningBusy = true;
    try {
      const batch = mempool.slice(0, 6);
      const prev = chain[chain.length - 1];
      const block = await sealBlock(prev.index + 1, prev.hash, batch);
      const leaves = batch.map((t) => t.hash);

      // attach merkle audit path to the voter's receipt if sealed here
      const myReceipt = get().receipt;
      let receiptPatch: Partial<Receipt> | null = null;
      const myIdx = leaves.indexOf(myReceipt?.txHash ?? "∅");
      if (myReceipt && myIdx >= 0) {
        receiptPatch = {
          blockIndex: block.index,
          merkleRoot: block.merkleRoot,
          merkleProof: await merkleProof(leaves, myIdx),
          minedAt: Date.now(),
        };
      }

      set({ integrity: "verifying" });
      set((s) => ({
        chain: [...s.chain, block],
        mempool: s.mempool.slice(batch.length),
        lastMined: { index: block.index, id: Date.now() },
        receipt: receiptPatch && s.receipt ? { ...s.receipt, ...receiptPatch } : s.receipt,
        events: [
          ev("MerkleSealed", `root ${shortHash(block.merkleRoot, 10, 8)} · ${leaves.length} leaf${leaves.length === 1 ? "" : "s"}`, "info", { blockIndex: block.index }),
          ...(receiptPatch
            ? [ev("VoteCast", `Your ballot was sealed in block #${block.index}`, "ok", { blockIndex: block.index, txHash: myReceipt?.txHash })]
            : []),
          ev("BlockMined", `#${block.index} mined by ${block.miner} · nonce ${block.nonce} · ${shortHash(block.hash, 10, 6)}`, "ok", { blockIndex: block.index }),
          ...s.events,
        ].slice(0, 90),
      }));

      // client-side integrity re-check of the fresh header
      const recomputed = await hashBlock(
        block.index,
        block.timestamp,
        block.prevHash,
        block.merkleRoot,
        block.nonce
      );
      if (recomputed === block.hash) set({ integrity: "verified" });
    } finally {
      miningBusy = false;
    }
  },

  /* ------------------------------------- ambient network ------ */
  ambientActivity: async () => {
    const { mempool, chain } = get();
    if (chain.length === 0) return;
    const roll = Math.random();

    if (roll < 0.68 && mempool.length < 10) {
      const voter = FAKE_VOTERS[Math.floor(Math.random() * FAKE_VOTERS.length)];
      const candidate = pickWeighted();
      const salt = randomHex(12);
      const commitment = await sha256(`${voter}|${candidate}|${salt}`);
      const tx = await makeVoteTx(commitment, candidate, salt, `Blind ballot for ${candidateById(candidate).name}`);
      const head = chain.length - 1;
      const from: V3 = [
        (blockX(head)) - 14 - Math.random() * 8,
        6 + Math.random() * 6,
        (Math.random() - 0.5) * 18,
      ];
      set((s) => ({
        mempool: [...s.mempool, tx],
        flights: [
          ...s.flights,
          { id: flightSeq++, from, to: mempoolPosition(head), t0: performance.now(), dur: 2200 },
        ].slice(-14),
        events: [
          ev("VoteCast", `${voter} sealed a ballot → ${shortHash(commitment, 10, 6)}`, "info", { txHash: tx.hash }),
          ...s.events,
        ].slice(0, 90),
      }));
    } else if (roll < 0.84) {
      const h = Math.max(1, chain.length - 2 - Math.floor(Math.random() * 3));
      set((s) => ({
        events: [
          ev("ChainForkResolved", `Uncle block at height #${h} discarded — longest chain retained`, "warn", { blockIndex: h }),
          ...s.events,
        ].slice(0, 90),
      }));
    } else {
      const names = ["atlas-01", "bastion-04", "cipher-02", "drift-07", "ember-03"];
      const n = names[Math.floor(Math.random() * names.length)];
      set((s) => ({
        events: [ev("Network", `Proposer rotation → ${n} will seal the next block`, "info"), ...s.events].slice(0, 90),
      }));
    }
  },

  /* ------------------------------------------------ stats ----- */
  tickStats: () => {
    const { chain } = get();
    let avg = 5.0;
    if (chain.length > 2) {
      const recent = chain.slice(-6);
      let sum = 0;
      for (let i = 1; i < recent.length; i++) sum += recent[i].timestamp - recent[i - 1].timestamp;
      avg = Math.max(0.1, sum / (recent.length - 1) / 1000);
    }
    set((s) => ({
      stats: {
        hashRate: Math.max(28, s.stats.hashRate + (Math.random() - 0.5) * 2.4),
        peers: Math.max(96, Math.min(164, s.stats.peers + Math.round((Math.random() - 0.5) * 6))),
        avgBlockTime: avg,
        validatorStatus: s.stats.validatorStatus.map((v) =>
          Math.random() < 0.04 ? "syncing" : "active"
        ) as NetStats["validatorStatus"],
      },
    }));
  },
}));

function blockX(i: number): number {
  return i * 3.3;
}

/* ---------------- derived helpers (pure) ---------------- */

export function tallyVotes(chain: Block[]): Record<CandidateId, number> {
  const t: Record<CandidateId, number> = { forge: 0, meridian: 0, abstain: 0 };
  for (const b of chain)
    for (const tx of b.txs) if (tx.type === "VOTE" && tx.candidateId) t[tx.candidateId]++;
  return t;
}

export function pendingVotes(mempool: Tx[]): number {
  return mempool.filter((t) => t.type === "VOTE").length;
}

export const candidatesList = CANDIDATES;
