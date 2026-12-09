import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * 🎵 지도 소리 — 전자음(오실레이터)이 아니라 실제 녹음 음원을 쓰는지 지킨다.
 *
 * - `public/taerin-audio/` 에 실제 mp3 파일이 있어야 배포에도 함께 올라간다
 * - 파일 하나가 수십 KB 정도로 가볍다
 * - 소리 코드가 다시 오실레이터를 만들지 않는다
 * - 출처·라이선스(CC0)를 README 에 남긴다
 */

const AUDIO_DIR = new URL("../../public/taerin-audio/", import.meta.url);

const file = (name: string) => new URL(name, AUDIO_DIR);

const FILES = [
  "cat-meow.mp3",
  "dog-bark.mp3",
  "elephant-trumpet.mp3",
  "gorilla-grunt.mp3",
  "santa-bells.mp3",
  "gift-chime.mp3",
  "mulbora-boing.mp3",
];

describe("지도 실제 음원", () => {
  it.each(FILES)("%s 는 작은 mp3 파일이다", (name) => {
    const path = file(name);
    const stat = statSync(path);
    expect(stat.size).toBeGreaterThan(3_000);
    expect(stat.size).toBeLessThan(45_000);

    const head = readFileSync(path).subarray(0, 3);
    const isId3 = head.toString("latin1") === "ID3";
    const isFrame = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
    expect(isId3 || isFrame).toBe(true);
  });

  it("소리 코드는 오실레이터로 전자음을 만들지 않는다", () => {
    const source = readFileSync(new URL("./taerinTownAudio.ts", import.meta.url)).toString("utf8");
    expect(source).not.toContain("createOscillator");
    expect(source).not.toContain("AudioContext");
    // 실제 음원과 음성 합성을 씁니다
    expect(source).toContain("new Audio(");
    expect(source).toContain("speechSynthesis");
    for (const name of FILES) expect(source).toContain(name);
  });

  it("출처와 CC0 라이선스를 README 에 적어 둔다", () => {
    const readme = readFileSync(file("README.md")).toString("utf8");
    expect(readme).toContain("CC0");
    expect(readme).toContain("commons.wikimedia.org");
    expect(readme).toContain("freesound.org");
    for (const name of FILES) expect(readme).toContain(name);
  });
});
