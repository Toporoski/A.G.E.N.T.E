import { useState } from 'preact/hooks';
import {
  MEMBRANE_LABELS,
  ROLE_LABELS,
  ROLE_SHORT_LABELS,
  TERMINAL_ACRONYM,
  TERMINAL_MEANING,
} from '../constants/labels';
import { logoutGoogle } from '../firebase/client';
import { runRbacSecurityProbe } from '../firebase/repository';
import {
  accessRecordSignal,
  activeTabSignal,
  adminDrawerOpenSignal,
  audioUnlockedSignal,
  authUserSignal,
  campaignSignal,
  compendiumSignal,
  effectiveRoleSignal,
  isRealAdminSignal,
  pushToast,
  screenSignal,
  simulatedRoleSignal,
  type HubTab,
} from '../stores/appStore';
import { CompendiumExplorer } from './CompendiumExplorer';
import { ErrorBoundary } from './ErrorBoundary';
import {
  ArchiveIcon,
  LogOutIcon,
  ShieldIcon,
  TerminalIcon,
  VolumeIcon,
} from './Icons';

const MEMBRANE_BADGE: Record<string, string> = {
  intact: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  stable: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  damaged: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  ruined: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  ruptured: 'border-red-600/60 bg-red-600/20 text-red-300 animate-pulse',
};

const ROLE_BADGE = {
  admin: 'border-red-600/45 bg-red-700/15 text-red-200',
  master: 'border-purple-500/40 bg-purple-500/15 text-purple-200',
  player: 'border-zinc-700 bg-zinc-800/80 text-zinc-200',
};

