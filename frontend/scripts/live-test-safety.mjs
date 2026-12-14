import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const localHosts = new Set(["localhost", "127.0.0.1"]);

function refuse(reason) {
  throw new Error(`Live tests refused: ${reason}`);
}

function docker(args) {
  try {
    return execFileSync("docker", args, {
      cwd: projectRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
  } catch {
    refuse("Docker isolation could not be verified.");
  }
}

function inspect(container) {
  try {
    return JSON.parse(docker(["inspect", container]))[0];
  } catch {
    refuse("a test container could not be inspected.");
  }
}

function environment(container) {
  return Object.fromEntries(
    container.Config.Env.map((item) => {
      const separator = item.indexOf("=");
      return [item.slice(0, separator), item.slice(separator + 1)];
    }),
  );
}

function samePath(left, right) {
  const normalized = (value) => value.replaceAll("\\", "/")
    .replace(/\/+/g, "/")
    .replace(/^\/run\/desktop\/mnt\/host\/([a-z])\//i, "$1:/")
    .replace(/\/$/, "").toLowerCase();
  return normalized(left) === normalized(right);
}

function sourceMount(container, destination) {
  return container.Mounts.find((mount) => mount.Type === "bind" && mount.Destination === destination)?.Source;
}

function networkNames(container) {
  return Object.keys(container.NetworkSettings.Networks ?? {});
}

function localUrl(value, name) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" || !localHosts.has(url.hostname) || !url.port ||
        url.pathname !== "/" || url.search || url.hash)
      refuse(`${name} must be an explicit local HTTP origin.`);
    return url;
  } catch {
    refuse(`${name} must be an explicit local HTTP origin.`);
  }
}

export function verifyServedFrontend(served, apiOrigin) {
  if (!served.includes(`"VITE_API_URL": ${JSON.stringify(apiOrigin)}`))
    refuse("the frontend is not serving the isolated backend API target.");
}

export function verifyContainerIsolation(
  { originalMysql, originalBackend, testMysql, testBackend, testFrontend },
  { normalRoot, sourceRoot = projectRoot, databaseName, api, frontend },
) {
  const originalDatabase = environment(originalMysql).MYSQL_DATABASE;
  const mysqlEnv = environment(testMysql);
  const backendEnv = environment(testBackend);
  const frontendEnv = environment(testFrontend);
  const originalVolume = originalMysql.Mounts.find((mount) => mount.Destination === "/var/lib/mysql");
  const testVolume = testMysql.Mounts.find((mount) => mount.Destination === "/var/lib/mysql");
  const apiBinding = testBackend.HostConfig.PortBindings?.["8000/tcp"];
  const frontendBinding = testFrontend.HostConfig.PortBindings?.["5173/tcp"];
  const normalNetworks = networkNames(originalMysql);
  const testNetworks = networkNames(testMysql);
  const testNetwork = "konta-phase3-test_test_only";

  if (originalMysql.Config.Labels?.["com.docker.compose.project"] !== "konta" ||
      originalMysql.Config.Labels?.["com.docker.compose.service"] !== "mysql" ||
      originalBackend.Config.Labels?.["com.docker.compose.project"] !== "konta" ||
      !samePath(sourceMount(originalBackend, "/var/www/html") ?? "", `${normalRoot}/backend`) ||
      testMysql.Config.Labels?.["com.docker.compose.project"] !== "konta-phase3-test" ||
      testMysql.Config.Labels?.["com.docker.compose.service"] !== "mysql" ||
      testBackend.Config.Labels?.["com.docker.compose.project"] !== "konta-phase3-test" ||
      testBackend.Config.Labels?.["com.docker.compose.service"] !== "backend" ||
      testFrontend.Config.Labels?.["com.docker.compose.project"] !== "konta-phase3-test" ||
      testFrontend.Config.Labels?.["com.docker.compose.service"] !== "frontend" ||
      !testMysql.State.Running || !testBackend.State.Running || !testFrontend.State.Running ||
      originalMysql.Id === testMysql.Id || !originalVolume || !testVolume ||
      originalVolume.Type !== "volume" || originalVolume.Name !== "konta_mysql_data" ||
      testVolume.Type !== "volume" || testVolume.Name !== "konta-phase3-test_mysql_data" ||
      originalVolume.Source === testVolume.Source ||
      !testNetworks.includes(testNetwork) || normalNetworks.includes(testNetwork) ||
      !networkNames(testBackend).includes(testNetwork) ||
      !networkNames(testFrontend).includes(testNetwork) ||
      networkNames(testBackend).some((name) => normalNetworks.includes(name)) ||
      networkNames(testFrontend).some((name) => normalNetworks.includes(name)) ||
      !samePath(sourceMount(testBackend, "/var/www/html") ?? "", `${sourceRoot}/backend`) ||
      !samePath(sourceMount(testFrontend, "/app") ?? "", `${sourceRoot}/frontend`) ||
      !originalDatabase || databaseName === originalDatabase ||
      mysqlEnv.MYSQL_DATABASE !== databaseName ||
      databaseName !== "konta_phase3_test" ||
      backendEnv.DB_CONNECTION !== "mysql" || backendEnv.DB_HOST !== "mysql" ||
      backendEnv.DB_DATABASE !== databaseName || backendEnv.DB_URL ||
      backendEnv.DB_USERNAME !== "konta_phase3" ||
      backendEnv.KONTA_TEST_DB_WRITE !== "isolated" ||
      frontendEnv.VITE_API_URL !== api.origin ||
      !apiBinding?.some((port) => port.HostIp === "127.0.0.1" && port.HostPort === api.port) ||
      !frontendBinding?.some((port) => port.HostIp === "127.0.0.1" && port.HostPort === frontend.port))
    refuse("backend, database, volume or API port isolation could not be verified.");
}

