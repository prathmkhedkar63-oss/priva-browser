import React from 'react';
import ReactDOM from 'react-dom/client';
import '../shared/motion';
import { installMobilePrivaBridge } from './mobilePrivaBridge';
import '../renderer/index.css';
import './mobile.css';
import MobileApp from './MobileApp';
import { AppErrorBoundary } from '../renderer/components/AppErrorBoundary';

installMobilePrivaBridge();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary
      onRecover={() => window.location.reload()}
      message="PRIVA encountered a problem. Restart the app to recover."
    >
      <MobileApp />
    </AppErrorBoundary>
  </React.StrictMode>
);
