'use client';

import * as React from 'react';
import { Check, Monitor, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@metaframe/web/components/ui/dialog';
import { useTheme } from '@metaframe/web/lib/theme/theme-provider';
import { BUILTIN_THEME_PRESETS } from '@metaframe/web/lib/theme/presets';
import { RADIUS_OPTIONS, FONT_SIZE_MIN, FONT_SIZE_MAX } from '@metaframe/web/lib/theme/preferences';
import type { ThemeMode } from '@metaframe/web/lib/theme/preferences';
import type { BuiltinThemeType } from '@metaframe/web/lib/theme/presets';
import { useLayout, LAYOUT_MODES, HEADER_MODES } from '@metaframe/web/lib/layout';
import type { LayoutMode, HeaderMode } from '@metaframe/web/lib/layout';
import { cn } from '@metaframe/web/lib/utils';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 테마 설정 드로어 — 외관(색·모드·둥근 정도·글자 크기)을 바꾸는 우측 시트(§7.0 F·§7.3).
 *
 * 역할: 상단바 진입 버튼을 누르면 우측에서 열리는 시트. 안의 모든 컨트롤이 테마 엔진(useTheme)을 직접
 * 구동한다 — 누르면 CSS 변수가 즉시 주입돼 전 화면 색·둥근·글자 크기가 바뀌고(리렌더 0), localStorage 에
 * 저장돼 새로고침해도 유지된다(설정 칸만 있고 안 먹는 死메타 0). 모양·치수는 vben 외관 탭을 따른다.
 * 운영: 셸 상단바에 한 번 마운트한다. ThemeProvider 안에서만 동작한다.
 */

// 테마 모드 3종 — 아이콘과 함께 한 줄 세그먼트로 보인다.
const MODES: { value: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: messages.theme.modeLight, Icon: Sun },
  { value: 'dark', label: messages.theme.modeDark, Icon: Moon },
  { value: 'auto', label: messages.theme.modeAuto, Icon: Monitor },
];

// 프리셋 스와치 그리드 = custom 을 뺀 빌트인 14종(custom 은 아래 컬러피커로 따로 고른다).
const SWATCH_PRESETS = BUILTIN_THEME_PRESETS.filter((preset) => preset.type !== 'custom');

// 커스텀 컬러피커 기본 hex — 아직 커스텀을 안 골랐을 때 입력의 출발값(default primary 와 동색).
const DEFAULT_CUSTOM_HEX = '#006be6';

/** 선택된 토글에 §7.3 또렷 스타일(연블루 틴트+테두리+읽히는 글자), 아닌 건 중립. */
function toggleClass(active: boolean): string {
  return cn(
    'inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-sm transition-colors',
    active
      ? 'border-primary bg-primary/10 font-medium text-foreground'
      : 'border-input bg-background text-muted-foreground hover:bg-muted',
  );
}

/** 섹션 한 덩이 — 라벨 + 컨트롤. */
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium text-foreground">{label}</div>
      {children}
    </div>
  );
}

