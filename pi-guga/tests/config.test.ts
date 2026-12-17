import assert from "node:assert/strict";
import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
	assert.deepEqual(config.reactions, { success: false, successLoops: 1, error: true, errorLoops: 1, waiting: true });
});

test("反馈播放次数必须是正整数", () => {
	for (const key of ["successLoops", "errorLoops"]) {
		for (const value of [0, -1, 1.5, "3", true]) {
			assert.throws(() => parseConfig({ reactions: { [key]: value } }), new RegExp(key));
		}
	}
});

test("个人配置缺失时不写盘，重读时使用最新值并报告无效 JSON", (t) => {
	const dir = mkdtempDisposableSync(join(tmpdir(), "pi-guga-"));
	t.after(() => dir.remove());
	const path = join(dir.path, "pi-guga.json");
	assert.deepEqual(loadConfig(path), parseConfig({}));
	assert.equal(existsSync(path), false);
	writeFileSync(path, '{"height":6}');
	assert.equal(loadConfig(path).height, 6);
	writeFileSync(path, '{"enabled":}');
	assert.throws(() => loadConfig(path), SyntaxError);
});

test("拒绝错误结构、越界配置和未知动作", () => {
	assert.throws(() => parseConfig(null), /pi-guga\.json/);
	assert.throws(() => parseConfig({ height: 0 }), /height/);
	assert.throws(() => parseConfig({ bottomRows: -1 }), /bottomRows/);
	assert.throws(() => parseConfig({ rightColumns: 0.5 }), /rightColumns/);
	assert.throws(() => parseConfig({ enabled: "true" }), /enabled/);
	assert.throws(() => parseConfig({ animation: { speed: 0 } }), /animation.speed/);
	assert.throws(() => parseConfig({ idle: { minIntervalSeconds: 91 } }), /maxIntervalSeconds/);
	assert.throws(() => parseConfig({ reactions: [] }), /reactions/);
	assert.throws(() => parseConfig({ toolMapping: { read: "constructor" } }), /toolMapping.read/);
});
