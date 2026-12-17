import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import './styles.css';

const qc = new QueryClient({ defaultOptions: { queries: { retry: (count, err: any) => (err?.status >= 400 && err?.status < 500 ? false : count < 2), refetchOnWindowFocus: false } } });

// Demo build (public share link): the mock API runs in-browser, no backend needed.
const isDemo = (import.meta as any).env?.VITE_DEMO === '1';

// Apply saved theme before first paint (no flash)
try {
  const savedTheme = localStorage.getItem('scg_theme');
  document.body.dataset.theme = savedTheme || (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
} catch { document.body.dataset.theme = 'dark'; }

async function start() {
  if (isDemo) {
    const { installDemoMock } = await import('./mock/browser');
    installDemoMock();
  }
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <QueryClientProvider client={qc}><App /></QueryClientProvider>
    </React.StrictMode>,
  );
}
void start();
