/* ------------------------------------------------------------------ */
/*  VoteChain 3D — chain domain model, constants, spatial mapping     */
/* ------------------------------------------------------------------ */

import { merkleRoot, randomHex, sha256 } from "./crypto";

export type TxType = "GENESIS" | "VOTE" | "PROPOSAL";

export interface Tx {
  hash: string;
  type: TxType;
  /** blind voter commitment (never the raw wallet address) */
  from: string;
  note: string;
  gasUsed: number;
  timestamp: number;
  candidateId?: CandidateId;
  salt?: string;
  proposalTitle?: string;
  blockIndex?: number;
}

export interface Block {
  index: number;
  timestamp: number;
  prevHash: string;
  nonce: number;
  difficulty: number;
  merkleRoot: string;
  hash: string;
  txs: Tx[];
  miner: string;
  sizeBytes: number;
}

export type EventKind =
  | "VoteCast"
  | "BlockMined"
  | "ProposalCreated"
  | "ChainForkResolved"
  | "MerkleSealed"
  | "WalletConnected"
  | "Network"
  | "Genesis";

export interface LedgerEvent {
  id: number;
  at: number;
  kind: EventKind;
  message: string;
  level: "info" | "ok" | "warn";
  txHash?: string;
  blockIndex?: number;
}

export type CandidateId = "forge" | "meridian" | "abstain";

export interface Candidate {
  id: CandidateId;
  name: string;
  tagline: string;
  color: string;
  sigil: "hex" | "tri" | "void";
}

export const PROPOSAL = {
  code: "VCIP-007",
  title: "Ratify the Protocol Development Treasury",
  summary:
    "Allocate 1.2M VTC from the community reserve to fund core-protocol grants over 4 epochs. Ballots are sealed blind — commitments are published, identities never are.",
  endsAtBlock: 64,
  quorum: 40,
};

export const CANDIDATES: Candidate[] = [
  {
    id: "forge",
    name: "Forge Collective",
    tagline: "Ship the zk-rollup ballot layer · audit-first roadmap",
    color: "#f5b04c",
    sigil: "hex",
  },
  {
    id: "meridian",
    name: "Meridian Labs",
    tagline: "Sub-second finality · cross-chain receipt bridges",
    color: "#39e2cf",
    sigil: "tri",
  },
  {
    id: "abstain",
    name: "Abstain — No Action",
    tagline: "Reject VCIP-007 and return funds to the reserve",
    color: "#93aabf",
    sigil: "void",
  },
];

export const VALIDATORS = [
  { id: "v1", name: "atlas-01", region: "eu-west" },
  { id: "v2", name: "bastion-04", region: "us-east" },
  { id: "v3", name: "cipher-02", region: "ap-south" },
  { id: "v4", name: "drift-07", region: "us-west" },
  { id: "v5", name: "ember-03", region: "eu-north" },
];

export const CONTRACT_ADDRESS = "0xV0TeC4a1n7F9b2D81e5A3c6E0d94B7fA2853C1D6";

export const DIFFICULTY = 2; // hash must begin with "00"
export const MAX_BLOCK_TXS = 6;
export const GENESIS_HASH_SEED = "VOTECHAIN3D::GENESIS";

/* ------------------------------------------------------------------ */
/*  Spatial mapping — shared by the 3D scene and the inspector        */
/* ------------------------------------------------------------------ */

export type V3 = [number, number, number];

export const CHAIN_SPACING = 3.3;

export function blockPosition(i: number): V3 {
  return [
    i * CHAIN_SPACING,
    Math.sin(i * 0.52) * 1.45,
    Math.cos(i * 0.52) * 2.7,
  ];
}

export function mempoolPosition(headIndex: number): V3 {
  const [x, y, z] = blockPosition(headIndex + 1);
  return [x + 0.6, y + 1.1, z];
}

export function voterNodePosition(headIndex: number): V3 {
  const [x, y, z] = blockPosition(headIndex);
  return [x - 3.2, y + 5.6, z + 8.5];
}

/* ------------------------------------------------------------------ */
/*  Block factory                                                     */
/* ------------------------------------------------------------------ */

export async function hashBlock(
  index: number,
  timestamp: number,
  prevHash: string,
  mRoot: string,
  nonce: number
): Promise<string> {
  return sha256(`${index}|${timestamp}|${prevHash}|${mRoot}|${nonce}`);
}

/** Proof-of-work style seal: grind a nonce until the hash satisfies
 *  the difficulty prefix. Runs in-browser — same rule the inspector
 *  re-verifies client-side. */
export async function sealBlock(
  index: number,
  prevHash: string,
  txs: Tx[]
): Promise<Block> {
  const timestamp = Date.now();
  const mRoot = await merkleRoot(txs.map((t) => t.hash));
  let nonce = 0;
  let hash = "";
  const prefix = "0".repeat(DIFFICULTY);
  for (;;) {
    hash = await hashBlock(index, timestamp, prevHash, mRoot, nonce);
    if (hash.startsWith(prefix)) break;
    nonce++;
    if (nonce > 200000) break; // safety valve
  }
  const miner = VALIDATORS[index % VALIDATORS.length];
  return {
    index,
    timestamp,
    prevHash,
    nonce,
    difficulty: DIFFICULTY,
    merkleRoot: mRoot,
    hash,
    txs: txs.map((t) => ({ ...t, blockIndex: index })),
    miner: `${miner.name} · ${miner.region}`,
    sizeBytes: 512 + txs.length * 214 + (nonce % 97),
  };
}

export async function makeGenesisBlock(): Promise<Block> {
  const ts = Date.now();
  const tx: Tx = {
    hash: await sha256(`${GENESIS_HASH_SEED}::tx0`),
    type: "GENESIS",
    from: "0x0000000000000000000000000000000000000000",
    note: "Genesis sealed — VoteChain testnet instantiated with 5 validators",
    gasUsed: 0,
    timestamp: ts,
    blockIndex: 0,
  };
  return sealBlock(0, "0".repeat(64), [tx]);
}

export async function makeVoteTx(
  commitment: string,
  candidateId: CandidateId,
  salt: string,
  note: string
): Promise<Tx> {
  const hash = await sha256(`VOTE|${commitment}|${candidateId}|${salt}|${randomHex(8)}`);
  return {
    hash,
    type: "VOTE",
    from: commitment,
    note,
    gasUsed: 21000 + candidateId.length * 137,
    timestamp: Date.now(),
    candidateId,
    salt,
  };
}

export async function makeProposalTx(title: string, proposer: string): Promise<Tx> {
  const hash = await sha256(`PROPOSAL|${title}|${proposer}|${randomHex(8)}`);
  return {
    hash,
    type: "PROPOSAL",
    from: proposer,
    note: `Proposal registered on-chain: “${title}”`,
    gasUsed: 53210,
    timestamp: Date.now(),
    proposalTitle: title,
  };
}

export function candidateById(id: CandidateId): Candidate {
  return CANDIDATES.find((c) => c.id === id) ?? CANDIDATES[2];
}

export function timeAgo(ts: number): string {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

export function clockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
