import "@fontsource/silkscreen/latin-400.css";
import "@fontsource/silkscreen/latin-700.css";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/pixelify-sans/latin-600.css";
import "@fontsource/pixelify-sans/latin-700.css";
import "./tokens.css";
import "./bd.css";
import { startBd } from './ui';

// El SW de Garden Crawler cubre esta carpeta: se le pide actualizarse y, si cambia, se recarga una vez
// para no quedar en una versión vieja guardada.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (sessionStorage.getItem('bd.recargado')) return;
    sessionStorage.setItem('bd.recargado', '1');
    location.reload();
  });
  void navigator.serviceWorker.getRegistration().then((r) => r?.update());
}

startBd(document.getElementById('app')!);
