export default function Panel({
  children,
  scroll = false,
  label,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  label?: string;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 flex justify-center p-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:p-3">
      <section
        aria-label={label}
        className={`pointer-events-auto w-full max-w-md border-4 border-slate-900 bg-white/95 p-3 text-slate-900 shadow-[6px_6px_0_#0f172a] sm:p-4 ${
          scroll ? "max-h-[calc(100dvh-1rem)] overflow-y-auto" : ""
        }`}
      >
        {children}
      </section>
    </div>
  );
}

export function Button({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="border-4 border-slate-900 bg-amber-300 px-4 py-2 font-bold uppercase tracking-wide text-slate-900 shadow-[3px_3px_0_#0f172a] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-50"
    >
      {children}
    </button>
  );
}
