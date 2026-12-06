#!/usr/bin/env node
/**
 * GitHub Pages 배포 스크립트 (워크플로 없이 1줄).
 *
 *   npm run deploy:gh-pages
 *
 * 동작:
 *   1) `npm run build` 로 dist/ 생성 (타입 체크 + vite build + 안내 페이지 정적 HTML)
 *   2) dist/ 를 그대로 `gh-pages` 브랜치(orphan)로 force push
 *   3) 배포 주소 출력
 *
 * GitHub Actions 워크플로를 쓰지 않으므로 `.github/workflows/` 쓰기 권한이 없는
 * 환경(GitHub App 등)에서도 배포할 수 있습니다.
 */
import { execFileSync, execSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BRANCH = process.env.PAGES_BRANCH?.trim() || "gh-pages";
const REMOTE = process.env.PAGES_REMOTE?.trim() || "origin";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function step(message) {
  console.log(`\n▶ ${message}`);
}

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function fail(message) {
  console.error(`\n❌ ${message}`);
  process.exit(1);
}

let tmp = null;
try {
  step("빌드 (npm run build)");
  execSync("npm run build", { cwd: ROOT, stdio: "inherit" });

  const dist = join(ROOT, "dist");
  if (!existsSync(join(dist, "index.html"))) fail("dist/index.html 이 없습니다. 빌드 결과를 확인하세요.");

  // 커스텀 도메인: public/CNAME 이 dist/CNAME 으로 복사되었는지 확인합니다.
  // 이 파일이 gh-pages 루트에 없으면 GitHub Pages 가 커스텀 도메인 연결을 풀어 버립니다.
  const cnamePath = join(dist, "CNAME");
  const customDomain = existsSync(cnamePath) ? readFileSync(cnamePath, "utf8").trim() : "";
  if (customDomain) {
    console.log(`  커스텀 도메인: ${customDomain} (dist/CNAME)`);
  } else {
    console.warn("  ⚠ dist/CNAME 이 없습니다. public/CNAME(커스텀 도메인)이 빌드에 포함되는지 확인하세요.");
  }

  // GitHub Pages 의 Jekyll 처리를 끄면 `_` 로 시작하는 파일도 그대로 올라갑니다.
  writeFileSync(join(dist, ".nojekyll"), "");

  step("원격 주소 확인");
  let remoteUrl;
  try {
    remoteUrl = git(ROOT, ["remote", "get-url", REMOTE]);
  } catch {
    fail(`git 원격 '${REMOTE}' 을 찾을 수 없습니다. (git remote -v 로 확인)`);
  }
  console.log(`  ${REMOTE} → ${remoteUrl}`);

  step(`dist/ → ${BRANCH} 브랜치 준비`);
  tmp = mkdtempSync(join(tmpdir(), "bmg-pages-"));
  cpSync(dist, tmp, { recursive: true });
  git(tmp, ["init", "-q"]);
  git(tmp, ["symbolic-ref", "HEAD", `refs/heads/${BRANCH}`]);
  git(tmp, ["add", "-A"]);

  let userName = "behavior-mbti-game deploy";
  let userEmail = "deploy@users.noreply.github.com";
  try {
    userName = git(ROOT, ["config", "user.name"]) || userName;
    userEmail = git(ROOT, ["config", "user.email"]) || userEmail;
  } catch {
    // 설정이 없으면 기본값으로 커밋합니다.
  }

  const message = process.env.PAGES_MESSAGE?.trim() || `deploy: ${new Date().toISOString()}`;
  git(tmp, ["-c", `user.name=${userName}`, "-c", `user.email=${userEmail}`, "commit", "-q", "-m", message]);

  step(`${BRANCH} 브랜치 push (force)`);
  git(tmp, ["push", "--force", remoteUrl, `HEAD:${BRANCH}`]);

  const match = remoteUrl.match(/github\.com[:/]+([^/]+)\/([^/.]+?)(?:\.git)?$/);
  const pagesUrl = match
    ? `https://${match[1].toLowerCase()}.github.io/${match[2]}/`
    : null;

  if (customDomain) {
    console.log(`\n✅ 배포 완료: https://${customDomain}/`);
    if (pagesUrl) console.log(`   (기본 Pages 주소 ${pagesUrl} 는 커스텀 도메인으로 리다이렉트됩니다)`);
  } else if (pagesUrl) {
    console.log(`\n✅ 배포 완료: ${pagesUrl}`);
  } else {
    console.log("\n✅ 배포 완료 (설정된 Pages 주소로 확인하세요)");
  }
  console.log("   GitHub Pages 반영까지 보통 1~2분 걸립니다.");
  console.log("   처음 한 번만 저장소 Settings → Pages 에서 Branch 를 gh-pages / (root) 로 지정하면 됩니다.");
} catch (error) {
  console.error(`\n❌ 배포 실패: ${error?.message ?? error}`);
  process.exitCode = 1;
} finally {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}
