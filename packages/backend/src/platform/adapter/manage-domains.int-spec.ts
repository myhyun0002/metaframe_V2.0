import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  MANAGE_DOMAINS_USE_CASE,
  ManageDomainsUseCase,
} from '../application/port/in/manage-domains.use-case';
import { PlatformModule } from './platform.module';
import { buildPlatformDataSourceOptions } from './out/persistence/typeorm.options';

/**
 * 도메인 관리 use-case 통합 테스트 — 실제 Postgres('_test' DB) 대상.
 * 검증: 수정(이름 중복 자기 제외·없는 도메인 안내)·삭제 primitive(정책 없음)·그리드 검색/정렬/페이징.
 *       삭제의 "빈 도메인만" 정책은 계정/역할을 보는 auth(SaveDomainGrid)가 강제하므로 여기선 다루지 않는다.
 */
describe('도메인 관리 use-case 통합 (TypeORM/Postgres)', () => {
  let app: TestingModule;
  let dataSource: DataSource;
  let domains: ManageDomainsUseCase;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({ ...buildPlatformDataSourceOptions(), autoLoadEntities: true }),
        PlatformModule,
      ],
    }).compile();
    dataSource = app.get(DataSource);
    await dataSource.synchronize(true);
    domains = app.get<ManageDomainsUseCase>(MANAGE_DOMAINS_USE_CASE, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('수정 — 이름·설명을 갱신하고, 다른 도메인과 이름이 겹치면 막으며(자기 이름 재저장은 허용), 없는 도메인은 404', async () => {
    const a = await domains.create({ name: 'crud-a', description: '첫째' });
    const b = await domains.create({ name: 'crud-b', description: '둘째' });

    const renamed = await domains.update(a.id, { name: 'crud-a2', description: '첫째-수정' });
    expect(renamed.name).toBe('crud-a2');
    expect(renamed.description).toBe('첫째-수정');

    // 자기 이름 그대로 재저장은 허용(자기 제외).
    const same = await domains.update(a.id, { name: 'crud-a2', description: '다시' });
    expect(same.description).toBe('다시');

    // 다른 도메인(b)의 이름으로는 바꿀 수 없다.
    await expect(domains.update(a.id, { name: 'crud-b' })).rejects.toThrow(/이미/);

    // 없는 도메인 수정은 404(우발 insert 없이).
    await expect(domains.update(999999, { name: 'ghost' })).rejects.toThrow(/찾을 수 없/);
    expect((await domains.list()).some((d) => d.name === 'ghost')).toBe(false);
  });

  it('삭제 primitive — 행을 지운다(정책 없음·멱등)', async () => {
    const d = await domains.create({ name: 'crud-del' });
    await domains.remove(d.id);
    expect(await domains.exists(d.id)).toBe(false);
    // 없는 id 재삭제도 통과(멱등).
    await expect(domains.remove(d.id)).resolves.toBeUndefined();
  });

  it('그리드 — 이름 검색·정렬·페이징(선택기와 같은 listAll 소스)', async () => {
    await domains.create({ name: 'grid-zeta' });
    await domains.create({ name: 'grid-alpha' });
    await domains.create({ name: 'grid-beta' });

    // 이름 like 검색.
    const searched = await domains.grid({ name: 'grid-' });
    expect(searched.total).toBeGreaterThanOrEqual(3);
    expect(searched.items.every((d) => d.name.startsWith('grid-'))).toBe(true);

    // 이름 내림차순 정렬 — grid-zeta 가 grid-alpha 보다 앞.
    const desc = await domains.grid({ name: 'grid-', sort: 'name', dir: 'desc' });
    const names = desc.items.map((d) => d.name);
    expect(names.indexOf('grid-zeta')).toBeLessThan(names.indexOf('grid-alpha'));

    // 페이지 크기 제한 — total 은 필터 후 전체, items 는 한 페이지.
    const paged = await domains.grid({ name: 'grid-', size: '2' });
    expect(paged.items.length).toBe(2);
    expect(paged.total).toBeGreaterThanOrEqual(3);
  });
});
