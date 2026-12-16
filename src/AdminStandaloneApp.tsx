import { useEffect, useState } from 'react';
import { AdminPortal } from './components/admin/AdminPortal';
import { AppUpdateManager } from './components/AppUpdateManager';
import { OfflineIndicator } from './components/OfflineIndicator';
import { registerCapacitorPushBridge } from './utils/pushClient';

export default function AdminStandaloneApp() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [updateCheckTick, setUpdateCheckTick] = useState(0);
  const [appVersionLabel, setAppVersionLabel] = useState('');

  useEffect(() => {
    document.title = 'Supreme Admin | Operations Console';
    void registerCapacitorPushBridge();
  }, []);

  return (
    <>
      <AdminPortal
        adminToken={adminToken}
        standaloneMode={true}
        appVersionLabel={appVersionLabel}
        onCheckAppUpdate={() => setUpdateCheckTick((t) => t + 1)}
        onTokenChange={setAdminToken}
        onBackToStore={() => undefined}
        onCatalogMutated={() => undefined}
      />
      <AppUpdateManager
        target="admin"
        manualCheckTick={updateCheckTick}
        onVersionResolved={setAppVersionLabel}
      />
      <OfflineIndicator />
    </>
  );
}
