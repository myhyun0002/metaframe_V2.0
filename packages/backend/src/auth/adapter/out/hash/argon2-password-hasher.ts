import * as argon2 from 'argon2';
import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '../../../domain/port/out/password-hasher';

/**
 * PasswordHasher 포트의 argon2 구현 — argon2id·라이브러리 기본 파라미터로 해시·검증한다.
 *
 * 역할: 비밀번호 해시의 유일한 알고리즘 지점. argon2.hash 기본값이 argon2id + 권장 보안 파라미터
 *       (m=65536, t=3, p=4)라 별도 튜닝 없이 그대로 쓴다 — 파라미터는 해시 문자열에 내장된다.
 * 운영: CPU/메모리를 의도적으로 쓰는 연산이라 로그인·계정 생성 경로에서만 호출된다(고빈도 경로 금지).
 *       손상된 해시 문자열 검증은 false 로 흡수한다(로그인 실패와 동일 취급 — 계정 존재 비노출).
 */
@Injectable()
export class Argon2PasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> {
    return argon2.hash(plain);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      // 손상·비호환 해시는 "불일치"로 흡수한다 — 로그인 실패 한 가지 결과만 노출.
      return false;
    }
  }
}
