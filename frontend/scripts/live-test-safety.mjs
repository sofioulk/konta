import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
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

export async function requireIsolatedLiveTestTarget() {
  if (process.env.KONTA_LIVE_TEST_WRITE !== "isolated")
    refuse("set KONTA_LIVE_TEST_WRITE=isolated to authorize test writes.");

  const backendName = process.env.KONTA_TEST_BACKEND_CONTAINER;
  const mysqlName = process.env.KONTA_TEST_MYSQL_CONTAINER;
  const databaseName = process.env.KONTA_TEST_DATABASE;
  if (!backendName || !mysqlName || !databaseName || !process.env.API_URL ||
      !process.env.FRONTEND_URL)
    refuse("explicit test containers, database, API_URL and FRONTEND_URL are required.");

  const api = localUrl(process.env.API_URL, "API_URL");
  const frontend = localUrl(process.env.FRONTEND_URL, "FRONTEND_URL");
  if (api.port === "8000" || frontend.port === "5173" || api.origin === frontend.origin)
    refuse("the normal development ports cannot be used for live tests.");

  const originalMysqlId = docker(["compose", "ps", "-q", "mysql"]);
  if (!originalMysqlId) refuse("the original MySQL container could not be identified.");
  const originalMysql = inspect(originalMysqlId);
  const testMysql = inspect(mysqlName);
  const testBackend = inspect(backendName);
  const originalDatabase = environment(originalMysql).MYSQL_DATABASE;
  const mysqlEnv = environment(testMysql);
  const backendEnv = environment(testBackend);
  const originalVolume = originalMysql.Mounts.find((mount) => mount.Destination === "/var/lib/mysql");
  const testVolume = testMysql.Mounts.find((mount) => mount.Destination === "/var/lib/mysql");
  const binding = testBackend.HostConfig.PortBindings?.["8000/tcp"];

  if (!originalMysql.State.Running || !testMysql.State.Running || !testBackend.State.Running ||
      originalMysql.Id === testMysql.Id || !originalVolume || !testVolume ||
      originalVolume.Source === testVolume.Source ||
      !originalDatabase || databaseName === originalDatabase ||
      mysqlEnv.MYSQL_DATABASE !== databaseName ||
      backendEnv.DB_CONNECTION !== "mysql" || backendEnv.DB_HOST !== testMysql.Name.slice(1) ||
      backendEnv.DB_DATABASE !== databaseName || backendEnv.DB_URL ||
      !binding?.some((port) => port.HostIp === "127.0.0.1" && port.HostPort === api.port) ||
      existsSync(fileURLToPath(new URL("../../backend/bootstrap/cache/config.php", import.meta.url))))
    refuse("backend, database, volume or API port isolation could not be verified.");

  let servedFrontend;
  try {
    const response = await fetch(new URL("/src/services/api/httpClient.js", frontend));
    if (!response.ok) refuse("the isolated frontend is unavailable.");
    servedFrontend = await response.text();
  } catch {
    refuse("the isolated frontend is unavailable.");
  }
  if (!servedFrontend.includes(`"VITE_API_URL": ${JSON.stringify(api.origin)}`) ||
      !servedFrontend.includes('"VITE_DATA_SOURCE": "api"'))
    refuse("the frontend is not serving API mode against the isolated backend.");

  return { apiUrl: api.origin, frontendUrl: frontend.origin };
}
