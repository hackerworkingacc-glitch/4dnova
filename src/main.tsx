import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Recover once if an older cached HTML shell references deleted JS/CSS chunks after a deploy
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    const key = '4dnova_chunk_reload';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      window.location.reload();
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
