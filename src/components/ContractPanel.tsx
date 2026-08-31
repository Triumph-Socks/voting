/* Solidity source viewer — the reference VotingLedger.sol suite that
   the in-browser EVM emulator mirrors 1:1. */

import { useMemo } from "react";
import { FileCode2, Radio } from "lucide-react";
import { CONTRACT_META, SOLIDITY_SOURCE } from "../contracts/VotingLedger.sol";
import { useChainStore } from "../store/chainStore";
import { CopyChip } from "./ui";

function highlight(line: string): React.ReactNode[] {
  // tiny, deterministic tokenizer for display only
  const parts: React.ReactNode[] = [];
  const re =
    /(\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(pragma|solidity|contract|struct|event|function|external|internal|private|pure|view|returns|return|require|emit|memory|storage|calldata|indexed|mapping|constant|do|while|for|if|else|new|assembly|payable)\b|\b(uint8|uint32|uint64|uint256|bytes32|bytes|address|bool|string)\b/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) parts.push(<span key={k++}>{line.slice(last, m.index)}</span>);
    if (m[1]) parts.push(<span key={k++} className="cm">{m[1]}</span>);
    else if (m[2]) parts.push(<span key={k++} className="st">{m[2]}</span>);
    else if (m[3]) parts.push(<span key={k++} className="kw">{m[3]}</span>);
    else if (m[4]) parts.push(<span key={k++} className="ty">{m[4]}</span>);
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push(<span key={k++}>{line.slice(last)}</span>);
  return parts;
}

export default function ContractPanel() {
  const events = useChainStore((s) => s.events);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of events) c[e.kind] = (c[e.kind] ?? 0) + 1;
    return c;
  }, [events]);

  const lines = useMemo(() => SOLIDITY_SOURCE.split("\n"), []);

  return (
    <div className="space-y-4">
      <div className="panel p-4">
        <div className="flex items-center gap-2">
          <FileCode2 size={15} className="text-amber" />
          <h3 className="font-display text-[14px] font-bold text-fog">{CONTRACT_META.name}</h3>
          <span className="ml-auto font-mono text-[9px] text-dim">solc {CONTRACT_META.version}</span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-3 font-mono text-[10px]">
          <span className="text-dim">license</span>
          <span className="text-mist text-right">{CONTRACT_META.license}</span>
          <span className="text-dim">optimizer</span>
          <span className="text-mist text-right">{CONTRACT_META.optimizer}</span>
          <span className="text-dim">deployed at</span>
          <span className="text-right"><CopyChip value={CONTRACT_META.address} head={8} tail={6} /></span>
          <span className="text-dim">runtime</span>
          <span className="text-teal text-right">TS EVM emulator · in-browser</span>
        </div>
      </div>

      <div className="panel p-4">
        <div className="flex items-center gap-2 mb-2.5">
          <Radio size={12} className="text-teal" />
          <h3 className="mono-label">emitted events · this session</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CONTRACT_META.events.map((e) => (
            <span key={e} className="font-mono text-[10px] border border-line px-2 py-1 text-mist">
              {e} <span className="text-amber">{counts[e] ?? 0}</span>
            </span>
          ))}
        </div>
        <p className="text-[10.5px] text-dim font-mono mt-2.5 leading-relaxed">
          The ledger engine (src/store/chainStore.ts) reproduces this contract's state
          machine — same commitment scheme, difficulty rule and merkle construction —
          so every block can be re-verified offline.
        </p>
      </div>

      <div className="panel overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line">
          <span className="w-2 h-2 rounded-full bg-coral/70" />
          <span className="w-2 h-2 rounded-full bg-amber/70" />
          <span className="w-2 h-2 rounded-full bg-teal/70" />
          <span className="ml-2 font-mono text-[10px] text-dim">VotingLedger.sol — reference source</span>
        </div>
        <pre className="code-scroll p-4 overflow-auto scroll-slim max-h-[420px]">
          {lines.map((ln, i) => (
            <div key={i} className="whitespace-pre">
              <span className="ln">{i + 1}</span>
              {highlight(ln)}
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}
