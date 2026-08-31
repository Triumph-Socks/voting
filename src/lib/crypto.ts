/* ------------------------------------------------------------------ */
/*  VoteChain 3D — cryptographic primitives (Web Crypto API)          */
/* ------------------------------------------------------------------ */

export interface MerkleStep {
  hash: string;
  side: "L" | "R";
}

/** SHA-256 → lowercase hex. Falls back to a deterministic JS hash
 *  (cyrb128-style, chained 4×) when crypto.subtle is unavailable. */
export async function sha256(input: string): Promise<string> {
  try {
    if (globalThis.crypto?.subtle) {
      const buf = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(input)
      );
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    /* fall through to JS fallback */
  }
  return jsFallbackHash(input);
}

function jsFallbackHash(str: string): string {
  let out = "";
  for (let pass = 0; pass < 4; pass++) {
    let h1 = 0xdeadbeef ^ pass;
    let h2 = 0x41c6ce57 ^ pass;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    out += (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  return out.slice(0, 64);
}

export function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (globalThis.crypto) crypto.getRandomValues(arr);
  else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function shortHash(h: string, head = 8, tail = 6): string {
  if (h.length <= head + tail + 2) return h;
  return `${h.slice(0, head)}…${h.slice(-tail)}`;
}

/* ------------------------------------------------------------------ */
/*  Merkle tree                                                       */
/* ------------------------------------------------------------------ */

export async function merkleRoot(leaves: string[]): Promise<string> {
  if (leaves.length === 0) return sha256("VOTECHAIN_EMPTY_SET");
  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i];
      const b = i + 1 < level.length ? level[i + 1] : level[i];
      next.push(await sha256(a + b));
    }
    level = next;
  }
  return level[0];
}

/** Full tree, levels[0] = leaves, last level = [root]. Odd nodes are
 *  duplicated (Bitcoin convention). */
export async function merkleTree(leaves: string[]): Promise<string[][]> {
  if (leaves.length === 0) return [[await sha256("VOTECHAIN_EMPTY_SET")]];
  const levels: string[][] = [[...leaves]];
  let level = [...leaves];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i];
      const b = i + 1 < level.length ? level[i + 1] : level[i];
      next.push(await sha256(a + b));
    }
    levels.push(next);
    level = next;
  }
  return levels;
}

/** Audit path for leaf at `index` — sibling hashes up to the root. */
export async function merkleProof(
  leaves: string[],
  index: number
): Promise<MerkleStep[]> {
  const proof: MerkleStep[] = [];
  if (leaves.length === 0 || index < 0 || index >= leaves.length) return proof;
  let level = [...leaves];
  let idx = index;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i];
      const b = i + 1 < level.length ? level[i + 1] : level[i];
      if (i === idx || i + 1 === idx) {
        if (idx === i) proof.push({ hash: b, side: "R" });
        else proof.push({ hash: a, side: "L" });
      }
      next.push(await sha256(a + b));
    }
    idx = Math.floor(idx / 2);
    level = next;
  }
  return proof;
}

/** Recompute a root from a leaf + audit path. */
export async function applyProof(
  leaf: string,
  proof: MerkleStep[]
): Promise<string> {
  let acc = leaf;
  for (const step of proof) {
    acc = step.side === "L" ? await sha256(step.hash + acc) : await sha256(acc + step.hash);
  }
  return acc;
}
