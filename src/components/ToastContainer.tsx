import { toastsSignal } from '../stores/appStore';

const STYLE_BY_TYPE = {
  info: 'border-zinc-700 bg-obsidian-850 text-zinc-100',
  success: 'border-emerald-500/40 bg-emerald-950/85 text-emerald-100',
  warning: 'border-amber-500/40 bg-amber-950/85 text-amber-100',
  error: 'border-red-500/50 bg-red-950/90 text-red-100',
};

export function ToastContainer() {
  const toasts = toastsSignal.value;
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[90] flex max-w-sm flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`rounded-lg border px-4 py-3 text-xs font-mono shadow-xl backdrop-blur ${STYLE_BY_TYPE[t.type]}`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
