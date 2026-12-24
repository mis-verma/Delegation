import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installTapHaptics } from './lib/haptics';
import { installAlarmToneUnlock } from './features/checklist/instance/useAlarmTone';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/ibm-plex-sans/index.css';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/josefin-sans/index.css';
import '@fontsource-variable/noto-sans-devanagari/index.css';
import './index.css';
import { LazyMotion } from 'framer-motion';
import App from './App.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from './components/ui/tooltip.tsx';
import { Toaster } from './components/ui/sonner.tsx';
import { ConfirmDialogProvider } from "./components/confirmDialog"
import { handleQueryRetry, queryRetryDelay } from './lib/queryHelpers.ts';
import { registerServiceWorker } from './lib/pwa.ts';
import { listenForInstallPrompt } from './lib/installPrompt';
import { trackScreenGap } from './lib/screenGap';
import { OfflineBanner } from './components/offlineBanner/OfflineBanner.tsx';

const loadMotionFeatures = () => import('./lib/motionFeatures').then((m) => m.default);

const queryClient = new QueryClient({
  defaultOptions: {

    queries: { staleTime: 30_000, retry: handleQueryRetry, retryDelay: queryRetryDelay },
  },
});

// Zod loads lazily with the forms. Seed its global config (it keeps any value already there) so it skips its
// `new Function` speed probe, which the Content-Security-Policy would otherwise report on every form page.
Object.assign(globalThis, { __zod_globalConfig: { jitless: true } });

registerServiceWorker();
listenForInstallPrompt();
trackScreenGap();

if (import.meta.env.DEV) {
  document.body.classList.add('debug-screens');
}

installTapHaptics();
installAlarmToneUnlock();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>
            <ConfirmDialogProvider>
              <LazyMotion features={loadMotionFeatures}>
                <App />
              </LazyMotion>
            </ConfirmDialogProvider>

            <OfflineBanner />
            <Toaster />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);