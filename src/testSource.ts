/**
 * 검사용 — 소스 파일을 문자열로 읽습니다(규칙이 코드에 남아 있는지 확인).
 * vitest 의 `import.meta.glob` 로 묶어 두어 브라우저·node 어느 쪽에서도 안전합니다.
 */
const sources = import.meta.glob(["./{lib,components}/**/*.{ts,tsx}", "./styles.css", "./*.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export function readSource(relative: string): string {
  const key = relative.startsWith("./") ? relative : `./${relative}`;
  const hit = sources[key] ?? sources[key.replace("./lib/", "./").replace("./components/", "./")];
  if (typeof hit === "string") return hit;
  throw new Error(`검사용 소스를 찾지 못했습니다: ${relative}`);
}
