'use client';

import { WorkbenchHeader } from '@metaframe/web/components/dashboard/workbench/workbench-header';
import { WorkbenchProject } from '@metaframe/web/components/dashboard/workbench/workbench-project';
import { WorkbenchQuickNav } from '@metaframe/web/components/dashboard/workbench/workbench-quick-nav';
import { WorkbenchTodo } from '@metaframe/web/components/dashboard/workbench/workbench-todo';
import { WorkbenchTrends } from '@metaframe/web/components/dashboard/workbench/workbench-trends';
import { AnalysisChartCard } from '@metaframe/web/components/dashboard/analysis-chart-card';
import { EchartsUI } from '@metaframe/web/components/charts/echarts';
import { donutChartOption } from '@metaframe/web/lib/charts/options';

/**
 * 데모 워크스페이스 커스텀 화면 — 메뉴 메타의 template='workspace' 가 pageMap 으로 찾아 렌더하는 화면(클라).
 *
 * 역할: L1 의 워크벤치 컴포넌트(헤더·프로젝트·퀵내비·할일·활동피드)와 도넛 차트를 작업공간 레이아웃(이식 원본
 * 동형 3:2 분할)으로 조립한다. **모양은 이식 원본과 동일**하고 **데이터(라벨·숫자·문구)는 이 파일이 공급하는
 * 도메인 중립 데모값**이다 — L1 은 컴포넌트/래퍼만 갖고 데이터는 모른다(§8.1 경계).
 * 운영: 정적 데모 데이터라 백엔드 없이도 뜬다. 실제 서비스는 자기 데이터를 같은 컴포넌트에 공급한다.
 */

const STATS = [
  { label: 'To-Do', value: '2/10' },
  { label: 'Projects', value: '8' },
  { label: 'Team', value: '24' },
];

const PROJECTS = [
  { icon: 'github', title: 'Project Alpha', content: 'A sample project card for layout preview.', group: 'Group A', date: '2026-06-01' },
  { icon: 'figma', title: 'Project Beta', content: 'A sample project card for layout preview.', group: 'Group B', date: '2026-06-03' },
  { icon: 'box', title: 'Project Gamma', content: 'A sample project card for layout preview.', group: 'Group C', date: '2026-06-05' },
  { icon: 'database', title: 'Project Delta', content: 'A sample project card for layout preview.', group: 'Group A', date: '2026-06-07' },
  { icon: 'cloud', title: 'Project Epsilon', content: 'A sample project card for layout preview.', group: 'Group B', date: '2026-06-09' },
  { icon: 'cpu', title: 'Project Zeta', content: 'A sample project card for layout preview.', group: 'Group C', date: '2026-06-11' },
];

const QUICKNAV = [
  { icon: 'layout-dashboard', title: 'Dashboard', href: '/dashboard' },
  { icon: 'users', title: 'Accounts', href: '/accounts' },
  { icon: 'shield', title: 'Roles', href: '/roles' },
  { icon: 'menu', title: 'Menus', href: '/settings/menus' },
  { icon: 'code', title: 'Codes', href: '/settings/codes' },
  { icon: 'boxes', title: 'Entities', href: '/settings/entities' },
];

const TODOS = [
  { title: 'Review the weekly report', content: 'Check the numbers before the meeting.', date: 'Today', completed: false },
  { title: 'Update documentation', content: 'Sync the API docs with the latest changes.', date: 'Today', completed: true },
  { title: 'Plan the next sprint', content: 'Draft the backlog for the coming cycle.', date: 'Tomorrow', completed: false },
  { title: 'Refine the dashboard', content: 'Polish the chart spacing and labels.', date: 'This week', completed: false },
  { title: 'Reply to feedback', content: 'Respond to the pending review comments.', date: 'This week', completed: true },
];

const TRENDS = [
  { icon: 'user-plus', title: 'A new member joined', content: 'A member was added to Group A.', date: '1h ago' },
  { icon: 'check-circle', title: 'A task was completed', content: 'Documentation update finished.', date: '3h ago' },
  { icon: 'git-commit', title: 'A change was pushed', content: 'Project Beta received an update.', date: '5h ago' },
  { icon: 'message-square', title: 'A comment was added', content: 'Feedback left on the dashboard.', date: 'Yesterday' },
  { icon: 'star', title: 'An item was starred', content: 'Project Gamma marked as favorite.', date: 'Yesterday' },
];

const SOURCE_OPTION = donutChartOption([
  { name: 'Search', value: 1048 },
  { name: 'Direct', value: 735 },
  { name: 'Email', value: 580 },
  { name: 'Referral', value: 484 },
]);

export default function WorkspaceScreen() {
  return (
    <div className="flex flex-col gap-4 overflow-auto">
      <WorkbenchHeader title="Welcome back" description="Here is what is happening in your workspace today." stats={STATS} />
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="flex w-full flex-col gap-4 lg:w-3/5">
          <WorkbenchProject title="Projects" items={PROJECTS} />
          <WorkbenchTrends title="Activity" items={TRENDS} />
        </div>
        <div className="flex w-full flex-col gap-4 lg:w-2/5">
          <WorkbenchQuickNav title="Quick Nav" items={QUICKNAV} />
          <WorkbenchTodo title="To-Do" items={TODOS} />
          <AnalysisChartCard title="Visit Source">
            <EchartsUI option={SOURCE_OPTION} />
          </AnalysisChartCard>
        </div>
      </div>
    </div>
  );
}
