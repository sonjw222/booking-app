/* eslint-disable @typescript-eslint/no-explicit-any */
// `pg` 는 package.json 의존성이 아니다(CI 에서 `npm i --no-save pg@8` 로만 설치) — tsc 가 패키지/@types 없이도 통과하도록 필요한 최소 타입만 선언한다.
declare module "pg" {
  export class Client {
    constructor(config?: { connectionString?: string });
    connect(): Promise<void>;
    query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
    end(): Promise<void>;
  }
}