export async function requireIsolatedLiveTestTarget() {
  if (process.env.KONTA_LIVE_TEST_WRITE !== "isolated")
    refuse("set KONTA_LIVE_TEST_WRITE=isolated to authorize test writes.");

  const backendName = process.env.KONTA_TEST_BACKEND_CONTAINER;
  const frontendName = process.env.KONTA_TEST_FRONTEND_CONTAINER;
  const mysqlName = process.env.KONTA_TEST_MYSQL_CONTAINER;
  const databaseName = process.env.KONTA_TEST_DATABASE;
  const normalRoot = process.env.KONTA_NORMAL_SOURCE_ROOT;
  if (!backendName || !frontendName || !mysqlName || !databaseName ||
      !normalRoot || !process.env.API_URL || !process.env.FRONTEND_URL)
    refuse("explicit test containers, normal source, database and URLs are required.");

  const api = localUrl(process.env.API_URL, "API_URL");
  const frontend = localUrl(process.env.FRONTEND_URL, "FRONTEND_URL");
  if (api.port === "8000" || frontend.port === "5173" || api.origin === frontend.origin)
    refuse("the normal development ports cannot be used for live tests.");

  // These are the attested NORMAL identities, independent of the current checkout.
  const originalMysql = inspect("konta-mysql-1");
  const originalBackend = inspect("konta-backend-1");
  const testMysql = inspect(mysqlName);
  const testBackend = inspect(backendName);
  const testFrontend = inspect(frontendName);
  verifyContainerIsolation(
    { originalMysql, originalBackend, testMysql, testBackend, testFrontend },
    { normalRoot, sourceRoot: projectRoot, databaseName, api, frontend },
  );
  // Resolve the backend's actual cache path without bootstrapping providers or opening the database.
  const configState = docker(["exec", "--workdir", "/var/www/html", backendName, "php", "-r",
    "require 'vendor/autoload.php'; $app = require 'bootstrap/app.php'; echo $app->configurationIsCached() ? 'cached' : 'uncached';",
  ]);
  if (configState !== "uncached")
    refuse("cached Laravel configuration is not allowed for live tests.");

  const probeUrl = new URL("/src/services/api/httpClient.js", frontend);
  const probeStarted = Date.now();
  const unavailable = (stage, details) => refuse("the isolated frontend is unavailable. " + JSON.stringify({
    method: "GET", endpoint: probeUrl.origin + probeUrl.pathname,
    startedAt: new Date(probeStarted).toISOString(), elapsedMs: Date.now() - probeStarted,
    stage, ...details,
  }));
  let response;
  try {
    // This one-shot probe follows blocking Docker checks; do not retain an idle socket between checks.
    response = await fetch(probeUrl, { headers: { Connection: "close" } });
  } catch (error) {
    unavailable("connection", { errorName: error?.name ?? null, errorCode: error?.cause?.code ?? error?.code ?? null });
  }
  if (!response.ok)
    unavailable("http-response", { status: response.status, statusText: response.statusText, contentType: response.headers.get("content-type") });
  let servedFrontend;
  try {
    servedFrontend = await response.text();
  } catch (error) {
    unavailable("response-body", { status: response.status, errorName: error?.name ?? null, errorCode: error?.cause?.code ?? error?.code ?? null });
  }
  verifyServedFrontend(servedFrontend, api.origin);

  return { apiUrl: api.origin, frontendUrl: frontend.origin };
}
