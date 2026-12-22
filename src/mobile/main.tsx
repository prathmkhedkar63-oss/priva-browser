import React from 'react';
import ReactDOM from 'react-dom/client';
import '../shared/motion';
import { installMobilePrivaBridge } from './mobilePrivaBridge';
import { installPrivaApiBridge } from './privaApiBridge';
import '../renderer/index.css';
import './mobile.css';
import './stitchTheme.css';
import StitchMobileApp from './StitchMobileApp';
import { AppErrorBoundary } from '../renderer/components/AppErrorBoundary';

if (typeof (window as unknown as { priva?: unknown }).priva === 'undefined') {
  installMobilePrivaBridge();
}
installPrivaApiBridge();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary
      onRecover={() => window.location.reload()}
      message="PRIVA encountered a problem. Restart the app to recover."
    >
      <StitchMobileApp />
    </AppErrorBoundary>
  </React.StrictMode>
);
