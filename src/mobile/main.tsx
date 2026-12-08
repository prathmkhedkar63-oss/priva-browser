import React from 'react';
import ReactDOM from 'react-dom/client';
import { installMobilePrivaBridge } from './mobilePrivaBridge';
import '../renderer/index.css';
import './mobile.css';
import MobileApp from './MobileApp';

installMobilePrivaBridge();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MobileApp />
  </React.StrictMode>
);
