import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from 'firebase/auth';
import {
  getSavedFirebaseConfig,
  initFirebaseClient,
  logoutGoogle,
  watchAuth,
} from './firebase/client';
import {
  ensureSingletonCampaign,
  resolveUserAccess,
  subscribeActiveCampaign,
} from './firebase/repository';
import { clearAllListeners } from './firebase/telemetry';
import { loadCompendiumIndex } from './services/compendium';
import {
  accessRecordSignal,
  adminDrawerOpenSignal,
  authUserSignal,
  campaignSignal,
  compendiumErrorSignal,
  compendiumSignal,
  deniedEmailSignal,
  isRealAdminSignal,
  pushToast,
  screenSignal,
  serverProjectIdSignal,
  serverReadySignal,
} from './stores/appStore';
import { AccessDeniedScreen } from './components/AccessDeniedScreen';
import { AdminDebugDrawer } from './components/AdminDebugDrawer';
import { BootScreen } from './components/BootScreen';
import { MainHub } from './components/MainHub';
import { ToastContainer } from './components/ToastContainer';

export function App() {
  const [hasPendingSession, setHasPendingSession] = useState(false);
  const [authChecking, setAuthChecking] = useState(() =>
    Boolean(getSavedFirebaseConfig())
  );
  const campaignUnsubRef = useRef<(() => void) | null>(null);
  const serverReady = serverReadySignal.value;

  useEffect(() => {
    void loadCompendiumIndex()
      .then((idx) => {
        compendiumSignal.value = idx;
      })
      .catch((err) => {
        compendiumErrorSignal.value =
          err instanceof Error ? err.message : 'Falha ao carregar base de arquivos.';
      });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        if (isRealAdminSignal.value) {
          e.preventDefault();
          adminDrawerOpenSignal.value = !adminDrawerOpenSignal.value;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const saved = getSavedFirebaseConfig();
    if (!saved) {
      setAuthChecking(false);
      return;
    }

    setAuthChecking(true);
    void initFirebaseClient(saved)
      .then(() => {
        serverReadySignal.value = true;
        serverProjectIdSignal.value = saved.projectId;
      })
      .catch(() => {
        serverReadySignal.value = false;
        setAuthChecking(false);
      });
  }, []);

  useEffect(() => {
    if (!serverReady) {
      setHasPendingSession(false);
      if (!getSavedFirebaseConfig()) {
        setAuthChecking(false);
      }
      return;
    }
    setAuthChecking(true);
    const unsub = watchAuth((user) => {
      authUserSignal.value = user;
      setHasPendingSession(Boolean(user));
      setAuthChecking(false);
    });
    return () => unsub();
  }, [serverReady]);

  useEffect(() => {
    return () => {
      if (campaignUnsubRef.current) campaignUnsubRef.current();
      clearAllListeners();
    };
  }, []);

  async function finalizeSessionEntry(user: User) {
    if (!user.email) {
      pushToast('Não foi possível validar o endereço da credencial.', 'error');
      return;
    }

    const access = await resolveUserAccess(
      user.email,
      user.displayName || user.email.split('@')[0]
    );

    if (!access) {
      deniedEmailSignal.value = user.email;
      await logoutGoogle();
      authUserSignal.value = null;
      accessRecordSignal.value = null;
      screenSignal.value = 'access_denied';
      return;
    }

    accessRecordSignal.value = access;

    if (access.role === 'admin' || access.role === 'master') {
      try {
        await ensureSingletonCampaign();
      } catch {
        void 0;
      }
    }

    if (campaignUnsubRef.current) campaignUnsubRef.current();
    campaignUnsubRef.current = subscribeActiveCampaign((camp) => {
      campaignSignal.value = camp;
    });

    screenSignal.value = 'hub';
    pushToast(`Sessão autorizada. Bem-vindo, ${access.name}.`, 'success');
  }

  const screen = screenSignal.value;

  return (
    <>
      {screen === 'boot' && (
        <BootScreen
          hasPendingSession={hasPendingSession}
          authChecking={authChecking}
          onAuthenticated={finalizeSessionEntry}
        />
      )}
      {screen === 'access_denied' && <AccessDeniedScreen />}
      {screen === 'hub' && <MainHub />}
      <AdminDebugDrawer />
      <ToastContainer />
    </>
  );
}
