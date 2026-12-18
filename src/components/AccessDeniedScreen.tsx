import { deniedEmailSignal, screenSignal } from '../stores/appStore';
import { LockIcon } from './Icons';

export function AccessDeniedScreen() {
  const email = deniedEmailSignal.value;

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-obsidian-950 bg-tactical-grid px-4">
      <div className="crt-scanlines fixed inset-0" />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-red-700/60 bg-obsidian-900 p-8 text-center shadow-2xl shadow-red-950/50">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-red-600/40 bg-red-950/50 text-red-500">
          <LockIcon className="h-7 w-7" />
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-red-500">
          PROTOCOLO DE CONTENÇÃO // ACESSO REVOGADO
        </div>
        <h2 className="mt-2 font-mono text-2xl font-bold tracking-wider text-white">
          ACESSO NEGADO
        </h2>
        <p className="mt-3 text-sm text-zinc-400">
          A identidade{' '}
          <span className="font-mono text-red-200">{email || 'informada'}</span>{' '}
          não possui autorização vigente nos registros da Ordo Realitas. A sessão foi encerrada imediatamente.
        </p>
        <p className="mt-4 rounded-lg border border-zinc-800 bg-obsidian-950 p-3 font-mono text-[11px] text-zinc-500">
          Solicite liberação nominal junto à Diretoria de Operações.
        </p>
        <button
          type="button"
          onClick={() => {
            deniedEmailSignal.value = '';
            screenSignal.value = 'boot';
          }}
          className="mt-6 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 font-mono text-xs uppercase tracking-widest text-zinc-200 hover:bg-zinc-800"
        >
          Retornar ao Terminal
        </button>
      </div>
    </div>
  );
}
