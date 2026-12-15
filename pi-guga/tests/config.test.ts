import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig, parseConfig } from "../config.ts";

test("只保留原型的偏移配置时补齐默认值", () => {
	const config = parseConfig({ rightColumns: 3, bottomRows: 1 });
	assert.equal(config.rightColumns, 3);
	assert.equal(config.bottomRows, 1);
	assert.equal(config.height, 4);
	assert.deepEqual(config.animation, { speed: 1, minActionMs: 800 });
	assert.deepEqual(config.idle, {
		randomActions: true, minIntervalSeconds: 30, maxIntervalSeconds: 90, sleepAfterSeconds: 300,
	});
});

test("部分覆盖保留 false 和 0", () => {
	const config = parseConfig({
		enabled: false, animation: { minActionMs: 0 }, idle: { randomActions: false }, reactions: { success: false },
	});
	assert.equal(config.enabled, false);
	assert.deepEqual(config.animation, { speed: 1, minActionMs: 0 });
	assert.equal(config.idle.randomActions, false);
	assert.deepEqual(config.reactions, { success: false, error: true, waiting: true });
});

test("拒绝错误结构、越界配置和未知动作", () => {
	assert.throws(() => loadConfig('{"enabled":}'), SyntaxError);
	assert.throws(() => parseConfig(null), /config.json/);
	assert.throws(() => parseConfig({ height: 0 }), /height/);
	assert.throws(() => parseConfig({ bottomRows: -1 }), /bottomRows/);
	assert.throws(() => parseConfig({ rightColumns: 0.5 }), /rightColumns/);
	assert.throws(() => parseConfig({ enabled: "true" }), /enabled/);
	assert.throws(() => parseConfig({ animation: { speed: 0 } }), /animation.speed/);
	assert.throws(() => parseConfig({ idle: { minIntervalSeconds: 91 } }), /maxIntervalSeconds/);
	assert.throws(() => parseConfig({ reactions: [] }), /reactions/);
	assert.throws(() => parseConfig({ toolMapping: { read: "constructor" } }), /toolMapping.read/);
});
