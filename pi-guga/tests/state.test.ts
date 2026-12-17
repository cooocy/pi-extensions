import assert from "node:assert/strict";
import test from "node:test";
import { animations } from "../animation.ts";
import { parseConfig } from "../config.ts";
import { GugaState } from "../state.ts";

function start(toolCallId: string, toolName: string, parentToolCallId?: string) {
	return { type: "tool_execution_start", toolCallId, toolName, parentToolCallId } as const;
}

function end(toolCallId: string, isError = false) {
	return { type: "tool_execution_end", toolCallId, isError } as const;
}

function running(overrides: Record<string, unknown> = {}) {
	const state = new GugaState(parseConfig({ animation: { minActionMs: 0 }, ...overrides }), 0);
	state.update(0, { type: "agent_start" });
	return state;
}

function finishCycle(state: GugaState) {
	const frames = animations[state.player.action];
	for (let i = 0; i < frames.length; i++) state.update(state.player.nextFrame);
}

test("最近的叶子工具优先，乱序结束不会提前待机", () => {
	const state = running({ toolMapping: { review: "reading" } });
	state.update(1, start("root", "codemode"));
	assert.equal(state.player.action, "coding");
	state.update(2, start("a", "grep", "root"));
	assert.equal(state.player.action, "searching");
	state.update(3, start("b", "review", "root"));
	state.update(4, end("a"));
	state.update(5, end("missing", true));
	assert.equal(state.player.action, "reading");
	state.update(6, end("b"));
	assert.equal(state.player.action, "coding");
	state.update(7, end("root"));
	state.update(8, start("c", "unknown"));
	assert.equal(state.player.action, "thinking");
});

test("工具短时间连续切换时不排队回放，重复动作不延长展示期", () => {
	const state = running({ animation: { minActionMs: 800 } });
	state.update(10, start("a", "read"));
	state.update(20, end("a"));
	state.update(30, start("b", "read"));
	state.update(40, start("c", "grep"));
	state.update(50, end("c"));
	state.update(60, start("d", "bash"));
	state.update(809);
	assert.equal(state.player.action, "reading");
	state.update(810);
	assert.equal(state.player.action, "running");
});

test("多重交互和 ask_user 全部结束后恢复最新工作", () => {
	const state = running({ animation: { minActionMs: 800 } });
	state.update(1, start("a", "read"));
	state.update(2, start("b", "ask_user"));
	state.update(3, { type: "ui_prompt_start" });
	state.update(4, { type: "ui_prompt_start" });
	state.update(5, start("c", "write"));
	state.update(6, end("b"));
	state.update(7, { type: "ui_prompt_end" });
	assert.equal(state.player.action, "waiting");
	state.update(8, { type: "ui_prompt_end" });
	assert.equal(state.player.action, "coding");
});

test("工具错误只反馈一轮，不覆盖恢复后的成功结果", () => {
	const state = running();
	state.update(1, start("a", "read"));
	state.update(2, start("b", "edit"));
	state.update(3, end("a", true));
	const deadline = state.player.nextFrame;
	state.update(4, end("b", true));
	assert.equal(state.player.nextFrame, deadline);
	assert.equal(state.player.action, "error");
	finishCycle(state);
	assert.equal(state.player.action, "thinking");
	state.update(2000, { type: "assistant_end", reason: "stop" });
	state.update(2001, { type: "agent_settled", aborted: false });
	assert.equal(state.player.action, "success");
	finishCycle(state);
	assert.equal(state.player.action, "idle");
});

test("成功和最终错误分别按配置次数播放", () => {
	for (const [reason, action, loops] of [["stop", "success", 3], ["error", "error", 2]] as const) {
		const state = running({ reactions: { successLoops: 3, errorLoops: 2 } });
		state.update(500, { type: "assistant_end", reason });
		state.update(501, { type: "agent_settled", aborted: false });
		for (let i = 0; i < loops; i++) {
			assert.equal(state.player.action, action);
			finishCycle(state);
		}
		assert.equal(state.player.action, "idle");
	}
});

test("连续工具错误不重置剩余播放次数", () => {
	const state = running({ reactions: { errorLoops: 2 } });
	state.update(1, start("a", "read"));
	state.update(2, start("b", "edit"));
	state.update(3, end("a", true));
	finishCycle(state);
	assert.equal(state.player.action, "error");
	state.update(state.player.nextFrame - 1, end("b", true));
	finishCycle(state);
	assert.equal(state.player.action, "thinking");
});

test("重试前不结算，快速成功保留思考时间，下一任务抢占庆祝", () => {
	const state = running();
	state.update(10, { type: "assistant_end", reason: "error" });
	state.update(20, { type: "turn_start" });
	state.update(30, { type: "assistant_end", reason: "stop" });
	state.update(40, { type: "agent_settled", aborted: false });
	assert.equal(state.player.action, "thinking");
	state.update(500);
	assert.equal(state.player.action, "success");
	state.update(501, { type: "agent_start" });
	assert.equal(state.player.action, "thinking");
});

test("取消、截断和未知结果不庆祝，最终错误只反馈一次", () => {
	for (const reason of ["error", "aborted", "length", "toolUse", "deferred", ""]) {
		const state = running();
		state.update(1, { type: "assistant_end", reason });
		state.update(2, { type: "agent_settled", aborted: false });
		assert.equal(state.player.action, reason === "error" ? "error" : "idle");
		if (reason === "error") finishCycle(state);
		assert.equal(state.player.action, "idle");
	}
	const state = running();
	state.update(1, start("a", "bash"));
	state.update(2, { type: "agent_settled", aborted: true });
	state.update(3, end("a", true));
	assert.equal(state.player.action, "idle");
});

test("随机动作不刷新睡眠截止时间，新任务立即唤醒", () => {
	const config = parseConfig({ idle: { minIntervalSeconds: 1, maxIntervalSeconds: 1, sleepAfterSeconds: 4 } });
	const state = new GugaState(config, 0, () => 0.25);
	assert.equal(state.update(0), 1000);
	state.update(1000);
	assert.equal(state.player.action, "searching");
	finishCycle(state);
	assert.equal(state.player.action, "idle");
	state.update(3800);
	state.update(4000);
	assert.equal(state.player.action, "sleeping");
	state.update(4010, { type: "agent_start" });
	assert.equal(state.player.action, "thinking");
});

test("关掉反馈不改变工作、结算和睡眠状态", () => {
	const state = running({
		reactions: { waiting: false, error: false, success: false },
		idle: { randomActions: false, sleepAfterSeconds: 1 },
	});
	state.update(1, start("a", "ask_user"));
	state.update(2, { type: "ui_prompt_start" });
	assert.equal(state.player.action, "thinking");
	state.update(3, { type: "ui_prompt_end" });
	state.update(4, end("a", true));
	assert.equal(state.player.action, "thinking");
	state.update(500, { type: "assistant_end", reason: "stop" });
	state.update(501, { type: "agent_settled", aborted: false });
	assert.equal(state.player.action, "idle");
	state.update(1501);
	assert.equal(state.player.action, "sleeping");
});
