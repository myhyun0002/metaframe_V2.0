/**
 * 그리드 클립보드 TSV 모듈 — 셀 범위 복사/붙여넣기가 쓰는 직렬화·파싱·값 추출(순수 함수).
 *
 * 역할: 셀 값 2차원 배열 ↔ 엑셀 호환 TSV 텍스트 변환을 한 곳에서 정의한다. 그리드의 읽기 범위 복사·
 *  편집 복사/붙여넣기, CSV 내보내기(buttons.ts)가 같은 값 추출 규칙을
 *  공유한다 — 천단위 포맷·예/아니오 같은 표시용 변환 없이 원시 값을 쓴다(엑셀이 숫자/불리언로 인식).
 * 운영: 부수효과 없는 모듈 스코프 함수만. 클립보드 접근 자체는 호출측(copy/paste 이벤트)이 한다.
 */

/** 셀 원시 값을 클립보드/CSV 텍스트로 — 포맷 없이 값 그대로(null/undefined 는 빈칸). */
export function rawCellValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

/** 한 셀을 TSV 셀로 — 탭·줄바꿈·따옴표가 있으면 따옴표로 감싸고 내부 따옴표는 두 번(엑셀 규약). */
function tsvCell(text: string): string {
  if (/[\t\r\n"]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** 셀 값 2차원 배열 → 엑셀 호환 TSV(셀=탭·행=CRLF). 헤더 행은 호출측이 넣지 않는다(엑셀 범위 복사 동형). */
export function toTsv(cells: string[][]): string {
  return cells.map((row) => row.map(tsvCell).join('\t')).join('\r\n');
}

/**
 * 클립보드 TSV 텍스트 → 셀 값 2차원 배열. 따옴표 셀(내장 줄바꿈·"" 이스케이프)을 해석하고,
 * 엑셀이 붙이는 말미 줄바꿈(빈 행 1개)은 제거한다. CRLF/LF 둘 다 행 구분으로 받는다.
 */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        // "" 는 따옴표 1개, 단독 " 는 따옴표 셀 종료
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
      continue;
    }
    if (ch === '"' && cell === '') {
      // 셀 첫 글자가 따옴표면 따옴표 셀 시작
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === '\t') {
      row.push(cell);
      cell = '';
      i += 1;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1; // CRLF 는 한 행 구분
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
      continue;
    }
    cell += ch;
    i += 1;
  }
  row.push(cell);
  rows.push(row);
  // 말미 빈 행(엑셀 trailing newline) 제거
  const last = rows[rows.length - 1];
  if (rows.length > 0 && last.length === 1 && last[0] === '') rows.pop();
  return rows;
}
