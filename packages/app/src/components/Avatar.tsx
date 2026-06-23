/**
 * 아바타(도메인 중립 프리미티브) — 그라데이션 원형 또는 이니셜. 사용자·작성자 표시에 쓴다.
 *
 * 무엇: 시안 다수 화면의 그라데이션 아바타(--gradient-avatar)를 한 컴포넌트로. 이미지가 없을 땐 그라데이션
 *       채움 + 선택적 이니셜 글자를 보인다.
 * 운영: 크기는 sm/md/lg 프리셋. 데모/L2 가 프로필·피드·리스트에서 조립한다(토큰만 참조·§7.1).
 */
export interface AvatarProps {
  // 크기 프리셋 — sm(28)·md(38)·lg(58). 기본 md.
  size?: 'sm' | 'md' | 'lg';
  // 이니셜(한 글자) — 있으면 그라데이션 위에 흰 글자로 보인다.
  initial?: string;
  className?: string;
}

export function Avatar(props: AvatarProps) {
  const size = props.size ?? 'md';
  return (
    <span className={`mf-avatar mf-avatar--${size}${props.className ? ` ${props.className}` : ''}`}>
      {props.initial}
    </span>
  );
}
