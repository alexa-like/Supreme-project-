import { useEffect, useState } from 'react';
import { AdminPortal } from './components/admin/AdminPortal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { registerCapacitorPushBridge } from './utils/pushClient';

export default function AdminStandaloneApp() {
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Supreme Admin | Operations Console';
    void registerCapacitorPushBridge();
  }, []);

  return (
    <>
      <AdminPortal
        adminToken={adminToken}
        standaloneMode={true}
        onTokenChange={setAdminToken}
        onBackToStore={() => undefined}
        onCatalogMutated={() => undefined}
      />
      <OfflineIndicator />
    </>
  );
}
