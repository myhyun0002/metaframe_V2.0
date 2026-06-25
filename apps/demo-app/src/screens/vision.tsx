import { useRef, useState } from 'react';
import { AppIcon, EmptyState, SkeletonList, downscaleImageFile, useShell } from '@metaframe/app';
import type { ScreenProps, VisionAnalyzeResult } from '@metaframe/app';

/**
 * 데모 사진→AI 분석 화면(중립 샘플·ADR 0117) — 사진 촬영/업로드 → 비전 분석 → 결과 3상태.
 *
 * L2 화면 예시 — template='vision'. 중앙 FAB 가 이 화면을 연다(촬영=주요 행동). <input type=file capture>로
 * 사진을 받아 L1 다운스케일 유틸로 줄인 뒤 MetaClient.analyzeImage(POST /vision/analyze)로 보낸다. 키가 없으면
 * 백엔드가 mock 결과+키 안내를 돌려주므로 화면은 키 없이도 동작한다(死메타 회피). 전부 도메인 중립.
 */

// 분석 화면 상태 — 촬영 전(idle)·분석 중(analyzing)·결과(result)·에러(error)의 3+1 상태(§7.5).
type VisionState =
  | { kind: 'idle' }
  | { kind: 'analyzing' }
  | { kind: 'result'; result: VisionAnalyzeResult; preview: string }
  | { kind: 'error'; message: string };

export default function VisionScreen(_props: ScreenProps) {
  const { meta } = useShell();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<VisionState>({ kind: 'idle' });

  // 파일 선택기를 연다 — 모바일은 capture 속성으로 후면 카메라, 브라우저는 파일 선택.
  const pick = () => inputRef.current?.click();

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 같은 파일 재선택을 허용한다(onChange 재발화).
    if (!file) return;
    setState({ kind: 'analyzing' });
    try {
      // 긴 변 상한으로 줄여 base64 로 만든 뒤 분석에 보낸다(요청 크기·토큰 절감).
      const image = await downscaleImageFile(file);
      const result = await meta.analyzeImage({
        imageBase64: image.imageBase64,
        mediaType: image.mediaType,
        prompt: '이 이미지에 무엇이 담겨 있는지(객체·텍스트·장면)를 간결히 설명해 주세요.',
      });
      setState({ kind: 'result', result, preview: `data:${image.mediaType};base64,${image.imageBase64}` });
    } catch (err) {
      setState({ kind: 'error', message: err instanceof Error ? err.message : '이미지 분석에 실패했어요.' });
    }
  };

  return (
    <div className="mf-vision">
      {/* 숨은 파일 입력 — 모바일 후면 카메라(capture) + 브라우저 파일 선택 둘 다 동작(새 의존성 0). */}
      <input ref={inputRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />

      {state.kind === 'idle' && (
        <EmptyState
          icon="camera"
          title="사진으로 AI 분석"
          body="사진을 촬영하거나 골라 올리면 담긴 객체·텍스트·장면을 AI 가 요약해요."
          action={{ label: '사진 선택', icon: 'camera', onClick: pick }}
        />
      )}

      {state.kind === 'analyzing' && (
        <div className="mf-vision__loading">
          <div className="mf-vision__loading-label">사진을 분석하고 있어요…</div>
          <SkeletonList count={3} />
        </div>
      )}

      {state.kind === 'result' && (
        <div className="mf-vision__result">
          <img className="mf-vision__thumb" src={state.preview} alt="분석한 이미지" />
          {state.result.mock && (
            <div className="mf-vision__badge">
              <AppIcon name="help" size={15} />
              데모 결과 · 실제 분석은 anthropic 키 등록 후
            </div>
          )}
          <p className="mf-vision__text">{state.result.text}</p>
          <button type="button" className="mf-vision__again" onClick={pick}>
            <AppIcon name="camera" size={18} /> 다른 사진 분석
          </button>
        </div>
      )}

      {state.kind === 'error' && (
        <div className="mf-vision__error">
          <div className="mf-vision__error-title">분석하지 못했어요</div>
          <div className="mf-vision__error-body">{state.message}</div>
          <button type="button" className="mf-vision__again" onClick={pick}>
            <AppIcon name="camera" size={18} /> 다시 시도
          </button>
        </div>
      )}
    </div>
  );
}
