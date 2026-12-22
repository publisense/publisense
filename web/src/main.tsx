import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { getSupabase, hasSupabaseConfig, syncAnalyticsExclusionFromUrl } from './api';
import { App } from './App';
import { Providers } from './Providers';
import { readHomeBootstrap } from './home/homeBootstrap';
import { rootErrorOptions, scheduleMonitoring } from './lib/monitoring';
import './styles/app.css';

syncAnalyticsExclusionFromUrl();
scheduleMonitoring();

// Create the client before React mounts, so a reset link's #type=recovery is seen
// while it is still in the URL (docs/deferred.md D-014).
if (hasSupabaseConfig) getSupabase();

const root = document.getElementById('root');
if (!root) throw new Error('#root missing from index.html');

const bootstrap = readHomeBootstrap();

createRoot(root, rootErrorOptions).render(
  <StrictMode>
    <Providers analytics bootstrap={bootstrap}>
      <App />
    </Providers>
  </StrictMode>,
);
