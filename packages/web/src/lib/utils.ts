import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * className 병합 유틸(shadcn 관례). 조건부 클래스(clsx)를 합친 뒤 Tailwind 충돌 클래스를
 * 뒤엣것 우선으로 정리(tailwind-merge)해, 컴포넌트가 받은 className 으로 기본 스타일을 안전하게 덮어쓸 수 있게 한다.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
