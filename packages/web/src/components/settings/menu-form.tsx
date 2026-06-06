'use client';

import * as React from 'react';
import { useForm, Controller, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Trash2 } from 'lucide-react';
import { Button } from '@metaframe/web/components/ui/button';
import { Input } from '@metaframe/web/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@metaframe/web/components/ui/select';
import { IconPicker } from '@metaframe/web/components/ui/icon-picker';
import { Field } from '@metaframe/web/components/settings/form-kit';
import { CODE_GROUP } from '@metaframe/web/components/settings/builder-codes';
import type { CodeMap, Menu } from '@metaframe/web/lib/api';
import type { MenuInput } from '@metaframe/web/lib/admin-api';
import { messages } from '@metaframe/web/lib/messages';

/**
 * 메뉴 편집 폼 — 리포 첫 react-hook-form + zod 폼(메뉴 1건의 생성/수정).
 *
 * 역할: 좌측에서 고른 메뉴(편집) 또는 새 메뉴를 입력받아 검증(zod)하고, 유효하면 상위(빌더)에 메타 입력 +
 *  표시 라벨을 넘긴다. 빌더가 platform CRUD + 용어 PUT 으로 저장한다(여기서는 폼·검증만 책임).
 * 운영: SCREEN 이면 화면 종류(내장 템플릿/커스텀 파일경로)를 골라 template 을 만든다. 검증 실패는 칸 옆에
 *  무엇이 왜 틀렸는지 보인다(§7.6). 제출 중에는 버튼이 스피너로 잠겨 연타를 막는다(§7.5).
 * 탭(메뉴/컬럼셋업/버튼설정)은 상위 MenuEditor 가 그리고, 이 폼은 '메뉴' 탭의 본문만 책임진다.
 */

// 내장 템플릿의 "구현 게이트" — components/grid/template-registry.tsx 에 컴포넌트가 등록된 키만
// (거긴 서버 컴포넌트라 클라에서 못 가져오므로 키만 여기 둔다). 선택지 목록·한국어 라벨은 공통코드
// SCREEN_TEMPLATE(DB)이 권위고, 이 게이트를 통과한 코드값만 드롭다운에 노출한다(렌더 불가 선택지 금지).
const BUILTIN_TEMPLATES = ['grid'] as const;

const f = messages.builder.fields;
const e = messages.builder.errors;

// Radix Select 는 빈 문자열 value 를 금지한다 — '없음'(상위메뉴 미지정·아이콘 없음) 옵션은 이 센티널로
// 표현하고, 폼 값으로는 다시 빈 문자열로 되돌린다(기존 select 의 value="" 계약 불변).
const NONE_VALUE = '__none__';

/** 한 select 항목 — 표시 라벨 + 실제 폼 값. */
interface SelectOption {
  value: string;
  label: string;
}

/**
 * react-hook-form 필드를 shadcn Select 로 그리는 다리 — register 대신 Controller 로 controlled value 를 잇는다.
 * 빈 문자열 폼 값은 NONE_VALUE 센티널로 매핑해 Radix 제약을 피하고(선택 시 다시 빈 문자열로 환원), 값 계약은 그대로 둔다.
 */
