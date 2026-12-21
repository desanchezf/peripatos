import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { installPasteToFileInputs } from "./lib/pasteFiles";
import "./theming/tailwind.css";
import "./index.css";

// Ctrl+V / ⌘+V en cualquier campo de fichero (fotos, capturas, adjuntos).
installPasteToFileInputs();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
