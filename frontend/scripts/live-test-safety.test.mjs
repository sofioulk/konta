import assert from "node:assert/strict";
import test from "node:test";
import { verifyServedFrontend, verifyContainerIsolation, requireIsolatedLiveTestTarget } from "./live-test-safety.mjs";

const isolated = '"VITE_API_URL": "http://127.0.0.1:18000"';

test("accepts the isolated served API target", () => {
  assert.doesNotThrow(() => verifyServedFrontend(isolated, "http://127.0.0.1:18000"));
});

test("rejects a normal or missing API target in the served frontend", () => {
  assert.throws(() => verifyServedFrontend(
    '"VITE_API_URL": "http://localhost:8000"',
    "http://127.0.0.1:18000"), /Live tests refused/);
  assert.throws(() => verifyServedFrontend(
    'export const http = axios.create({})',
    "http://127.0.0.1:18000"), /Live tests refused/);
});

const sharedRoot = "C:/Users/student/konta";
const project = "konta-phase3-test";
const network = project + "_test_only";
const labels = (name, service) => ({
  "com.docker.compose.project": name,
  "com.docker.compose.service": service,
});
const networks = (name) => ({ [name]: {} });

function target() {
  return {
    containers: {
      originalMysql: {
        Id: "normal-mysql", Config: { Labels: labels("konta", "mysql"), Env: ["MYSQL_DATABASE=konta_db"] },
        Mounts: [{ Type: "volume", Name: "konta_mysql_data", Source: "/volumes/normal", Destination: "/var/lib/mysql" }],
        NetworkSettings: { Networks: networks("konta_default") },
      },
      originalBackend: {
        Config: { Labels: labels("konta", "backend"), Env: [] },
        Mounts: [{ Type: "bind", Source: sharedRoot + "/backend", Destination: "/var/www/html" }],
      },
      testMysql: {
        Id: "test-mysql", Config: { Labels: labels(project, "mysql"), Env: ["MYSQL_DATABASE=konta_phase3_test"] },
        State: { Running: true },
        Mounts: [{ Type: "volume", Name: project + "_mysql_data", Source: "/volumes/test", Destination: "/var/lib/mysql" }],
        NetworkSettings: { Networks: networks(network) },
      },
      testBackend: {
        Config: { Labels: labels(project, "backend"), Env: [
          "DB_CONNECTION=mysql", "DB_HOST=mysql", "DB_DATABASE=konta_phase3_test",
          "DB_USERNAME=konta_phase3", "KONTA_TEST_DB_WRITE=isolated",
        ] },
        State: { Running: true },
        Mounts: [{ Type: "bind", Source: sharedRoot + "/backend", Destination: "/var/www/html" }],
        NetworkSettings: { Networks: networks(network) },
        HostConfig: { PortBindings: { "8000/tcp": [{ HostIp: "127.0.0.1", HostPort: "18000" }] } },
      },
      testFrontend: {
        Config: { Labels: labels(project, "frontend"), Env: ["VITE_API_URL=http://127.0.0.1:18000"] },
        State: { Running: true },
        Mounts: [{ Type: "bind", Source: sharedRoot + "/frontend", Destination: "/app" }],
        NetworkSettings: { Networks: networks(network) },
        HostConfig: { PortBindings: { "5173/tcp": [{ HostIp: "127.0.0.1", HostPort: "15173" }] } },
      },
    },
    options: {
      normalRoot: sharedRoot, sourceRoot: sharedRoot, databaseName: "konta_phase3_test",
      api: new URL("http://127.0.0.1:18000"), frontend: new URL("http://127.0.0.1:15173"),
    },
  };
}

test("allows one source folder with separate normal and test storage", () => {
  const { containers, options } = target();
  assert.doesNotThrow(() => verifyContainerIsolation(containers, options));
});

test("keeps supporting separate worktrees before integration", () => {
  const { containers, options } = target();
  options.normalRoot = sharedRoot + "-original";
  containers.originalBackend.Mounts[0].Source = options.normalRoot + "/backend";
  assert.doesNotThrow(() => verifyContainerIsolation(containers, options));
});

test("recognizes Docker Desktop's alias for the same Windows source", () => {
  const { containers, options } = target();
  containers.testBackend.Mounts[0].Source = "/run/desktop/mnt/host/c/Users/student/konta/backend";
  assert.doesNotThrow(() => verifyContainerIsolation(containers, options));
});

for (const [name, change] of [
  ["normal database", (c) => c.testBackend.Config.Env.push("DB_DATABASE=konta_db")],
  ["legacy database", (c, o) => { o.databaseName = "konta_phase3_legacy"; c.testMysql.Config.Env = ["MYSQL_DATABASE=konta_phase3_legacy"]; }],
  ["normal MySQL container", (c) => { c.testMysql.Id = c.originalMysql.Id; }],
  ["normal volume", (c) => { c.testMysql.Mounts[0] = c.originalMysql.Mounts[0]; }],
  ["normal network", (c) => { c.testBackend.NetworkSettings.Networks.konta_default = {}; }],
  ["normal port", (c) => { c.testBackend.HostConfig.PortBindings["8000/tcp"][0].HostPort = "8000"; }],
  ["wrong source", (c) => { c.testFrontend.Mounts[0].Source = sharedRoot + "-other/frontend"; }],
  ["normal Docker project", (c) => { c.testBackend.Config.Labels = labels("konta", "backend"); }],
]) {
  test("shared sources still reject " + name, () => {
    const { containers, options } = target();
    change(containers, options);
    assert.throws(() => verifyContainerIsolation(containers, options), /Live tests refused/);
  });
}

test("live guard still requires explicit write authorization before inspection", async () => {
  const previous = process.env.KONTA_LIVE_TEST_WRITE;
  delete process.env.KONTA_LIVE_TEST_WRITE;
  try {
    await assert.rejects(requireIsolatedLiveTestTarget(), /authorize test writes/);
  } finally {
    if (previous === undefined) delete process.env.KONTA_LIVE_TEST_WRITE;
    else process.env.KONTA_LIVE_TEST_WRITE = previous;
  }
});