function FormSelect({
  control,
  name,
  id,
  options,
  placeholder,
}: {
  control: Control<FormValues>;
  name: 'menuType' | 'parentId' | 'icon' | 'builtinTemplate';
  id: string;
  options: SelectOption[];
  placeholder?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Select
          value={field.value === '' ? NONE_VALUE : (field.value as string)}
          onValueChange={(v) => field.onChange(v === NONE_VALUE ? '' : v)}
        >
          <SelectTrigger id={id}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value === '' ? NONE_VALUE : option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

/** 폼 입력 형태 — UI 친화 형태(빈 문자열=없음, 숫자 입력은 문자열로 들어와 zod 가 coerce). */
interface FormValues {
  name: string;
  label: string;
  path: string;
  menuType: 'MENU' | 'SCREEN';
  parentId: string;
  rank: number;
  icon: string;
  visible: boolean;
  screenKind: 'builtin' | 'custom';
  builtinTemplate: string;
  customTemplate: string;
  resourceUrl: string;
  gridSaveUrl: string;
  idField: string;
  pageSize: number;
  fixedColumns: number;
}

/** 안전한 커스텀 화면 상대경로(영숫자·/·_·-, .. 금지) — lib/screens.ts 가드와 같은 규약. */
const SAFE_SCREEN_PATH = /^[A-Za-z0-9][A-Za-z0-9/_-]*$/;

/** 메뉴 검증 스키마 — 경로 중복(자기 제외)과 SCREEN 의 template 필수를 superRefine 으로 막는다. */
function makeSchema(existingPaths: Set<string>, editingPath: string | null) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, e.nameRequired)
        .regex(/^[A-Za-z][A-Za-z0-9_]*$/, e.namePattern),
      label: z.string().trim().min(1, e.labelRequired),
      path: z
        .string()
        .trim()
        .min(1, e.pathRequired)
        .regex(/^\/[A-Za-z0-9/_-]*$/, e.pathPattern),
      menuType: z.enum(['MENU', 'SCREEN']),
      parentId: z.string(),
      rank: z.coerce.number().int().min(0),
      icon: z.string(),
      visible: z.boolean(),
      screenKind: z.enum(['builtin', 'custom']),
      builtinTemplate: z.string(),
      customTemplate: z.string().trim(),
      resourceUrl: z.string().trim(),
      gridSaveUrl: z.string().trim(),
      idField: z.string().trim(),
      pageSize: z.coerce.number().int().min(1),
      fixedColumns: z.coerce.number().int().min(0),
    })
    .superRefine((v, ctx) => {
      // 경로 유일성 — 편집 중인 자신의 경로는 허용한다.
      if (v.path !== editingPath && existingPaths.has(v.path)) {
        ctx.addIssue({ code: 'custom', path: ['path'], message: e.pathDuplicate });
      }
      // 화면(SCREEN)만 화면 종류·template 이 필요하다(그룹은 렌더 없음).
      if (v.menuType !== 'SCREEN') return;
      if (v.screenKind === 'builtin' && !v.builtinTemplate) {
        ctx.addIssue({ code: 'custom', path: ['builtinTemplate'], message: e.templateRequired });
      }
      if (v.screenKind === 'custom') {
        if (!v.customTemplate) {
          ctx.addIssue({ code: 'custom', path: ['customTemplate'], message: e.templateRequired });
        } else if (!SAFE_SCREEN_PATH.test(v.customTemplate) || v.customTemplate.includes('..')) {
          ctx.addIssue({ code: 'custom', path: ['customTemplate'], message: e.customTemplatePattern });
        }
      }
    });
}

/** 선택된 메뉴(편집) 또는 새 메뉴의 기본값을 폼 형태로 만든다 — template 을 화면 종류로 역해석한다. */
function toDefaults(menu: Menu | null): FormValues {
  if (!menu) {
    return {
      name: '', label: '', path: '', menuType: 'SCREEN', parentId: '', rank: 0, icon: '',
      visible: true, screenKind: 'builtin', builtinTemplate: 'grid', customTemplate: '',
      resourceUrl: '', gridSaveUrl: '', idField: 'id', pageSize: 20, fixedColumns: 0,
    };
  }
  const template = menu.template ?? '';
  const isBuiltin = BUILTIN_TEMPLATES.includes(template as (typeof BUILTIN_TEMPLATES)[number]);
  return {
    name: menu.name,
    label: menu.label,
    path: menu.path,
    menuType: menu.menuType,
    parentId: menu.parentId ?? '',
    rank: menu.rank,
    icon: menu.icon ?? '',
    visible: menu.visible,
    screenKind: template && !isBuiltin ? 'custom' : 'builtin',
    builtinTemplate: isBuiltin && template ? template : 'grid',
    customTemplate: template && !isBuiltin ? template : '',
    resourceUrl: menu.resourceUrl ?? '',
    gridSaveUrl: menu.gridSaveUrl ?? '',
    idField: menu.idField,
    pageSize: menu.pageSize,
    fixedColumns: menu.fixedColumns ?? 0,
  };
}

