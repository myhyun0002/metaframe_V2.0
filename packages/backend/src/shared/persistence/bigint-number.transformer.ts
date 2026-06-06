import { ValueTransformer } from 'typeorm';

/**
 * bigint 컬럼을 number 로 읽는 공용 컬럼 transformer.
 * Postgres bigint 는 드라이버가 기본 string 으로 돌려주므로, 읽기 경계에서 number 로 정규화한다.
 * 안전정수(2^53-1) 범위를 넘지 않는 id 류 컬럼에만 쓴다 — 그 이상이 필요해지면 string 매핑을 재검토.
 */
export const bigintNumberTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null) => (value == null ? value : Number(value)),
};
