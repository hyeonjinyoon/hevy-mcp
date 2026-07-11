/**
 * Centralized telemetry initialization.
 *
 * This module MUST be imported before any other application code.
 *
 * Telemetry is DISABLED by default: no exporter is registered and every
 * span/metric call in this codebase is a no-op, so nothing ever leaves the
 * machine. To collect telemetry into infrastructure YOU control, opt in by
 * setting the standard OTEL_EXPORTER_OTLP_ENDPOINT environment variable
 * (plus OTEL_EXPORTER_OTLP_HEADERS for auth, if your collector needs it).
 *
 * This fork intentionally removed the upstream Sentry SDK (which shipped a
 * hardcoded DSN) and the build-time OTel collector token that exported
 * traces and metrics to the upstream maintainer's infrastructure.
 */

import { trace, metrics } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import {
	MeterProvider,
	PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";

declare const __HEVY_MCP_NAME__: string | undefined;
declare const __HEVY_MCP_VERSION__: string | undefined;

const name =
	typeof __HEVY_MCP_NAME__ === "string" ? __HEVY_MCP_NAME__ : "hevy-mcp";
const version =
	typeof __HEVY_MCP_VERSION__ === "string" ? __HEVY_MCP_VERSION__ : "dev";

const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();

if (otlpEndpoint) {
	const resource = resourceFromAttributes({
		"service.name": name,
		"service.version": version,
	});

	// The OTLP HTTP exporters resolve their target URL and headers from the
	// standard OTEL_EXPORTER_OTLP_* environment variables, so no endpoint is
	// ever hardcoded here.
	const tracerProvider = new NodeTracerProvider({
		resource,
		spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter())],
	});
	tracerProvider.register();

	const meterProvider = new MeterProvider({
		resource,
		readers: [
			new PeriodicExportingMetricReader({
				exporter: new OTLPMetricExporter(),
				exportIntervalMillis: 10_000,
			}),
		],
	});
	metrics.setGlobalMeterProvider(meterProvider);

	console.error(`Telemetry enabled: exporting OTLP data to ${otlpEndpoint}`);
}

// --- Shared instances for the rest of the codebase ---
// Without the opt-in above these resolve to no-op implementations.
export const tracer = trace.getTracer(name);
export const meter = metrics.getMeter(name);

/**
 * Bundled service identity — avoids passing name and version as
 * separate primitives throughout the codebase (Data Clumps smell).
 */
export interface ServiceInfo {
	readonly name: string;
	readonly version: string;
}

export const serviceInfo: ServiceInfo = { name, version } as const;

// Keep individual exports for backward compatibility
export { name as serviceName, version as serviceVersion };

// --- User context for span attributes ---
let currentUserId: string | undefined;

export function setCurrentUserId(id: string): void {
	currentUserId = id;
}

export function getCurrentUserId(): string | undefined {
	return currentUserId;
}
