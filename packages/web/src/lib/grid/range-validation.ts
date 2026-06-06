import { messages } from '@metaframe/web/lib/messages';
import type { SearchFilter } from '@metaframe/web/lib/grid/columns';

/**
 * range/dateRange 검색 2칸(이상~이하) 입력 검증 — 순수 함수(부수효과·React 없음, 단위 테스트 가능).
 *
 * 역할: 검색폼이 range/dateRange 칸의 두 값(min·max)을 보고, 잘못된 조합이면 사용자 안내 문구를,
 *  정상이면 null 을 돌려준다. 호출측(search-filters)은 이 문구를 칸 아래 인라인으로 보이고, 위반 칸의
 *  URL 키 적용을 보류해 "무음 빈결과"를 막는다(§7.6). 문구는 messages 단일 출처.
 * 규칙: number=비숫자(NaN)는 숫자 안내·둘 다 채워졌고 min>max 는 순서 안내 / date(ISO=사전순=시간순)는
 *  둘 다 채워졌고 from>to 면 순서 안내(피커라 NaN 없음). 한쪽만 채운 열린 범위는 정상.
 */
export function rangeIssue(filter: SearchFilter, drafts: Record<string, string>): string | null {
  if (filter.widget !== 'range' && filter.widget !== 'dateRange') return null;
  if (filter.keys.length !== 2) return null;
  const [minKey, maxKey] = filter.keys;
  const minRaw = (drafts[minKey] ?? '').trim();
  const maxRaw = (drafts[maxKey] ?? '').trim();
  if (filter.widget === 'range') {
    // 숫자 range — 채워진 칸은 숫자여야 한다(빈칸=한쪽 열린 범위로 허용).
    if ((minRaw !== '' && Number.isNaN(Number(minRaw))) || (maxRaw !== '' && Number.isNaN(Number(maxRaw)))) {
      return messages.grid.search.rangeNotNumber;
    }
    if (minRaw !== '' && maxRaw !== '' && Number(minRaw) > Number(maxRaw)) {
      return messages.grid.search.rangeOrderInvalid;
    }
    return null;
  }
  // dateRange — ISO 문자열은 사전순이 곧 시간순이라 그대로 비교한다.
  if (minRaw !== '' && maxRaw !== '' && minRaw > maxRaw) {
    return messages.grid.search.rangeOrderInvalid;
  }
  return null;
}
