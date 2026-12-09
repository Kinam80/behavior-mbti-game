/**
 * 테스트에서만 쓰는 최소한의 Node 타입 — `npm run build` 의 tsc 가 통과하도록.
 *
 * 이 앱은 브라우저 앱이라 Node 타입 패키지(@types/node)를 넣지 않습니다.
 * 파일 검사 테스트(`src/lib/taerinAudio.test.ts`)가 쓰는 함수만 적어 둡니다.
 */

declare module "node:fs" {
  interface FileLike {
    readonly length: number;
    subarray(start: number, end: number): {
      readonly [index: number]: number;
      toString(encoding?: string): string;
    };
    toString(encoding?: string): string;
  }
  export function readFileSync(path: string | URL): FileLike;
  export function statSync(path: string | URL): { readonly size: number };
}
