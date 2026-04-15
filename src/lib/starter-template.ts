export const STARTER_FILES: Record<string, string> = {
  "/App.tsx": `export default function App() {
  return (
    <div style={{ fontFamily: "system-ui", padding: 48, textAlign: "center" }}>
      <h1 style={{ fontSize: 40, marginBottom: 8 }}>Hello from Copable</h1>
      <p style={{ color: "#555" }}>Tell the assistant what to build.</p>
    </div>
  );
}
`,
  "/index.tsx": `import { createRoot } from "react-dom/client";
import App from "./App";

const root = createRoot(document.getElementById("root")!);
root.render(<App />);
`,
  "/styles.css": `* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, sans-serif; }
`,
};

export const STARTER_ENTRY = "/App.tsx";
