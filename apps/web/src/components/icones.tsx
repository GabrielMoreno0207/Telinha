// Ícones em traço, no mesmo estilo do design (24x24, stroke 2).
type P = { className?: string };
const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const IconeVoltar = (p: P) => (
  <svg {...base} width={18} height={18} {...p}><path d="m15 6-6 6 6 6" /></svg>
);
export const IconeMic = (p: P) => (
  <svg {...base} {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
export const IconeMicMudo = (p: P) => (
  <svg {...base} {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16" /></svg>
);
export const IconeFone = (p: P) => (
  <svg {...base} {...p}><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></svg>
);
export const IconeFoneMudo = (p: P) => (
  <svg {...base} {...p}><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /><path d="M3 3l18 18" /></svg>
);
export const IconeTela = (p: P) => (
  <svg {...base} {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4M12 7v6M9 10h6" /></svg>
);
export const IconePararTela = (p: P) => (
  <svg {...base} {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4M9.5 7.5l5 5M14.5 7.5l-5 5" /></svg>
);
export const IconeSair = (p: P) => (
  <svg {...base} width={22} height={22} strokeWidth={2.2} {...p}><path d="M3 14c5-4 13-4 18 0l-2 3-4-1v-3a12 12 0 0 0-6 0v3l-4 1z" /></svg>
);
export const IconeTelaCheia = (p: P) => (
  <svg {...base} width={18} height={18} {...p}><path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" /></svg>
);
export const IconeLink = (p: P) => (
  <svg {...base} width={18} height={18} {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>
);