export function ThemeDrawer() {
  const { preferences, setTheme, resetTheme } = useTheme();
  const { preferences: layout, setLayout, resetLayout } = useLayout();
  // 커스텀 입력값 — 커스텀이 활성이면 저장된 색(hex), 아니면 기본 hex 로 출발한다.
  const customValue =
    preferences.builtinType === 'custom' && preferences.colorPrimary.startsWith('#')
      ? preferences.colorPrimary
      : DEFAULT_CUSTOM_HEX;

  return (
    <Dialog>
      <DialogTrigger
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={messages.theme.open}
      >
        <Palette className="h-4 w-4" />
      </DialogTrigger>
      <DialogContent side="right" className="flex flex-col gap-0 p-0">
        <div className="border-b px-5 py-4">
          <DialogTitle className="text-base font-semibold">{messages.theme.title}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            {messages.theme.description}
          </DialogDescription>
        </div>

        {/* 본문은 길어지면 시트 안에서 스크롤한다 */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* 테마 모드 */}
          <Section label={messages.theme.mode}>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={toggleClass(preferences.mode === value)}
                  onClick={() => setTheme({ mode: value })}
                  aria-pressed={preferences.mode === value}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </Section>

          {/* 테마 색(프리셋 그리드) */}
          <Section label={messages.theme.color}>
            <div className="grid grid-cols-7 gap-2">
              {SWATCH_PRESETS.map((preset) => {
                const active = preferences.builtinType === preset.type;
                return (
                  <button
                    key={preset.type}
                    type="button"
                    title={preset.type}
                    aria-label={preset.type}
                    aria-pressed={active}
                    onClick={() => setTheme({ builtinType: preset.type as BuiltinThemeType })}
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-shadow',
                      active && 'ring-2 ring-primary',
                    )}
                    style={{ backgroundColor: `hsl(${preset.color})` }}
                  >
                    {active && <Check className="h-4 w-4 text-white" />}
                  </button>
                );
              })}
            </div>
            {/* 커스텀 컬러피커 — 직접 고른 색이 곧장 포인트 컬러가 된다 */}
            <label className={toggleClass(preferences.builtinType === 'custom') + ' w-full cursor-pointer'}>
              <span
                className="h-4 w-4 rounded-full border border-border"
                style={{ backgroundColor: customValue }}
              />
              {messages.theme.custom}
              <input
                type="color"
                value={customValue}
                onChange={(e) => setTheme({ builtinType: 'custom', colorPrimary: e.target.value })}
                className="sr-only"
              />
            </label>
          </Section>

          {/* 둥근 정도 */}
          <Section label={messages.theme.radius}>
            <div className="grid grid-cols-5 gap-2">
              {RADIUS_OPTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={toggleClass(preferences.radius === value)}
                  onClick={() => setTheme({ radius: value })}
                  aria-pressed={preferences.radius === value}
                >
                  {value}
                </button>
              ))}
            </div>
          </Section>

          {/* 글자 크기 */}
          <Section label={`${messages.theme.fontSize} · ${preferences.fontSize}px`}>
            <input
              type="range"
              min={FONT_SIZE_MIN}
              max={FONT_SIZE_MAX}
              step={1}
              value={preferences.fontSize}
              onChange={(e) => setTheme({ fontSize: Number(e.target.value) })}
              className="w-full accent-primary"
              aria-label={messages.theme.fontSize}
            />
          </Section>

          {/* 구분선 — 외관(위)과 레이아웃(아래)을 가른다 */}
          <div className="border-t" />

          {/* 레이아웃 모드 — 7 모드. 누르면 셸 배치가 즉시 바뀐다(死메타0). */}
          <Section label={messages.layout.mode}>
            <div className="grid grid-cols-2 gap-2">
              {LAYOUT_MODES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={toggleClass(layout.layout === value)}
                  onClick={() => setLayout({ layout: value as LayoutMode })}
                  aria-pressed={layout.layout === value}
                >
                  {messages.layout.modes[value]}
                </button>
              ))}
            </div>
          </Section>

          {/* 헤더 동작 — 고정/정적/자동 숨김/스크롤 숨김 */}
          <Section label={messages.layout.headerMode}>
            <div className="grid grid-cols-2 gap-2">
              {HEADER_MODES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={toggleClass(layout.headerMode === value)}
                  onClick={() => setLayout({ headerMode: value as HeaderMode })}
                  aria-pressed={layout.headerMode === value}
                >
                  {messages.layout.headerModes[value]}
                </button>
              ))}
            </div>
          </Section>

          {/* 콘텐츠 폭 — 전폭 또는 중앙 고정폭 */}
          <Section label={messages.layout.contentWidth}>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className={toggleClass(layout.contentCompact === 'wide')}
                onClick={() => setLayout({ contentCompact: 'wide' })}
                aria-pressed={layout.contentCompact === 'wide'}
              >
                {messages.layout.contentWide}
              </button>
              <button
                type="button"
                className={toggleClass(layout.contentCompact === 'compact')}
                onClick={() => setLayout({ contentCompact: 'compact' })}
                aria-pressed={layout.contentCompact === 'compact'}
              >
                {messages.layout.contentCompact}
              </button>
            </div>
          </Section>

          {/* 사이드바 세부 — hover 펼침 고정 토글 */}
          <Section label={messages.layout.sidebar}>
            <label className={toggleClass(layout.sidebarExpandOnHover) + ' w-full cursor-pointer justify-between'}>
              {messages.layout.sidebarExpandOnHover}
              <input
                type="checkbox"
                checked={layout.sidebarExpandOnHover}
                onChange={(e) => setLayout({ sidebarExpandOnHover: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </Section>
        </div>

        {/* 푸터 — 기본값 초기화 */}
        <div className="border-t px-5 py-4">
          <button
            type="button"
            onClick={() => {
              resetTheme();
              resetLayout();
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
          >
            <RotateCcw className="h-4 w-4" />
            {messages.theme.reset}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
