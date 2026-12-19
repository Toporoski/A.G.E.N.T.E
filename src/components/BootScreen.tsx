import { useEffect, useState } from 'preact/hooks';
import type { User } from 'firebase/auth';
import type { EncryptedServerFile, FirebaseClientConfig } from '../types';
import { TERMINAL_ACRONYM, TERMINAL_MEANING } from '../constants/labels';
import {
  clearSavedFirebaseConfig,
  initFirebaseClient,
  loginWithGoogle,
  logoutGoogle,
  saveFirebaseConfig,
} from '../firebase/client';
import { decryptServerConfig } from '../security/crypto';
import { parseServerConfigText } from '../security/sanitize';
import { unlockBrowserAudio } from '../services/audioUnlock';
import {
  audioUnlockedSignal,
  authUserSignal,
  campaignSignal,
  pushToast,
  serverProjectIdSignal,
  serverReadySignal,
} from '../stores/appStore';
import { LockIcon, ShieldIcon, TerminalIcon, UploadIcon } from './Icons';

const BOOT_SEQUENCE_LINES = [
  'ORDO REALITAS // NÚCLEO DE OPERAÇÕES E INTELIGÊNCIA',
  'INICIALIZANDO PROTOCOLO A.G.E.N.T.E — ENLACE SEGURO',
  'VERIFICAÇÃO DE INTEGRIDADE DA MEMBRANA: CONCLUÍDA',
  'AGUARDANDO AUTENTICAÇÃO NOMINAL DE CREDENCIAL.',
];

interface BootScreenProps {
  onAuthenticated: (user: User) => Promise<void>;
  hasPendingSession: boolean;
  authChecking: boolean;
}

