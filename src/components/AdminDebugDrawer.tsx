import { useEffect, useState } from 'preact/hooks';
import type { MembraneState, UserRole } from '../types';
import {
  MEMBRANE_LABELS,
  MEMBRANE_STATES,
  ROLE_LABELS,
  TERMINAL_MEANING,
} from '../constants/labels';
import { getActiveConfig } from '../firebase/client';
import {
  exportFullCampaignSnapshot,
  readRawDocument,
  removeAccessUser,
  resetActiveCampaignToDefaults,
  subscribeAccessList,
  updateActiveCampaign,
  upsertAccessUser,
  writeRawDocument,
} from '../firebase/repository';
import { resetTelemetryCounters, telemetrySignal } from '../firebase/telemetry';
import { encryptServerConfig } from '../security/crypto';
import { safeJsonParse } from '../security/sanitize';
import {
  accessListSignal,
  accessRecordSignal,
  adminDrawerOpenSignal,
  campaignSignal,
  compendiumSignal,
  isRealAdminSignal,
  pushToast,
  simulatedRoleSignal,
} from '../stores/appStore';
import { ActivityIcon, CloseIcon, LockIcon, ShieldIcon, TerminalIcon } from './Icons';

type AdminTab = 'access' | 'operation' | 'simulator' | 'telemetry' | 'inspector' | 'credential';

