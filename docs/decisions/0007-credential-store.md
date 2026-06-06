# ADR 0007 — API 키를 DB(api_credential)에서 관리

- 상태: 채택됨
- 날짜: 2026-06-02
- 관련: [0001 스택](0001-tech-stack.md), [0006 AI 레시피](0006-ai-recipe-generation.md), [0008 네이버 검색량](0008-search-volume-naver-api.md), [소싱 재설계 스펙](../specs/2026-06-02-sourcing-ai-recipe-brand.md)

## 맥락
여러 외부 서비스 키가 필요하다 — 네이버 검색광고(액세스라이선스·비밀키·CUSTOMER_ID), 네이버 데이터랩(client id/secret), Claude API. 키가 늘고 회전(rotation)되므로 `.env` 하드코딩만으론 부족하고, 사용자가 직접 키를 관리·교체할 수 있어야 한다.

## 결정
- DB 테이블 **`api_credential`**: `provider`, `name`, `value`, `meta`(jsonb), `active`, 타임스탬프.
- **사용자가 직접 INSERT**로 키를 넣고(pgAdmin 등), 앱은 읽어서 사용(읽기 위주).
- 헥사고날: `CredentialStore`(out-port) + TypeORM 어댑터. 도메인/유스케이스는 인터페이스로만 키를 받는다.
- **보관: 로컬 dev는 평문**(단순성 우선, CLAUDE.md §3.2). 키는 로컬 DB에만 있고 git에 안 올라간다. **암호화는 서버 배포 시** 어댑터 교체로 추가(포트 동일).

## 대안
- at-rest 암호화(AES-GCM + 마스터 키): 한 번 구현했으나 로컬 단일 사용자에겐 과해 제거. pgAdmin 직접 입력도 막힘. 배포 단계에서 재도입.
- `.env`만 사용: 회전·다중 키·런타임 교체가 불편.
- 외부 시크릿 매니저(Vault 등): 1인·초기 단계엔 과함. 추후 어댑터 교체로 승급 가능.

## 결과
키를 한곳(DB)에서 관리·교체. 사용자가 pgAdmin에서 평문으로 바로 INSERT. 신규 연동이 키 추가만으로 동작. 로그·에러에 키 노출은 금지(`Credential.masked()`). 운영 배포 시 암호화 어댑터로 승급.