export function BootScreen({
  onAuthenticated,
  hasPendingSession,
  authChecking,
}: BootScreenProps) {
  const [visibleLines, setVisibleLines] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingEncrypted, setPendingEncrypted] =
    useState<EncryptedServerFile | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [entering, setEntering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const serverReady = serverReadySignal.value;
  const projectId = serverProjectIdSignal.value;
  const subtitle = campaignSignal.value.terminalSubtitle || TERMINAL_MEANING;

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (prefersReduced) {
      setVisibleLines(BOOT_SEQUENCE_LINES.length);
      return;
    }
    let idx = 0;
    const timer = window.setInterval(() => {
      idx += 1;
      setVisibleLines(idx);
      if (idx >= BOOT_SEQUENCE_LINES.length) {
        window.clearInterval(timer);
      }
    }, 340);
    return () => window.clearInterval(timer);
  }, []);

  async function applyConfig(cfg: FirebaseClientConfig) {
    await initFirebaseClient(cfg);
    saveFirebaseConfig(cfg);
    serverReadySignal.value = true;
    serverProjectIdSignal.value = cfg.projectId;
    setPendingEncrypted(null);
    setDecryptPassword('');
    setErrorMsg(null);
    pushToast('Enlace com o servidor da Ordem estabelecido.', 'success');
  }

  async function handleFile(file: File) {
    setErrorMsg(null);
    try {
      const text = await file.text();
      const parsed = parseServerConfigText(text);
      if (parsed.kind === 'encrypted') {
        setPendingEncrypted(parsed.envelope);
        pushToast('Credencial encriptada detectada. Insira a chave de desbloqueio.', 'info');
        return;
      }
      setBusy(true);
      await applyConfig(parsed.config);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha na leitura da credencial.';
      setErrorMsg(msg);
      pushToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDecryptSubmit(e: Event) {
    e.preventDefault();
    if (!pendingEncrypted) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const config = await decryptServerConfig(pendingEncrypted, decryptPassword);
      await applyConfig(config);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao desbloquear credencial.';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  }

  function downloadTemplateJson() {
    const template: FirebaseClientConfig = {
      apiKey: 'API_KEY',
      authDomain: 'project-id.firebaseapp.com',
      projectId: 'project-id',
      storageBucket: 'project-id.firebasestorage.app',
      messagingSenderId: '000000000000',
      appId: '1:000000000000:web:0000000000000000',
    };
    const blob = new Blob([JSON.stringify(template, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'credencial-agente.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDisconnectServer() {
    void logoutGoogle();
    clearSavedFirebaseConfig();
    serverReadySignal.value = false;
    serverProjectIdSignal.value = '';
    authUserSignal.value = null;
    setPendingEncrypted(null);
    pushToast('Enlace local revogado deste terminal.', 'warning');
  }

  async function handleSwitchAccount() {
    setErrorMsg(null);
    await logoutGoogle();
    authUserSignal.value = null;
    pushToast('Sessão local encerrada. Selecione outra credencial.', 'info');
  }

  async function handleStartSession() {
    if (!serverReady) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const unlocked = await unlockBrowserAudio();
      audioUnlockedSignal.value = unlocked;

      const signedUser =
        hasPendingSession && authUserSignal.value
          ? authUserSignal.value
          : await loginWithGoogle(keepSignedIn);

      authUserSignal.value = signedUser;

      setEntering(true);
      await new Promise((r) => setTimeout(r, 380));
      await onAuthenticated(signedUser);
    } catch (err) {
      setEntering(false);
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Autenticação interrompida antes da verificação de identidade.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('Origem deste terminal não autorizada pelo servidor central.');
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Falha na autenticação nominal.'
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-obsidian-950 bg-tactical-grid px-4 py-10 transition-opacity duration-500 ${
        entering ? 'opacity-0 scale-[1.01]' : 'opacity-100'
      }`}
    >
      <div className="crt-scanlines fixed inset-0 z-10" />
      <div
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            'radial-gradient(circle at center, transparent 30%, rgba(0,0,0,0.88) 100%)',
        }}
      />

      <div className="relative z-20 w-full max-w-xl">
        <div className="mb-5 rounded-lg border border-zinc-800/90 bg-obsidian-900/95 p-3.5 font-mono text-[11px] text-zinc-400 shadow-lg">
          <div className="mb-2 flex items-center justify-between border-b border-zinc-800/80 pb-2 text-[10px] uppercase tracking-widest text-zinc-500">
            <span className="flex items-center gap-1.5">
              <TerminalIcon className="h-3.5 w-3.5 text-red-600" />
              TERMINAL CLASSIFICADO // ORDO REALITAS
            </span>
            <span className="flex items-center gap-1.5 text-emerald-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              ENLACE ATIVO
            </span>
          </div>
          <div className="space-y-1">
            {BOOT_SEQUENCE_LINES.slice(0, visibleLines).map((line, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="text-red-600/80">&gt;</span>
                <span
                  className={
                    i === BOOT_SEQUENCE_LINES.length - 1 ? 'text-zinc-200' : 'text-zinc-400'
                  }
                >
                  {line}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-obsidian-900/95 p-7 shadow-2xl shadow-black/90 backdrop-blur sm:p-9">
          <div className="text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded border border-red-600/35 bg-red-950/40 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-red-300">
              <ShieldIcon className="h-3 w-3" />
              Uso Restrito // Ordo Realitas
            </div>

            <h1
              data-text={TERMINAL_ACRONYM}
              className="terminal-title-glitch font-mono text-4xl font-bold tracking-[0.24em] indent-[0.24em] text-zinc-50 sm:text-5xl"
            >
              {TERMINAL_ACRONYM}
            </h1>
            <p className="mx-auto mt-3 whitespace-nowrap font-mono text-[8.5px] uppercase tracking-[0.04em] text-zinc-400 sm:text-[10px] sm:tracking-[0.08em]">
              {subtitle}
            </p>
          </div>

          <div className="my-7 h-px bg-gradient-to-r from-transparent via-zinc-700/80 to-transparent" />

          {!serverReady ? (
            <div className="space-y-4">
              {pendingEncrypted ? (
                <form
                  onSubmit={handleDecryptSubmit}
                  className="space-y-3 rounded-lg border border-red-600/30 bg-obsidian-950 p-4"
                >
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-red-300">
                    <LockIcon className="h-4 w-4" />
                    Credencial Encriptada (AES-256)
                  </div>
                  <p className="text-xs text-zinc-400">
                    Insira a chave de segurança fornecida pela Diretoria para estabelecer conexão com o servidor da Ordem.
                  </p>
                  <input
                    type="password"
                    value={decryptPassword}
                    onInput={(e) =>
                      setDecryptPassword((e.target as HTMLInputElement).value)
                    }
                    placeholder="Chave de desbloqueio..."
                    className="w-full rounded-lg border border-zinc-700 bg-obsidian-900 px-3 py-2 font-mono text-sm text-zinc-100 focus:border-red-600 focus:outline-none"
                    required
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 rounded-lg bg-red-700 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-red-600 disabled:opacity-50"
                    >
                      {busy ? 'Validando chave...' : 'Estabelecer Enlace'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingEncrypted(null);
                        setDecryptPassword('');
                      }}
                      className="rounded-lg border border-zinc-700 px-3 py-2 font-mono text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const file = e.dataTransfer?.files?.[0];
                      if (file) void handleFile(file);
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition ${
                      isDragging
                        ? 'border-red-500 bg-red-950/25'
                        : 'border-zinc-700/80 bg-obsidian-950/70 hover:border-zinc-500'
                    }`}
                  >
                    <UploadIcon className="mb-2.5 h-6 w-6 text-red-500" />
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-200">
                      Carregar Credencial de Rede (.json)
                    </span>
                    <span className="mt-1.5 text-[11px] text-zinc-500">
                      Arraste o arquivo de configuração fornecido pela Diretoria da Ordo Realitas.
                    </span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const file = (e.target as HTMLInputElement).files?.[0];
                        if (file) void handleFile(file);
                      }}
                    />
                  </label>

                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    <span>Protocolo de enlace fechado</span>
                    <button
                      type="button"
                      onClick={downloadTemplateJson}
                      className="text-zinc-400 underline decoration-zinc-700 hover:text-zinc-200"
                    >
                      Modelo de credencial
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-obsidian-950 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                      Nó de Rede Vinculado
                    </div>
                    <div className="font-mono text-xs text-zinc-200">
                      {projectId}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnectServer}
                  className="rounded border border-zinc-800 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:border-red-600/50 hover:text-red-300"
                >
                  Revogar Nó
                </button>
              </div>

              {hasPendingSession && authUserSignal.value?.email ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-obsidian-950/80 px-4 py-2.5 font-mono text-[11px]">
                  <span className="truncate text-zinc-300">
                    Credencial ativa:{' '}
                    <strong className="text-zinc-100">{authUserSignal.value.email}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={busy || authChecking}
                    onClick={() => void handleSwitchAccount()}
                    className="shrink-0 text-[10px] uppercase tracking-wider text-zinc-400 underline decoration-zinc-700 hover:text-zinc-200 disabled:opacity-50"
                  >
                    Trocar conta
                  </button>
                </div>
              ) : (
                !authChecking && (
                  <label className="flex cursor-pointer select-none items-center gap-2.5 font-mono text-[11px] text-zinc-400">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(e) =>
                        setKeepSignedIn((e.target as HTMLInputElement).checked)
                      }
                      className="h-3.5 w-3.5 rounded border-zinc-700 bg-obsidian-950 accent-red-700"
                    />
                    <span>Manter credencial salva neste terminal</span>
                  </label>
                )
              )}

              <button
                type="button"
                disabled={busy || authChecking}
                onClick={() => void handleStartSession()}
                className="w-full rounded-lg border border-red-600/70 bg-gradient-to-r from-red-800 via-red-700 to-red-800 px-6 py-4 font-mono text-xs font-bold uppercase tracking-[0.2em] text-white shadow-lg shadow-red-950/70 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                <span className="flex items-center justify-center gap-2.5">
                  <TerminalIcon className="h-4 w-4" />
                  {authChecking
                    ? 'Verificando sessão...'
                    : busy
                      ? 'Verificando credencial nominal...'
                      : hasPendingSession
                        ? 'Continuar Sessão no A.G.E.N.T.E'
                        : 'Iniciar Sessão no A.G.E.N.T.E'}
                </span>
              </button>

              <p className="text-center font-mono text-[10px] leading-relaxed text-zinc-500">
                Terminal monitorado pela Ordo Realitas — sessões sob registro nominal.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-red-600/40 bg-red-950/40 p-3 font-mono text-xs text-red-200">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="mt-4 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-600">
          ORDO REALITAS // DIRETORIA DE INTELIGÊNCIA E CONTENÇÃO
        </div>
      </div>
    </div>
  );
}