export function MainHub() {
  const user = authUserSignal.value;
  const access = accessRecordSignal.value;
  const role = effectiveRoleSignal.value || 'player';
  const isRealAdmin = isRealAdminSignal.value;
  const simRole = simulatedRoleSignal.value;
  const camp = campaignSignal.value;
  const tab = activeTabSignal.value;
  const compendium = compendiumSignal.value;

  const [probeResult, setProbeResult] = useState<{
    allowed: boolean;
    code: string;
    detail: string;
  } | null>(null);
  const [probing, setProbing] = useState(false);

  const isCommandClearance = role === 'admin' || role === 'master';

  const navItems: Array<{ id: HubTab; label: string; hidden?: boolean }> = [
    { id: 'overview', label: 'Central' },
    { id: 'agents', label: 'Agentes' },
    { id: 'expeditions', label: 'Expedições' },
    { id: 'investigation', label: 'Investigação' },
    { id: 'compendium', label: 'Arquivos' },
    { id: 'command', label: 'Comando', hidden: !isCommandClearance },
  ];

  async function handleLogout() {
    await logoutGoogle();
    accessRecordSignal.value = null;
    simulatedRoleSignal.value = null;
    adminDrawerOpenSignal.value = false;
    screenSignal.value = 'boot';
    pushToast('Sessão encerrada no terminal.', 'info');
  }

  async function handleRunProbe() {
    setProbing(true);
    try {
      const res = await runRbacSecurityProbe();
      setProbeResult(res);
    } finally {
      setProbing(false);
    }
  }

  const membraneLabel = MEMBRANE_LABELS[camp.membraneState] || MEMBRANE_LABELS.stable;

  return (
    <div className="min-h-screen bg-obsidian-950 text-zinc-100">
      {isRealAdmin && simRole && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-950/80 px-4 py-2 font-mono text-[11px] text-amber-200">
          <span>
            SIMULAÇÃO DE INTERFACE ATIVA: visualizando como{' '}
            <strong className="uppercase">{ROLE_LABELS[simRole]}</strong>.
          </span>
          <button
            type="button"
            onClick={() => (simulatedRoleSignal.value = null)}
            className="rounded border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[10px] uppercase hover:bg-amber-500/30"
          >
            Restaurar Diretoria
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-obsidian-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-600/45 bg-red-700/15 font-mono text-sm font-bold text-red-400">
              A
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold tracking-[0.2em] text-white">
                  {TERMINAL_ACRONYM}
                </span>
                <span className="hidden text-zinc-600 sm:inline">//</span>
                <span className="hidden text-xs font-medium text-zinc-300 sm:inline">
                  {camp.name}
                </span>
              </div>
              <div className="hidden font-mono text-[10px] text-zinc-500 md:block">
                {camp.terminalSubtitle || TERMINAL_MEANING}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`rounded border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${
                MEMBRANE_BADGE[camp.membraneState] || MEMBRANE_BADGE.stable
              }`}
            >
              Membrana: {membraneLabel}
            </div>

            <div
              title={
                audioUnlockedSignal.value
                  ? 'Canal de áudio operacional'
                  : 'Canal de áudio inativo'
              }
              className={`hidden items-center gap-1 rounded border px-2.5 py-1 font-mono text-[10px] sm:inline-flex ${
                audioUnlockedSignal.value
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-zinc-800 bg-obsidian-950 text-zinc-500'
              }`}
            >
              <VolumeIcon className="h-3 w-3" />
              {audioUnlockedSignal.value ? 'Áudio Ativo' : 'Áudio Inativo'}
            </div>

            {isRealAdmin && (
              <button
                type="button"
                onClick={() => (adminDrawerOpenSignal.value = true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-600/45 bg-red-700/15 px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-red-200 hover:bg-red-700/25"
              >
                <TerminalIcon className="h-3.5 w-3.5" />
                Diretoria
              </button>
            )}

            <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-obsidian-950 px-2.5 py-1">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={access?.name || 'Agente'}
                  className="h-6 w-6 rounded-full border border-zinc-700"
                />
              ) : (
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 font-mono text-[10px]">
                  {(access?.name || 'A').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="hidden text-left sm:block">
                <div className="max-w-[130px] truncate text-[11px] font-medium text-zinc-200">
                  {access?.name || user?.displayName}
                </div>
              </div>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${ROLE_BADGE[role]}`}
              >
                {ROLE_SHORT_LABELS[role]}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Encerrar sessão"
              className="rounded-lg border border-zinc-800 bg-obsidian-950 p-2 text-zinc-400 hover:border-red-600/45 hover:text-red-300"
            >
              <LogOutIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
          {navItems
            .filter((i) => !i.hidden)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => (activeTabSignal.value = item.id)}
                className={`inline-flex shrink-0 items-center rounded-lg px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
                  tab === item.id
                    ? 'border border-red-600/45 bg-red-700/20 text-red-200'
                    : 'text-zinc-400 hover:bg-obsidian-800 hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <ErrorBoundary moduleName={tab}>
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-zinc-800 bg-gradient-to-br from-obsidian-900 via-obsidian-900 to-red-950/20 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-red-500">
                      ORDO REALITAS // TERMINAL OPERACIONAL ATIVO
                    </div>
                    <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
                      {camp.name}
                    </h1>
                    <p className="mt-1 font-mono text-xs text-zinc-400">
                      {camp.terminalSubtitle || TERMINAL_MEANING}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-obsidian-950/90 px-4 py-3 font-mono text-xs">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                      Credencial Autenticada
                    </div>
                    <div className="mt-0.5 text-zinc-200">{access?.email}</div>
                    <div className="mt-1 text-[10px] uppercase text-zinc-400">
                      Classificação:{' '}
                      <strong className="text-zinc-100">{ROLE_LABELS[role]}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-zinc-800 bg-obsidian-900 p-5">
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-200">
                    <ShieldIcon className="h-4 w-4 text-emerald-400" />
                    Verificação de Sigilo
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Executa auditoria de permissão contra arquivos classificados do Comando para confirmar o isolamento operacional da credencial atual.
                  </p>
                  <button
                    type="button"
                    disabled={probing}
                    onClick={() => void handleRunProbe()}
                    className="mt-4 w-full rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-red-600/50 hover:text-white"
                  >
                    {probing ? 'Auditando credencial...' : 'Auditar Nível de Acesso'}
                  </button>
                  {probeResult && (
                    <div
                      className={`mt-3 rounded-lg border p-2.5 font-mono text-[11px] ${
                        probeResult.allowed
                          ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                          : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                      }`}
                    >
                      <div className="font-bold uppercase">
                        {probeResult.allowed ? 'AUTORIZADO' : 'SIGILO ATIVO'}
                      </div>
                      <div className="mt-1 opacity-90">{probeResult.detail}</div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-zinc-800 bg-obsidian-900 p-5">
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-200">
                    <ArchiveIcon className="h-4 w-4 text-red-500" />
                    Base de Arquivos
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Inventário oficial de técnicas, rituais, equipamentos, condições e entidades catalogadas pela Ordo Realitas.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div className="rounded-lg bg-obsidian-950 p-2 text-zinc-300">
                      Habilidades: {compendium?.counts.abilities ?? 0}
                    </div>
                    <div className="rounded-lg bg-obsidian-950 p-2 text-zinc-300">
                      Rituais: {compendium?.counts.rituals ?? 0}
                    </div>
                    <div className="rounded-lg bg-obsidian-950 p-2 text-zinc-300">
                      Equipamentos: {compendium?.counts.items ?? 0}
                    </div>
                    <div className="rounded-lg bg-obsidian-950 p-2 text-zinc-300">
                      Entidades: {compendium?.counts.monsters ?? 0}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (activeTabSignal.value = 'compendium')}
                    className="mt-3 w-full rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-red-600/45"
                  >
                    Consultar Arquivos
                  </button>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-obsidian-900 p-5">
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-200">
                    <TerminalIcon className="h-4 w-4 text-zinc-400" />
                    Status dos Setores
                  </div>
                  <ul className="mt-3 space-y-2.5 text-xs text-zinc-400">
                    <li className="flex items-center justify-between border-b border-zinc-800/70 pb-2">
                      <span>Autenticação & Sigilo</span>
                      <span className="font-mono text-[10px] uppercase text-emerald-400">
                        Operacional
                      </span>
                    </li>
                    <li className="flex items-center justify-between border-b border-zinc-800/70 pb-2">
                      <span>Base de Arquivos</span>
                      <span className="font-mono text-[10px] uppercase text-emerald-400">
                        Operacional
                      </span>
                    </li>
                    <li className="flex items-center justify-between border-b border-zinc-800/70 pb-2">
                      <span>Dossiês de Agentes</span>
                      <span className="font-mono text-[10px] uppercase text-zinc-500">
                        Em Homologação
                      </span>
                    </li>
                    <li className="flex items-center justify-between border-b border-zinc-800/70 pb-2">
                      <span>Monitoramento de Expedições</span>
                      <span className="font-mono text-[10px] uppercase text-zinc-500">
                        Em Homologação
                      </span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Mural & Documentos</span>
                      <span className="font-mono text-[10px] uppercase text-zinc-500">
                        Em Homologação
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === 'compendium' && <CompendiumExplorer />}

          {tab !== 'overview' && tab !== 'compendium' && (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-obsidian-900/70 p-10 text-center">
              <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-red-500">
                SETOR RESTRITO // EM HOMOLOGAÇÃO
              </div>
              <h2 className="mt-2 font-mono text-xl font-bold uppercase tracking-wider text-white">
                {navItems.find((n) => n.id === tab)?.label}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-zinc-400">
                Este setor do sistema A.G.E.N.T.E. encontra-se em processo de integração pela Diretoria de Operações da Ordo Realitas.
              </p>
            </div>
          )}
        </ErrorBoundary>
      </main>
    </div>
  );
}
