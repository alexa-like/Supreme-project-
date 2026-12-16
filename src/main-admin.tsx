import { createRoot } from 'react-dom/client';
import AdminStandaloneApp from './AdminStandaloneApp.tsx';
import './index.css';
import { installApiFetchInterceptor } from './utils/api.ts';

installApiFetchInterceptor();

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      void reg.unregister();
    }
  });
}

createRoot(document.getElementById('root')!).render(<AdminStandaloneApp />);