/** 폼 값 → 백엔드 메타 입력(빈 문자열을 null 로, 화면 종류를 template 으로 합친다). */
function toMenuInput(v: FormValues): MenuInput {
  const isScreen = v.menuType === 'SCREEN';
  const template = !isScreen
    ? null
    : v.screenKind === 'builtin'
      ? v.builtinTemplate
      : v.customTemplate.trim();
  return {
    name: v.name.trim(),
    path: v.path.trim(),
    menuType: v.menuType,
    parentId: v.parentId || null,
    rank: v.rank,
    icon: v.icon || null,
    visible: v.visible,
    template,
    resourceUrl: isScreen ? v.resourceUrl.trim() || null : null,
    gridSaveUrl: isScreen ? v.gridSaveUrl.trim() || null : null,
    idField: v.idField.trim() || 'id',
    pageSize: v.pageSize,
    // 0=고정 없음 → null 로 보낸다(스키마 기본과 동형).
    fixedColumns: isScreen && v.fixedColumns > 0 ? v.fixedColumns : null,
  };
}

export function MenuForm({
  selected,
  allMenus,
  existingPaths,
  codes,
  onSubmit,
  onDelete,
}: {
  selected: Menu | null;
  allMenus: Menu[];
  existingPaths: Set<string>;
  codes: CodeMap; // 폼 드롭다운 선택지(공통코드 — 아이콘 ICON·템플릿 SCREEN_TEMPLATE)
  onSubmit: (input: MenuInput, label: string) => Promise<void>;
  onDelete: (menu: Menu) => Promise<void>;
}) {
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(existingPaths, selected?.path ?? null)),
    defaultValues: toDefaults(selected),
  });

  const menuType = watch('menuType');
  const screenKind = watch('screenKind');
  const isScreen = menuType === 'SCREEN';

  // 드롭다운 선택지 — 목록·한국어 라벨은 공통코드(DB), 노출은 구현 게이트(레지스트리 키) 통과분만.
  const templateOptions = (codes[CODE_GROUP.screenTemplate] ?? [])
    .filter((code) => BUILTIN_TEMPLATES.includes(code.name as (typeof BUILTIN_TEMPLATES)[number]))
    .map((code) => ({ value: code.name, label: code.description }));

  async function submit(values: FormValues) {
    await onSubmit(toMenuInput(values), values.label.trim());
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <form onSubmit={handleSubmit(submit)} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-auto p-1">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={f.name} htmlFor="menu-name" hint={!selected ? f.nameHint : undefined} error={errors.name?.message}>
                {/* 이름은 안정적 키라 만든 뒤에는 못 바꾼다(편집 시 비활성) */}
                <Input id="menu-name" {...register('name')} disabled={!!selected} placeholder="brands" />
              </Field>
              <Field label={f.label} htmlFor="menu-label" hint={f.labelHint} error={errors.label?.message}>
                <Input id="menu-label" {...register('label')} placeholder={f.labelPlaceholder} />
              </Field>
              <Field label={f.path} htmlFor="menu-path" hint={f.pathHint} error={errors.path?.message}>
                <Input id="menu-path" {...register('path')} placeholder="/brands" />
              </Field>
              <Field label={f.menuType} htmlFor="menu-menuType" error={errors.menuType?.message}>
                <FormSelect
                  control={control}
                  name="menuType"
                  id="menu-menuType"
                  options={[
                    { value: 'SCREEN', label: f.menuTypeScreen },
                    { value: 'MENU', label: f.menuTypeMenu },
                  ]}
                />
              </Field>
              <Field label={f.parent} htmlFor="menu-parentId" error={errors.parentId?.message}>
                <FormSelect
                  control={control}
                  name="parentId"
                  id="menu-parentId"
                  options={[
                    { value: '', label: f.parentNone },
                    ...allMenus
                      .filter((m) => m.id !== selected?.id)
                      .map((m) => ({ value: m.id, label: `${m.label} (${m.path})` })),
                  ]}
                />
              </Field>
              <Field label={f.icon} htmlFor="menu-icon" error={errors.icon?.message}>
                {/* 아이콘 피커 — lucide 전체에서 검색·미리보기로 고른다(시드 불요) */}
                <Controller
                  control={control}
                  name="icon"
                  render={({ field }) => (
                    <IconPicker id="menu-icon" value={field.value} onChange={field.onChange} />
                  )}
                />
              </Field>
              <Field label={f.rank} htmlFor="menu-rank" error={errors.rank?.message}>
                <Input id="menu-rank" type="number" {...register('rank')} />
              </Field>
              <Field label={f.visible}>
                <label className="flex h-10 items-center gap-2 text-sm">
                  <input type="checkbox" {...register('visible')} className="h-4 w-4 rounded border-input" />
                  <span className="text-muted-foreground">{f.visible}</span>
                </label>
              </Field>
            </div>

            {/* 화면(SCREEN)일 때만 화면 종류·데이터 출처 입력 */}
            {isScreen && (
              <div className="space-y-5 rounded-lg border bg-muted/30 p-4">
                <Field label={f.screenKind}>
                  <div className="flex gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input type="radio" value="builtin" {...register('screenKind')} />
                      {f.screenBuiltin}
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="radio" value="custom" {...register('screenKind')} />
                      {f.screenCustom}
                    </label>
                  </div>
                </Field>

                {screenKind === 'builtin' ? (
                  <Field label={f.builtinTemplate} htmlFor="menu-builtinTemplate" error={errors.builtinTemplate?.message}>
                    <FormSelect
                      control={control}
                      name="builtinTemplate"
                      id="menu-builtinTemplate"
                      options={templateOptions}
                    />
                  </Field>
                ) : (
                  <Field
                    label={f.customTemplate}
                    htmlFor="menu-customTemplate"
                    hint={f.customTemplateHint}
                    error={errors.customTemplate?.message}
                  >
                    <Input id="menu-customTemplate" {...register('customTemplate')} placeholder="dashboard/overview" />
                  </Field>
                )}

                <div className="grid gap-5 sm:grid-cols-3">
                  <Field label={f.resourceUrl} htmlFor="menu-resourceUrl" hint={f.resourceUrlHint} error={errors.resourceUrl?.message}>
                    <Input id="menu-resourceUrl" {...register('resourceUrl')} placeholder="/recommendations/brands" />
                  </Field>
                  <Field label={f.gridSaveUrl} htmlFor="menu-gridSaveUrl" hint={f.gridSaveUrlHint} error={errors.gridSaveUrl?.message}>
                    <Input id="menu-gridSaveUrl" {...register('gridSaveUrl')} placeholder="/common-codes/bulk" />
                  </Field>
                  <Field label={f.idField} htmlFor="menu-idField" error={errors.idField?.message}>
                    <Input id="menu-idField" {...register('idField')} placeholder="id" />
                  </Field>
                  <Field label={f.pageSize} htmlFor="menu-pageSize" error={errors.pageSize?.message}>
                    <Input id="menu-pageSize" type="number" {...register('pageSize')} />
                  </Field>
                  <Field
                    label={f.fixedColumns}
                    htmlFor="menu-fixedColumns"
                    hint={f.fixedColumnsHint}
                    error={errors.fixedColumns?.message}
                  >
                    <Input id="menu-fixedColumns" type="number" {...register('fixedColumns')} />
                  </Field>
                </div>
              </div>
            )}
          </div>

          {/* 액션 바 — 만들기/저장 + (편집 시) 삭제 */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t pt-4">
            <div>
              {selected &&
                (confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">{messages.builder.actions.confirmDelete}</span>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => onDelete(selected)}
                    >
                      {messages.builder.actions.confirmYes}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
                      {messages.builder.actions.confirmNo}
                    </Button>
                  </div>
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="h-4 w-4" />
                    {messages.builder.actions.delete}
                  </Button>
                ))}
            </div>
            <Button type="submit" loading={isSubmitting}>
              {selected ? messages.builder.actions.save : messages.builder.actions.create}
            </Button>
          </div>
      </form>
    </div>
  );
}
