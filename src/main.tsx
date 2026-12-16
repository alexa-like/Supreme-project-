import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installApiFetchInterceptor, isCapacitorNative } from './utils/api.ts';

installApiFetchInterceptor();

if (
  (import.meta.env.DEV || isCapacitorNative()) &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator
) {
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      void reg.unregister();
    }
  });
}

createRoot(document.getElementById('root')!).render(<App />);
