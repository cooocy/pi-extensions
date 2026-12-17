import { readFileSync } from "node:fs";
import { animations, type Action } from "./animation.ts";

function object(value: unknown, path: string): Record<string, unknown> {
	if (value === undefined) return {};
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path} 必须是对象`);
	return value as Record<string, unknown>;
}

function flag(value: unknown, path: string) {
	if (value === undefined) return true;
	if (typeof value !== "boolean") throw new Error(`${path} 必须是布尔值`);
	return value;
}

function numberValue(value: unknown, path: string, fallback: number, rule: "positive" | "integer" | "positiveInteger" = "integer") {
	if (value === undefined) return fallback;
	if (rule === "positive") {
		if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new Error(`${path} 必须是正数`);
	} else if (typeof value !== "number" || !Number.isSafeInteger(value) || value < (rule === "positiveInteger" ? 1 : 0)) {
		throw new Error(`${path} 必须是${rule === "positiveInteger" ? "正" : "非负"}整数`);
	}
	return value;
}

export function parseConfig(input: unknown) {
	const config = object(input, "pi-guga.json");
	const animation = object(config.animation, "animation");
	const idle = object(config.idle, "idle");
	const reactions = object(config.reactions, "reactions");
	const toolMapping = new Map<string, Action>();
	for (const [tool, action] of Object.entries(object(config.toolMapping, "toolMapping"))) {
		if (typeof action !== "string" || !Object.hasOwn(animations, action)) {
			throw new Error(`toolMapping.${tool} 的动作无效，可用动作：${Object.keys(animations).join(", ")}`);
		}
		toolMapping.set(tool, action as Action);
	}
	const minIntervalSeconds = numberValue(idle.minIntervalSeconds, "idle.minIntervalSeconds", 30, "positive");
	const maxIntervalSeconds = numberValue(idle.maxIntervalSeconds, "idle.maxIntervalSeconds", 90, "positive");
	if (minIntervalSeconds > maxIntervalSeconds) throw new Error("idle.minIntervalSeconds 不能大于 idle.maxIntervalSeconds");

	return {
		enabled: flag(config.enabled, "enabled"),
		rightColumns: numberValue(config.rightColumns, "rightColumns", 0),
		bottomRows: numberValue(config.bottomRows, "bottomRows", 0),
		height: numberValue(config.height, "height", 4, "positiveInteger"),
		animation: {
			speed: numberValue(animation.speed, "animation.speed", 1, "positive"),
			minActionMs: numberValue(animation.minActionMs, "animation.minActionMs", 800),
		},
		idle: {
			randomActions: flag(idle.randomActions, "idle.randomActions"),
			minIntervalSeconds,
			maxIntervalSeconds,
			sleepAfterSeconds: numberValue(idle.sleepAfterSeconds, "idle.sleepAfterSeconds", 300, "positive"),
		},
		reactions: {
			success: flag(reactions.success, "reactions.success"),
			successLoops: numberValue(reactions.successLoops, "reactions.successLoops", 1, "positiveInteger"),
			error: flag(reactions.error, "reactions.error"),
			errorLoops: numberValue(reactions.errorLoops, "reactions.errorLoops", 1, "positiveInteger"),
			waiting: flag(reactions.waiting, "reactions.waiting"),
		},
		toolMapping,
	};
}

export type Config = ReturnType<typeof parseConfig>;

export function loadConfig(path: string) {
	let json: string;
	try {
		json = readFileSync(path, "utf8");
	} catch (error) {
		if (error instanceof Error && "code" in error && error.code === "ENOENT") return parseConfig({});
		throw error;
	}
	return parseConfig(JSON.parse(json));
}
