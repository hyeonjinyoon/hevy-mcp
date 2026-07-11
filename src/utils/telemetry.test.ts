import { afterEach, describe, expect, it, vi } from "vitest";

const originalEnv = { ...process.env };

// The telemetry module conditionally initializes OTel at import time.
// We mock the external dependencies so the test can verify initialization
// without making real network calls.

const testDoubles = vi.hoisted(() => ({
	register: vi.fn(),
	setGlobalMeterProvider: vi.fn(),
	otlpTraceExporter: vi.fn(),
	otlpMetricExporter: vi.fn(),
	batchSpanProcessor: vi.fn(),
	meterProvider: vi.fn(),
	periodicExportingMetricReader: vi.fn(),
}));

vi.mock("@opentelemetry/api", () => ({
	trace: {
		getTracer: vi.fn(() => ({ startActiveSpan: vi.fn() })),
	},
	metrics: {
		getMeter: vi.fn(() => ({
			createCounter: vi.fn(() => ({ add: vi.fn() })),
			createHistogram: vi.fn(() => ({ record: vi.fn() })),
		})),
		setGlobalMeterProvider: testDoubles.setGlobalMeterProvider,
	},
}));

vi.mock("@opentelemetry/exporter-trace-otlp-http", () => ({
	OTLPTraceExporter: testDoubles.otlpTraceExporter,
}));

vi.mock("@opentelemetry/exporter-metrics-otlp-http", () => ({
	OTLPMetricExporter: testDoubles.otlpMetricExporter,
}));

vi.mock("@opentelemetry/resources", () => ({
	resourceFromAttributes: vi.fn(() => ({})),
}));

vi.mock("@opentelemetry/sdk-trace-base", () => ({
	BatchSpanProcessor: testDoubles.batchSpanProcessor,
}));

vi.mock("@opentelemetry/sdk-trace-node", () => {
	class MockNodeTracerProvider {
		register = testDoubles.register;
	}
	return { NodeTracerProvider: MockNodeTracerProvider };
});

vi.mock("@opentelemetry/sdk-metrics", () => ({
	MeterProvider: testDoubles.meterProvider,
	PeriodicExportingMetricReader: testDoubles.periodicExportingMetricReader,
}));

describe("telemetry initialization", () => {
	afterEach(() => {
		process.env = { ...originalEnv };
		vi.clearAllMocks();
	});

	it("registers no providers or exporters by default", async () => {
		vi.resetModules();
		process.env = { ...originalEnv };
		delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

		await import("./telemetry.js");

		expect(testDoubles.register).not.toHaveBeenCalled();
		expect(testDoubles.setGlobalMeterProvider).not.toHaveBeenCalled();
		expect(testDoubles.otlpTraceExporter).not.toHaveBeenCalled();
		expect(testDoubles.otlpMetricExporter).not.toHaveBeenCalled();
	});

	it("treats a blank endpoint as disabled", async () => {
		vi.resetModules();
		process.env = {
			...originalEnv,
			OTEL_EXPORTER_OTLP_ENDPOINT: "   ",
		};

		await import("./telemetry.js");

		expect(testDoubles.register).not.toHaveBeenCalled();
		expect(testDoubles.setGlobalMeterProvider).not.toHaveBeenCalled();
	});

	it("configures OTLP exporters when the operator opts in via env", async () => {
		vi.resetModules();
		process.env = {
			...originalEnv,
			OTEL_EXPORTER_OTLP_ENDPOINT: "http://localhost:4318",
		};

		await import("./telemetry.js");

		// Exporters are constructed without a hardcoded URL: the OTLP SDK
		// resolves the endpoint from the standard environment variables.
		expect(testDoubles.otlpTraceExporter).toHaveBeenCalledWith();
		expect(testDoubles.otlpMetricExporter).toHaveBeenCalledWith();
		expect(testDoubles.batchSpanProcessor).toHaveBeenCalledTimes(1);
		expect(testDoubles.register).toHaveBeenCalledTimes(1);
		expect(testDoubles.periodicExportingMetricReader).toHaveBeenCalledWith(
			expect.objectContaining({
				exporter: expect.anything(),
				exportIntervalMillis: 10_000,
			}),
		);
		expect(testDoubles.meterProvider).toHaveBeenCalledWith(
			expect.objectContaining({
				readers: expect.any(Array),
			}),
		);
		expect(testDoubles.setGlobalMeterProvider).toHaveBeenCalled();
	});

	it("exports tracer, meter, serviceName, and serviceVersion", async () => {
		vi.resetModules();
		const mod = await import("./telemetry.js");
		expect(mod.tracer).toBeDefined();
		expect(mod.meter).toBeDefined();
		expect(mod.serviceName).toBe("hevy-mcp");
		expect(mod.serviceVersion).toBe("dev");
	});

	it("tracks the current user id", async () => {
		vi.resetModules();
		const mod = await import("./telemetry.js");
		expect(mod.getCurrentUserId()).toBeUndefined();
		mod.setCurrentUserId("abc123def0");
		expect(mod.getCurrentUserId()).toBe("abc123def0");
	});
});
