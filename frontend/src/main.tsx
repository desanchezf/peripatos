import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { installPasteToFileInputs } from "./lib/pasteFiles";
import { installPwa } from "./pwa";
import "./theming/tailwind.css";
import "./index.css";

// Ctrl+V / ⌘+V en cualquier campo de fichero (fotos, capturas, adjuntos).
installPasteToFileInputs();
// WebApp: service worker y color de la barra de estado (src/pwa.ts).
installPwa();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
