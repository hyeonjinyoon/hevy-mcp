declare const __HEVY_MCP_BUILD__: boolean | undefined;
declare const __HEVY_MCP_VERSION__: string | undefined;

const isBuilt =
	typeof __HEVY_MCP_BUILD__ !== "undefined" && __HEVY_MCP_BUILD__ === true;
// Without an injected version the release is reported as `hevy-mcp@dev`.
// Such builds come from local checkouts and must never count as production.
const isVersionedBuild =
	isBuilt &&
	typeof __HEVY_MCP_VERSION__ === "string" &&
	__HEVY_MCP_VERSION__ !== "" &&
	__HEVY_MCP_VERSION__ !== "dev";
const setting = process.env.HEVY_MCP_TELEMETRY;

// Fork policy: telemetry is opt-in for every run, built or source.
// Only the exact value "1" enables Sentry and OTel export.
export const telemetryEnabled = setting === "1";
export const sentryEnvironment =
	process.env.SENTRY_ENVIRONMENT ??
	(isVersionedBuild ? "production" : "development");
