import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// React plugin을 명시해 JSX 변환 및 HMR 지원을 활성화한다.
export default defineConfig({
  plugins: [react()],
});