export function AdminDebugDrawer() {
  const isAdmin = isRealAdminSignal.value;
  const open = adminDrawerOpenSignal.value;
  const [tab, setTab] = useState<AdminTab>('access');

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('player');

  const camp = campaignSignal.value;
  const [campName, setCampName] = useState(camp.name);
  const [campSubtitle, setCampSubtitle] = useState(camp.terminalSubtitle);
  const [campMembrane, setCampMembrane] = useState<MembraneState>(camp.membraneState);
  const [resetConfirm, setResetConfirm] = useState('');

  const [rawPath, setRawPath] = useState('campaign/active');
  const [rawText, setRawText] = useState('');
  const [rawBusy, setRawBusy] = useState(false);

  const [encryptPass, setEncryptPass] = useState('');

  useEffect(() => {
    setCampName(camp.name);
    setCampSubtitle(camp.terminalSubtitle || TERMINAL_MEANING);
    setCampMembrane(camp.membraneState);
  }, [camp.name, camp.terminalSubtitle, camp.membraneState]);

  useEffect(() => {
    if (!isAdmin || !open) return;
    const unsub = subscribeAccessList((rows) => {
      accessListSignal.value = rows;
    });
    return () => unsub();
  }, [isAdmin, open]);

  if (!isAdmin || !open) return null;

  const accessList = accessListSignal.value;
  const telemetry = telemetrySignal.value;
  const myEmail = accessRecordSignal.value?.email || 'admin';

  async function handleAddUser(e: Event) {
    e.preventDefault();
    if (!newEmail.includes('@')) {
      pushToast('Informe um endereço de e-mail válido.', 'warning');
      return;
    }
    try {
      await upsertAccessUser(newEmail, newName, newRole, true, myEmail);
      setNewEmail('');
      setNewName('');
      pushToast('Credencial registrada com sucesso.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Erro ao gravar credencial.', 'error');
    }
  }

  async function handleSaveOperation(e: Event) {
    e.preventDefault();
    try {
      await updateActiveCampaign({
        name: campName.trim() || 'Expedição Sem Classificação',
        terminalSubtitle: campSubtitle.trim() || TERMINAL_MEANING,
        membraneState: campMembrane,
      });
      pushToast('Parâmetros da expedição atualizados.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Erro ao salvar parâmetros.', 'error');
    }
  }

  async function handleExportSnapshot() {
    try {
      const snap = await exportFullCampaignSnapshot();
      const blob = new Blob([JSON.stringify(snap, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `agente-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('Cópia de segurança exportada.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Falha na exportação.', 'error');
    }
  }

  async function handleResetCampaign() {
    if (resetConfirm !== 'REINICIAR') {
      pushToast('Digite REINICIAR para confirmar a operação.', 'warning');
      return;
    }
    try {
      await resetActiveCampaignToDefaults();
      setResetConfirm('');
      pushToast('Parâmetros da expedição redefinidos.', 'warning');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Falha ao redefinir.', 'error');
    }
  }

  async function handleLoadRaw() {
    setRawBusy(true);
    try {
      const docData = await readRawDocument(rawPath.trim());
      setRawText(docData ? JSON.stringify(docData, null, 2) : '');
      if (!docData) {
        pushToast('Documento inexistente no caminho informado.', 'warning');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Erro de leitura.', 'error');
    } finally {
      setRawBusy(false);
    }
  }

  async function handleSaveRaw() {
    setRawBusy(true);
    try {
      const parsed = safeJsonParse<Record<string, unknown>>(rawText);
      await writeRawDocument(rawPath.trim(), parsed);
      pushToast(`Registro ${rawPath} atualizado.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'JSON inválido ou falha na gravação.', 'error');
    } finally {
      setRawBusy(false);
    }
  }

  async function handleDownloadServerJson(encrypted: boolean) {
    const cfg = getActiveConfig();
    if (!cfg) {
      pushToast('Nenhum enlace de servidor ativo.', 'error');
      return;
    }
    try {
      const payload = encrypted
        ? await encryptServerConfig(cfg, encryptPass)
        : cfg;
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = encrypted
        ? 'credencial-agente-encriptada.json'
        : 'credencial-agente.json';
      a.click();
      URL.revokeObjectURL(url);
      pushToast(
        encrypted
          ? 'Credencial encriptada (AES-256) emitida.'
          : 'Credencial de rede emitida.',
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Erro ao emitir credencial.', 'error');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-red-600/35 bg-obsidian-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <TerminalIcon className="h-5 w-5 text-red-500" />
            <div>
              <h2 className="font-mono text-sm font-bold uppercase tracking-wider text-white">
                Diretoria Técnica // Nível Ômega
              </h2>
              <div className="font-mono text-[10px] text-zinc-500">
                Auditoria Integral • Atalho: Ctrl + Shift + D
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (adminDrawerOpenSignal.value = false)}
            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 bg-obsidian-950/70 px-5 py-2.5 font-mono text-[11px]">
          {(
            [
              ['access', 'Credenciais'],
              ['operation', 'Expedição'],
              ['simulator', 'Simulador'],
              ['telemetry', 'Telemetria'],
              ['inspector', '{ } Registros'],
              ['credential', 'Emitir Enlace'],
            ] as Array<[AdminTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-2.5 py-1.5 transition ${
                tab === id
                  ? 'border border-red-600/50 bg-red-700/20 text-red-200'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {tab === 'access' && (
            <div className="space-y-5">
              <form
                onSubmit={handleAddUser}
                className="space-y-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-4"
              >
                <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Autorizar Identidade Nominal
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onInput={(e) => setNewEmail((e.target as HTMLInputElement).value)}
                    placeholder="agente@gmail.com"
                    className="rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 font-mono text-xs text-white focus:border-red-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newName}
                    onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
                    placeholder="Codinome ou Nome"
                    className="rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 text-xs text-white focus:border-red-600 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2.5">
                  <select
                    value={newRole}
                    onChange={(e) =>
                      setNewRole((e.target as HTMLSelectElement).value as UserRole)
                    }
                    className="rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 font-mono text-xs text-white"
                  >
                    <option value="player">Agente (Acesso individual)</option>
                    <option value="master">Comando (Mestre da Expedição)</option>
                    <option value="admin">Diretoria (Acesso integral)</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-red-700 px-4 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-red-600"
                  >
                    Autorizar
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  Credenciais Registradas ({accessList.length})
                </div>
                {accessList.map((u) => (
                  <div
                    key={u.email}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-obsidian-950/70 p-3"
                  >
                    <div>
                      <div className="font-semibold text-zinc-100">{u.name}</div>
                      <div className="font-mono text-[11px] text-zinc-400">
                        {u.email}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          void upsertAccessUser(
                            u.email,
                            u.name,
                            (e.target as HTMLSelectElement).value as UserRole,
                            u.active,
                            myEmail
                          )
                        }
                        className="rounded border border-zinc-700 bg-obsidian-900 px-2 py-1 font-mono text-[11px] text-zinc-200"
                      >
                        <option value="player">{ROLE_LABELS.player}</option>
                        <option value="master">{ROLE_LABELS.master}</option>
                        <option value="admin">{ROLE_LABELS.admin}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void upsertAccessUser(
                            u.email,
                            u.name,
                            u.role,
                            !u.active,
                            myEmail
                          )
                        }
                        className={`rounded px-2 py-1 font-mono text-[10px] uppercase ${
                          u.active
                            ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                            : 'border border-zinc-700 bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {u.active ? 'Ativa' : 'Revogada'}
                      </button>
                      {u.email !== myEmail && (
                        <button
                          type="button"
                          onClick={() => void removeAccessUser(u.email)}
                          className="rounded border border-red-600/35 px-2 py-1 font-mono text-[10px] text-red-300 hover:bg-red-600/15"
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'operation' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveOperation}
                className="space-y-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-4"
              >
                <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Parâmetros da Expedição Ativa
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Designação da Operação
                  </label>
                  <input
                    type="text"
                    value={campName}
                    onInput={(e) => setCampName((e.target as HTMLInputElement).value)}
                    className="w-full rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Subtítulo do Terminal
                  </label>
                  <input
                    type="text"
                    value={campSubtitle}
                    onInput={(e) =>
                      setCampSubtitle((e.target as HTMLInputElement).value)
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Estado Global da Membrana
                  </label>
                  <select
                    value={campMembrane}
                    onChange={(e) =>
                      setCampMembrane(
                        (e.target as HTMLSelectElement).value as MembraneState
                      )
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 font-mono text-xs text-white"
                  >
                    {MEMBRANE_STATES.map((m) => (
                      <option key={m} value={m}>
                        {MEMBRANE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-red-700 px-4 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-red-600"
                >
                  Gravar Alterações
                </button>
              </form>

              <div className="space-y-3 rounded-xl border border-zinc-800 bg-obsidian-950 p-4">
                <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Arquivamento e Contingência
                </div>
                <button
                  type="button"
                  onClick={() => void handleExportSnapshot()}
                  className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 font-mono text-xs text-emerald-200 hover:bg-emerald-500/20"
                >
                  Exportar Cópia Integral (.json)
                </button>
                <div className="border-t border-zinc-800 pt-3">
                  <p className="mb-2 text-[11px] text-zinc-500">
                    Para restaurar os metadados da expedição ao estado inicial, digite{' '}
                    <code className="text-red-300">REINICIAR</code>:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={resetConfirm}
                      onInput={(e) =>
                        setResetConfirm((e.target as HTMLInputElement).value)
                      }
                      placeholder="REINICIAR"
                      className="flex-1 rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-1.5 font-mono text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleResetCampaign()}
                      className="rounded-lg border border-red-600/40 bg-red-700/20 px-3 py-1.5 font-mono text-xs text-red-200 hover:bg-red-700/30"
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'simulator' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-600/30 bg-amber-950/20 p-4">
                <div className="flex items-center gap-2 font-mono text-xs uppercase text-amber-200">
                  <ShieldIcon className="h-4 w-4" />
                  Simulação de Interface
                </div>
                <p className="mt-2 text-zinc-300">
                  Emula a visualização de tela de cada nível de credencial sem alterar as permissões reais desta sessão.
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                {(
                  [
                    [null, 'Diretoria (Real)', 'Acesso técnico integral'],
                    ['master', 'Simular Comando', 'Visão de mestre da expedição'],
                    ['player', 'Simular Agente', 'Visão restrita de agente'],
                  ] as Array<[UserRole | null, string, string]>
                ).map(([role, title, desc]) => {
                  const active = simulatedRoleSignal.value === role;
                  return (
                    <button
                      key={String(role)}
                      type="button"
                      onClick={() => {
                        simulatedRoleSignal.value = role;
                        pushToast(`Visualização alterada para: ${title}`, 'info');
                      }}
                      className={`rounded-xl border p-4 text-left transition ${
                        active
                          ? 'border-red-600 bg-red-700/15'
                          : 'border-zinc-800 bg-obsidian-950 hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold text-white">
                        {title}
                      </div>
                      <div className="mt-1 text-[11px] text-zinc-400">{desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'telemetry' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">
                    Leituras
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-emerald-400">
                    {telemetry.reads}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">
                    Gravações
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-amber-400">
                    {telemetry.writes}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">
                    Último Pacote
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-zinc-200">
                    {telemetry.lastPayloadKb} KB
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-zinc-400">
                    <ActivityIcon className="h-3.5 w-3.5 text-emerald-400" />
                    Canais em Tempo Real ({telemetry.activeListeners.length})
                  </span>
                  <button
                    type="button"
                    onClick={resetTelemetryCounters}
                    className="font-mono text-[10px] text-zinc-400 underline hover:text-white"
                  >
                    Zerar contadores
                  </button>
                </div>
                {telemetry.activeListeners.length === 0 ? (
                  <p className="text-zinc-500">Nenhum canal ativo.</p>
                ) : (
                  <ul className="space-y-1 font-mono text-[11px] text-zinc-300">
                    {telemetry.activeListeners.map((l) => (
                      <li
                        key={l.id}
                        className="flex items-center justify-between rounded bg-obsidian-900 px-2.5 py-1.5"
                      >
                        <span>{l.path}</span>
                        <span className="text-[10px] text-zinc-500">
                          {new Date(l.startedAt).toLocaleTimeString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-4 font-mono text-[11px]">
                <div className="text-zinc-400">
                  Base de Arquivos:{' '}
                  <span className="text-emerald-300">
                    {compendiumSignal.value
                      ? `${compendiumSignal.value.counts.total} registros (${compendiumSignal.value.hash})`
                      : 'indisponível'}
                  </span>
                </div>
              </div>

              {telemetry.errors.length > 0 && (
                <div className="rounded-xl border border-red-600/35 bg-red-950/20 p-4">
                  <div className="mb-2 font-mono text-[11px] uppercase text-red-300">
                    Ocorrências Registradas ({telemetry.errors.length})
                  </div>
                  <div className="max-h-44 space-y-1.5 overflow-auto font-mono text-[10px]">
                    {telemetry.errors.map((e, i) => (
                      <div key={i} className="rounded bg-black/40 p-2 text-red-200">
                        [{new Date(e.time).toLocaleTimeString()}] {e.context}:{' '}
                        {e.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'inspector' && (
            <div className="space-y-3">
              <p className="text-zinc-400">
                Inspeção e correção direta de documentos armazenados na base central.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={rawPath}
                  onInput={(e) => setRawPath((e.target as HTMLInputElement).value)}
                  placeholder="campaign/active"
                  className="flex-1 rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-2 font-mono text-xs text-white"
                />
                <button
                  type="button"
                  disabled={rawBusy}
                  onClick={() => void handleLoadRaw()}
                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 font-mono text-xs text-white hover:bg-zinc-700"
                >
                  Consultar
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                {['campaign/active', 'system_settings/global', `access_control/${myEmail}`].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRawPath(preset)}
                      className="rounded border border-zinc-800 bg-obsidian-950 px-2 py-1 text-zinc-400 hover:text-zinc-200"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              <textarea
                rows={14}
                value={rawText}
                onInput={(e) => setRawText((e.target as HTMLTextAreaElement).value)}
                placeholder='Selecione um caminho e clique em "Consultar"...'
                className="w-full rounded-xl border border-zinc-700 bg-obsidian-950 p-3 font-mono text-[11px] text-emerald-300 focus:border-red-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={rawBusy || !rawText.trim()}
                onClick={() => void handleSaveRaw()}
                className="rounded-lg bg-red-700 px-4 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-red-600 disabled:opacity-50"
              >
                Sobrescrever Registro
              </button>
            </div>
          )}

          {tab === 'credential' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-obsidian-950 p-4">
                <div className="flex items-center gap-2 font-mono text-xs uppercase text-zinc-100">
                  <LockIcon className="h-4 w-4 text-emerald-400" />
                  Emissão de Credencial de Rede
                </div>
                <p className="mt-2 text-zinc-400">
                  Gere o arquivo de enlace para distribuição aos agentes autorizados. A opção encriptada protege o arquivo via AES-256-GCM mediante chave definida abaixo.
                </p>

                <div className="mt-4 space-y-3">
                  <input
                    type="password"
                    value={encryptPass}
                    onInput={(e) =>
                      setEncryptPass((e.target as HTMLInputElement).value)
                    }
                    placeholder="Chave de proteção (mínimo 4 caracteres)"
                    className="w-full rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 font-mono text-xs text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={encryptPass.length < 4}
                      onClick={() => void handleDownloadServerJson(true)}
                      className="rounded-lg bg-emerald-700 px-4 py-2 font-mono text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-40"
                    >
                      Emitir Encriptada
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadServerJson(false)}
                      className="rounded-lg border border-zinc-700 px-4 py-2 font-mono text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      Emitir Padrão
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
