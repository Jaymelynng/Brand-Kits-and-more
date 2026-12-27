import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
// Kit layout must follow shared utilities, even on direct assets and overview links.
import "./components/LogoWorkbench.css";

createRoot(document.getElementById("root")!).render(<App />);
