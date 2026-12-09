"use client";

export function AppLoader({
  label = "EA Money Management",
  sublabel = "Verifying owner session & syncing balances...",
}: {
  label?: string;
  sublabel?: string;
}) {
  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center bg-[#EDF2F6] text-[#111318] p-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E1E5EA] shadow-[0_12px_36px_rgba(8,9,11,0.08)] p-7 flex flex-col items-center text-center">
        <div className="relative w-16 h-16 flex items-center justify-center mb-5">
          <svg
            className="absolute inset-0 w-16 h-16 -rotate-90 animate-spin"
            style={{ animationDuration: "1.35s" }}
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="32" cy="32" r="28" stroke="#E5EAF0" strokeWidth="3" />
            <circle
              cx="32"
              cy="32"
              r="28"
              stroke="#08090B"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="64 120"
            />
          </svg>
          <div className="w-11 h-11 rounded-[12px] bg-[#08090B] flex items-center justify-center shadow-sm">
            <img
              src="/logo-mark.png"
              alt=""
              className="w-6 h-6 object-contain"
            />
          </div>
        </div>

        <div className="text-sm font-semibold tracking-tight text-[#111318]">{label}</div>
        <div className="text-xs text-[#626A75] mt-1">{sublabel}</div>

        <div className="w-full h-1.5 rounded-full bg-[#E5EAF0] overflow-hidden mt-5">
          <div className="h-full w-1/3 rounded-full bg-[#08090B] ea-indeterminate" />
        </div>
      </div>

      <div className="w-full max-w-sm grid grid-cols-3 gap-2.5 mt-4" aria-hidden="true">
        <div className="h-10 rounded-[10px] border border-[#E1E5EA] ea-shimmer" />
        <div className="h-10 rounded-[10px] border border-[#E1E5EA] ea-shimmer" />
        <div className="h-10 rounded-[10px] border border-[#E1E5EA] ea-shimmer" />
      </div>
    </div>
  );
}
