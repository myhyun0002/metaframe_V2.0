import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonChip,
  IonLabel,
  IonSegment,
  IonSegmentButton,
} from '@ionic/react';
import { useShell } from '@metaframe/app';
import type { ScreenProps } from '@metaframe/app';

/**
 * 데모 홈 화면(중립 샘플) — 메타 주도 셸이 동적으로 렌더하는 첫 화면. 표면 전환 시연도 겸한다.
 *
 * 이 파일은 소비 앱(L2)이 만드는 화면의 예시다 — `import.meta.glob` 으로 셸에 등록되고, 메뉴 메타의
 * template='home' 이 이 컴포넌트를 가리킨다(코드 0 화면 추가의 모바일판). 표면 세그먼트를 바꾸면 셸이
 * 그 표면으로 메뉴를 다시 받아 드로어가 달라진다(ADR 0114 표면 분기 — 메커니즘 시연·중립 샘플 코드).
 */
// 데모 표면 — 도메인색 없는 중립 샘플 코드(실제 디바이스 코드는 L2 가 정한다·§8.1).
const SAMPLE_SURFACES: Array<{ value: string | undefined; label: string }> = [
  { value: undefined, label: '전체' },
  { value: 'sample-a', label: '표면 A' },
  { value: 'sample-b', label: '표면 B' },
];

export default function HomeScreen(props: ScreenProps): JSX.Element {
  const { surface, setSurface, principal } = useShell();
  return (
    <>
      <IonCard>
        <IonCardHeader>
          <IonCardSubtitle>{props.title}</IonCardSubtitle>
          <IonCardTitle>메타 주도 모바일 셸</IonCardTitle>
        </IonCardHeader>
        <IonCardContent>
          이 화면은 메뉴 메타의 template 으로 동적으로 떴어요. 왼쪽 위 메뉴 버튼으로 드로어를 열어 보세요.
          {principal && (
            <IonChip className="mf-home__chip">
              <IonLabel>{principal.name} 님</IonLabel>
            </IonChip>
          )}
        </IonCardContent>
      </IonCard>

      <IonCard>
        <IonCardHeader>
          <IonCardSubtitle>표면 전환</IonCardSubtitle>
          <IonCardTitle>표면별 메뉴 분기</IonCardTitle>
        </IonCardHeader>
        <IonCardContent>
          <p className="mf-home__hint">
            표면을 바꾸면 셸이 그 표면 전용(+전 표면) 메뉴만 다시 받아요. (데모 백엔드에 표면별 메뉴가
            시드돼 있으면 드로어가 달라집니다.)
          </p>
          <IonSegment
            value={surface ?? '전체'}
            onIonChange={(e) => {
              const picked = SAMPLE_SURFACES.find((s) => (s.value ?? '전체') === e.detail.value);
              setSurface(picked?.value);
            }}
          >
            {SAMPLE_SURFACES.map((s) => (
              <IonSegmentButton key={s.label} value={s.value ?? '전체'}>
                <IonLabel>{s.label}</IonLabel>
              </IonSegmentButton>
            ))}
          </IonSegment>
        </IonCardContent>
      </IonCard>
    </>
  );
}
