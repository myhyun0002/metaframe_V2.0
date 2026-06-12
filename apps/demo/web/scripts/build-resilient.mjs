/*
 * 데모 production build 래퍼 — Next build 의 비결정적 워커 레이스만 한정해 재시도한다.
 *
 * 배경(실측): `next build` 의 "Collecting page data" 단계가 멀티 워커로 컴파일된 페이지 모듈을 require 할 때,
 * webpack 의 디스크 쓰기와 워커의 읽기가 가끔 엇갈려 "Cannot find module for page: /_document" 류로 실패한다
 * (클린 빌드에서도 ~15% 비결정·실패 페이지는 매번 다름). Next 15.3·15.5 공통이고 experimental.cpus 로도 안 잡히는
 * 업스트림 transient 다(버전 회귀 아님). 빌드 게이트(demo:check)가 이 잡음으로 깨지지 않게 한다.
 *
 * 동작: `next build` 를 돌려 성공이면 종료. 실패면 출력이 그 transient 시그니처와 일치할 때만 산출물을 비우고
 * 재시도한다(최대 MAX_ATTEMPTS). 타입 에러·컴파일 에러 등 시그니처가 다른 진짜 실패는 재시도 없이 즉시 그대로
 * 종료한다 — 진짜 결함을 절대 가리지 않는다.
 *
 * 산출물 분리: build 는 NEXT_DIST_DIR=.next-build 로 돌려 dev(next dev·.next)와 다른 폴더를 쓴다. 같은 폴더를
 * 공유하면 dev 가 켜진 채 build 게이트를 돌릴 때 매니페스트가 서로 손상되므로, 분리해 dev 와 영구히 안 겹치게 한다.
 */
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
// build 전용 산출물 디렉터리(dev 의 .next 와 분리). next.config 의 distDir 도 이 env 를 읽는다.
const distDirName = '.next-build';
const nextDir = join(appDir, distDirName);

// 재시도해도 되는 transient 빌드 레이스의 시그니처(이것 외엔 진짜 실패로 보고 즉시 종료).
const TRANSIENT_SIGNATURES = [
  'Cannot find module for page',
  'Failed to collect page data',
  'PageNotFoundError',
];

const MAX_ATTEMPTS = 4;

function isTransient(output) {
  return TRANSIENT_SIGNATURES.some((sig) => output.includes(sig));
}

let lastOutput = '';
for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
  // 매 시도 전 산출물을 비워 클린 빌드를 보장한다(레이스는 클린에서도 나므로 상태 누적을 차단).
  rmSync(nextDir, { recursive: true, force: true });

  const run = spawnSync('next', ['build'], {
    cwd: appDir,
    encoding: 'utf8',
    // next.config 의 distDir 이 이 값을 읽어 산출물을 .next-build 로 보낸다(dev 의 .next 와 분리).
    env: { ...process.env, NEXT_DIST_DIR: distDirName },
  });
  lastOutput = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  process.stdout.write(run.stdout ?? '');
  process.stderr.write(run.stderr ?? '');

  if (run.status === 0) {
    if (attempt > 1) console.log(`\n[build-resilient] ${attempt}번째 시도에서 성공(앞 ${attempt - 1}회는 빌드 워커 레이스).`);
    process.exit(0);
  }

  // 시그니처가 다른 실패 = 진짜 결함 → 재시도 없이 그대로 종료.
  if (!isTransient(lastOutput)) {
    console.error('\n[build-resilient] transient 가 아닌 빌드 실패 — 재시도하지 않고 종료한다.');
    process.exit(run.status ?? 1);
  }

  console.error(`\n[build-resilient] 빌드 워커 레이스 감지(시도 ${attempt}/${MAX_ATTEMPTS}) — .next 비우고 재시도.`);
}

console.error(`\n[build-resilient] ${MAX_ATTEMPTS}회 모두 빌드 워커 레이스로 실패 — 환경 점검 필요.`);
process.exit(1);
