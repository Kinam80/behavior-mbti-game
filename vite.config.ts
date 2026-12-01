import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // 상대 경로 base: 어떤 경로에 올려도 정적 파일을 그대로 열 수 있습니다.
  base: "./",
  // 로컬에서만 열리도록 루프백에 고정 (필요하면 0.0.0.0으로 바꿔 같은 네트워크 기기에서 접속)
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
