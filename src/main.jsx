import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import { initUiParticles } from './ui/uiParticles.js';
import { initStage } from './ui/stage/stage.js';
import { startPresence } from './account/presence.js';
import { startCrazyGames } from './account/crazygames.js';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

initUiParticles();
initStage();
startPresence();
startCrazyGames();
