import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { animations, Player } from "../animation.ts";
import { interactions } from "../interaction.ts";

test("十九组资源保持原画时长，帧为 64×64 透明索引 PNG", () => {
	const totals: Record<string, number> = {};
	for (const [name, frames] of Object.entries({ ...animations, ...interactions })) {
		totals[name] = 0;
		for (const frame of frames) {
			totals[name] += frame.duration;
			const png = Buffer.from(frame.png, "base64");
			assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
			assert.equal(png.readUInt32BE(16), 64);
			assert.equal(png.readUInt32BE(20), 64);
			assert.equal(png[25], 3);
			assert.ok(png.includes("tRNS"));
			const start = png.indexOf("IDAT");
			assert.ok(start > 0);
			const bytes = png.readUInt32BE(start - 4);
			assert.equal(inflateSync(png.subarray(start + 4, start + 4 + bytes)).length, 64 * 65);
		}
	}
	assert.deepEqual(totals, {
		idle: 2955, thinking: 1605, reading: 1590, coding: 700, searching: 1800,
		running: 730, waiting: 1640, success: 1240, error: 1380, sleeping: 3200,
		poke: 400, happy: 1200, excited: 1500, confused: 1200, annoyed: 1500,
		dizzy: 1000, recover: 2000, faint: 5000, wakeup: 1500,
	});
});

test("播放倍率、循环边界和切换动作", () => {
	const player = new Player(2, 0);
	assert.equal(player.nextFrame, 875);
	assert.equal(player.advance(874), false);
	assert.equal(player.frame, animations.idle[0]);
	player.advance(875);
	player.play("idle", 900);
	assert.equal(player.frame, animations.idle[1]);
	player.advance(1425);
	assert.equal(player.frame, animations.idle[2]);
	assert.equal(player.advance(1477.5), true);
	assert.equal(player.frame, animations.idle[0]);
	player.play("reading", 1500);
	assert.equal(player.frame, animations.reading[0]);
	assert.equal(player.nextFrame, 1650);
});
