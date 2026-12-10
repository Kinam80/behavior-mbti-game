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
    // CSS 원문(`?raw`)을 검사하는 회귀 테스트(styles.worldchecklist.test.ts)가 있어 CSS 처리를 켭니다.
    css: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
