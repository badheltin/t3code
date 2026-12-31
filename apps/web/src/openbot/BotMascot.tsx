// Original little robots: the agent id picks a color, a head shape and a topper.
const COLORS = ["orange", "blue", "emerald", "violet", "rose", "amber"].map(
  (name) => `var(--color-${name}-400)`,
);
const HEADS = [
  <rect key="square" x="6" y="11" width="28" height="24" rx="7" />,
  <circle key="round" cx="20" cy="23" r="13" />,
  <path key="hex" d="M12 11h16l7 12-7 12H12L5 23z" />,
];
const TOPPERS = [
  <path key="antenna" d="M20 11V5m0 0h.01" />,
  <path key="ears" d="M11 12 9 5m20 7 2-7" />,
  <path key="propeller" d="M13 5h14M20 5v6" />,
  <path key="arc" d="M13 11a7 7 0 0 1 14 0" />,
];

export function BotMascot({ seed }: { readonly seed: string }) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const color = COLORS[hash % COLORS.length];
  return (
    <svg viewBox="0 0 40 40" className="size-full" aria-hidden="true">
      <g stroke={color} strokeWidth="3.5" strokeLinecap="round" fill="none">
        {TOPPERS[(hash >>> 8) % TOPPERS.length]}
      </g>
      <g fill={color}>{HEADS[(hash >>> 16) % HEADS.length]}</g>
      <rect x="10" y="17" width="20" height="10" rx="5" fill="var(--color-zinc-900)" />
      <circle cx="16" cy="22" r="2.2" fill="var(--color-zinc-25)" />
      <circle cx="24" cy="22" r="2.2" fill="var(--color-zinc-25)" />
    </svg>
  );
}
