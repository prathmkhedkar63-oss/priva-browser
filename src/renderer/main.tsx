import React from 'react';
import ReactDOM from 'react-dom/client';
import '../shared/motion';
import '@shared/privaApi';
import App from './App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary
      onRecover={() => window.location.reload()}
      message="PRIVA encountered a problem. Restart the app to recover."
    >
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
