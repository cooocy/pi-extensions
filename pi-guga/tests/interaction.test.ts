import assert from "node:assert/strict";
import test from "node:test";
import { parseConfig } from "../config.ts";
import { interactions } from "../interaction.ts";
import { GugaState } from "../state.ts";

const click = { type: "click" } as const;

function repeat(state: GugaState, count: number) {
	for (let i = 1; i <= count; i++) state.update(i * 100, click);
}

test("三秒滚动窗口，第三下按一秒边界区分快慢", () => {
	for (const gap of [500, 501]) {
		const state = new GugaState(parseConfig({}), 0);
		state.update(0, click);
		assert.equal(state.frame, interactions.poke[0]);
		state.update(gap, click);
		assert.equal(state.frame, interactions.happy[0]);
		state.update(gap * 2, click);
		assert.ok((gap === 500 ? interactions.excited : interactions.happy).some((f) => f === state.frame));
		state.update(3000, click);
		assert.equal(state.frame, interactions.excited[0]);
		state.update(6001, click);
		assert.equal(state.frame, interactions.poke[0]);
	}
});

test("连击升级，延长头晕不重播首帧，恢复时再点重新头晕", () => {
	const state = new GugaState(parseConfig({}), 0);
	repeat(state, 6);
	assert.equal(state.frame, interactions.confused[0]);
	for (let i = 7; i <= 9; i++) state.update(i * 100, click);
	assert.equal(state.frame, interactions.annoyed[0]);
	for (let i = 10; i <= 13; i++) state.update(i * 100, click);
	assert.equal(state.frame, interactions.dizzy[0]);
	state.update(1550, click);
	assert.equal(state.frame, interactions.dizzy[2]);
	state.update(4300);
	assert.equal(state.frame, interactions.dizzy[0]);
	state.update(4550);
	assert.equal(state.frame, interactions.recover[0]);
	state.update(4600, click);
	assert.equal(state.frame, interactions.dizzy[0]);
	state.update(9600);
	assert.equal(state.frame, state.player.frame);
});

test("第 30 下晕倒，五秒内点击不延长，随后从头计数", () => {
	const state = new GugaState(parseConfig({}), 0);
	repeat(state, 30);
	assert.equal(state.frame, interactions.faint[0]);
	state.update(7999, click);
	assert.equal(state.frame, interactions.faint.at(-1));
	state.update(8000, click);
	assert.equal(state.frame, interactions.poke[0]);
});

test("唤醒动画长于休眠间隔，从互动结束重新倒计时", () => {
	const state = new GugaState(parseConfig({ idle: { sleepAfterSeconds: 1 } }), 0);
	state.update(1000);
	assert.equal(state.player.action, "sleeping");
	state.update(1001, click);
	assert.equal(state.frame, interactions.wakeup[0]);
	state.update(2501);
	state.update(3500);
	assert.equal(state.player.action, "idle");
	state.update(3501);
	assert.equal(state.player.action, "sleeping");
	state.update(3502, click);
	state.update(3503, click);
	assert.equal(state.frame, interactions.happy[0]);
});

test("工作持续推进，等待、错误、结算与新任务清空互动", () => {
	const state = new GugaState(parseConfig({ animation: { minActionMs: 0 } }), 0);
	repeat(state, 30);
	state.update(3100, { type: "agent_start" });
	assert.equal(state.frame, state.player.frame);
	state.update(3110, click);
	state.update(3120, { type: "tool_execution_start", toolCallId: "a", toolName: "read" });
	assert.equal(state.player.action, "reading");
	assert.equal(state.frame, interactions.poke[0]);
	state.update(3510);
	assert.equal(state.frame, state.player.frame);
	state.update(3520, click);
	state.update(3530, { type: "ui_prompt_start" });
	assert.equal(state.canClick, false);
	state.update(3540, click);
	assert.equal(state.frame, state.player.frame);
	state.update(3550, { type: "ui_prompt_end" });
	state.update(3560, click);
	assert.equal(state.frame, interactions.poke[0]);
	state.update(3570, { type: "tool_execution_end", toolCallId: "a", isError: true });
	assert.equal(state.canClick, false);
	assert.equal(state.frame, state.player.frame);
	state.update(3580, { type: "assistant_end", reason: "stop" });
	state.update(3590, { type: "agent_settled", aborted: false });
	assert.equal(state.canClick, false);
	state.update(3600, { type: "agent_start" });
	state.update(3610, click);
	state.update(3620, { type: "agent_settled", aborted: true });
	assert.equal(state.frame, state.player.frame);
});

test("随机摇摆不是完成反馈，允许点击", () => {
	const idle = { minIntervalSeconds: 1, maxIntervalSeconds: 1 };
	const state = new GugaState(parseConfig({ idle }), 0, () => 0.95);
	state.update(1000);
	assert.equal(state.player.action, "success");
	assert.equal(state.canClick, true);
	state.update(1001, click);
	assert.equal(state.frame, interactions.poke[0]);
});
