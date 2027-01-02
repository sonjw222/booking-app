import { startGateway } from "../../scripts/pilot-qa/gateway.mjs";
import { CFG } from "../../scripts/pilot-qa/env.mjs";

export default async function setup() {
  // 이미 떠 있으면(브라우저 QA 용으로 따로 띄운 게이트웨이) 재사용한다.
  const alive = await fetch(`http://127.0.0.1:${CFG.gatewayPort}/__stats`).then((r) => r.ok, () => false);
  if (alive) return;
  const server = await startGateway();
  return () => { server.close(); };
}
