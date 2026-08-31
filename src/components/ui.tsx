import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { shortHash } from "../lib/crypto";

export function CopyChip({
  value,
  head = 10,
  tail = 8,
  className = "",
}: {
  value: string;
  head?: number;
  tail?: number;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`hash-chip inline-flex items-center gap-1.5 transition-colors hover:bg-[rgba(57,226,207,0.16)] cursor-pointer ${className}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          /* clipboard unavailable */
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1300);
      }}
      title="Copy full hash"
    >
      <span>{shortHash(value, head, tail)}</span>
      {copied ? (
        <Check size={11} className="text-amber" />
      ) : (
        <Copy size={11} className="opacity-60" />
      )}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mono-label mb-1.5">{label}</div>
      {children}
    </div>
  );
}

export function Sigil({ kind, color, size = 18 }: { kind: "hex" | "tri" | "void"; color: string; size?: number }) {
  if (kind === "hex")
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
        <path d="M10 1.5 17.4 5.75v8.5L10 18.5 2.6 14.25v-8.5z" stroke={color} strokeWidth="1.6" fill={color + "22"} />
      </svg>
    );
  if (kind === "tri")
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
        <path d="M10 2 18.5 17h-17z" stroke={color} strokeWidth="1.6" fill={color + "22"} strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7.5" stroke={color} strokeWidth="1.6" strokeDasharray="3 3.4" />
    </svg>
  );
}

export function TypeBadge({ type }: { type: string }) {
  const map: Record<string, { c: string; bg: string }> = {
    VOTE: { c: "#ffd27f", bg: "rgba(245,176,76,0.12)" },
    PROPOSAL: { c: "#ff9d92", bg: "rgba(255,111,97,0.12)" },
    GENESIS: { c: "#9ff5ea", bg: "rgba(57,226,207,0.12)" },
  };
  const m = map[type] ?? map.GENESIS;
  return (
    <span
      className="font-mono text-[9px] tracking-[0.18em] px-1.5 py-0.5 rounded-[3px] border"
      style={{ color: m.c, background: m.bg, borderColor: m.bg }}
    >
      {type}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] border border-line text-mist bg-ink-800">
      {children}
    </span>
  );
}
