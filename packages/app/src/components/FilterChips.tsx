/**
 * 필터 칩(시안 §4-03) — 가로 pill 세그먼트. 활성 칩은 ink 채움 + 흰 글자, 비활성은 흰 칩.
 *
 * 무엇: 옵션 배열을 pill 칩으로 그리고, 현재 값과 같은 칩을 활성 표시한다. 탭하면 onChange 로 알린다.
 * 운영: 데모/L2 가 자기 필터 옵션을 넘긴다(도메인 중립). 단일 선택(세그먼트) — 다중 선택이 필요해지면 별도.
 */
export interface FilterChipOption {
  value: string;
  label: string;
}

export interface FilterChipsProps {
  options: FilterChipOption[];
  value: string;
  onChange(value: string): void;
}

export function FilterChips(props: FilterChipsProps) {
  return (
    <div className="mf-chips">
      {props.options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`mf-chip${opt.value === props.value ? ' mf-chip--active' : ''}`}
          onClick={() => props.onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
