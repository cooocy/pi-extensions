import { Player, type Action } from "./animation.ts";
import type { Config } from "./config.ts";
import { Interaction } from "./interaction.ts";

const tools = new Map<string, Action>([
	["read", "reading"], ["fetch_content", "reading"], ["get_search_content", "reading"],
	["get_subagent_result", "reading"], ["write", "coding"], ["edit", "coding"], ["codemode", "coding"],
	["grep", "searching"], ["find", "searching"], ["ls", "searching"], ["web_search", "searching"],
	["source_check", "searching"], ["bash", "running"], ["subagent", "running"],
	["ask_user", "waiting"], ["todo", "thinking"],
]);

export type Signal =
	| { type: "click" | "agent_start" | "turn_start" | "ui_prompt_start" | "ui_prompt_end" }
	| { type: "assistant_end"; reason: string }
	| { type: "tool_execution_start"; toolCallId: string; toolName: string; parentToolCallId?: string }
	| { type: "tool_execution_end"; toolCallId: string; isError: boolean }
	| { type: "agent_settled"; aborted: boolean };

export class GugaState {
	readonly player: Player;
	private readonly interaction = new Interaction();

	get frame() {
		return this.interaction.frame ?? this.player.frame;
	}

	get canClick() {
		return !this.feedback && this.player.action !== "waiting";
	}

	private readonly config: Config;
	private readonly random: () => number;
	private readonly active = new Map<string, { action: Action; parent?: string }>();
	private running = false;
	private prompts = 0;
	private reason = "";
	private holdUntil = 0;
	private sleepAt = Infinity;
	private randomAt = Infinity;
	private feedback?: { action: "success" | "error"; remaining: number };
	private idleAction?: Action;

	constructor(config: Config, now: number, random = Math.random) {
		this.config = config;
		this.random = random;
		this.player = new Player(config.animation.speed, now);
		this.rest(now);
	}

	private rest(now: number) {
		this.sleepAt = now + this.config.idle.sleepAfterSeconds * 1000;
		this.scheduleRandom(now);
	}

	private scheduleRandom(now: number) {
		const { randomActions, minIntervalSeconds, maxIntervalSeconds } = this.config.idle;
		this.randomAt = randomActions
			? now + (minIntervalSeconds + (maxIntervalSeconds - minIntervalSeconds) * this.random()) * 1000
			: Infinity;
	}

	private toolAction() {
		const parents = new Set<string>();
		for (const call of this.active.values()) if (call.parent) parents.add(call.parent);
		let latest: Action | undefined;
		for (const [id, call] of this.active) {
			if (call.action === "waiting" && this.config.reactions.waiting) return "waiting";
			if (!parents.has(id)) latest = call.action === "waiting" ? "thinking" : call.action;
		}
		return latest;
	}

	private handle(event: Signal, now: number) {
		const { reactions, toolMapping } = this.config;
		switch (event.type) {
			case "agent_start":
				this.running = true;
				this.active.clear();
				this.feedback = undefined;
				this.holdUntil = 0;
				this.reason = "";
				break;
			case "turn_start":
				this.reason = "";
				break;
			case "assistant_end":
				this.reason = event.reason;
				break;
			case "tool_execution_start":
				this.active.set(event.toolCallId, {
					action: toolMapping.get(event.toolName) ?? tools.get(event.toolName) ?? "thinking",
					parent: event.parentToolCallId,
				});
				break;
			case "tool_execution_end":
				if (!this.active.delete(event.toolCallId)) break;
				if (event.isError && reactions.error && this.feedback?.action !== "error") {
					this.feedback = { action: "error", remaining: reactions.errorLoops };
				}
				if (!this.running && !this.active.size) this.rest(now);
				break;
			case "ui_prompt_start":
				this.prompts++;
				break;
			case "ui_prompt_end":
				this.prompts = Math.max(0, this.prompts - 1);
				if (!this.prompts && !this.running) this.rest(now);
				break;
			case "agent_settled":
				this.running = false;
				this.active.clear();
				this.feedback = undefined;
				if (!event.aborted && this.reason === "stop") {
					if (reactions.success) this.feedback = { action: "success", remaining: reactions.successLoops };
				} else {
					this.holdUntil = 0;
					if (!event.aborted && this.reason === "error" && reactions.error) {
						this.feedback = { action: "error", remaining: reactions.errorLoops };
					}
				}
				this.reason = "";
				this.rest(now);
		}
	}

	// One clock drives frames, minimum action time and idle deadlines.
	update(now: number, event?: Signal): number {
		const player = this.player;
		if (player.advance(now)) {
			if (this.feedback?.action === player.action) {
				this.feedback.remaining--;
				if (this.feedback.remaining === 0) this.feedback = undefined;
			}
			if (this.idleAction) {
				this.idleAction = undefined;
				this.scheduleRandom(now);
			}
		}
		if (event) this.handle(event, now);
		const tool = this.toolAction();
		const busy = this.running || this.prompts > 0 || this.active.size > 0;
		if (busy) this.idleAction = undefined;
		const waiting = (this.prompts > 0 && this.config.reactions.waiting) || tool === "waiting";
		const interaction = this.interaction;
		if (waiting || this.feedback || event?.type === "agent_start" || event?.type === "agent_settled") {
			interaction.reset();
		} else {
			if (interaction.expire(now) && !busy) this.rest(now);
			if (event?.type === "click") {
				interaction.click(now, player.action === "sleeping");
				this.idleAction = undefined;
			}
		}
		let deadline = Infinity;
		if (waiting) {
			this.feedback = undefined;
			this.holdUntil = 0;
			player.play("waiting", now);
		} else if (this.feedback?.action === "error") {
			this.holdUntil = 0;
			player.play("error", now);
		} else if (now < this.holdUntil && !(tool && player.action === "thinking")) {
			deadline = this.holdUntil;
		} else if (busy) {
			this.feedback = undefined;
			const target = tool ?? "thinking";
			if (player.action !== target) {
				player.play(target, now);
				this.holdUntil = now + (tool ? this.config.animation.minActionMs : 500);
			}
		} else if (this.feedback?.action === "success") {
			player.play("success", now);
		} else if (interaction.action) {
			player.play("idle", now);
		} else if (now >= this.sleepAt) {
			this.idleAction = undefined;
			player.play("sleeping", now);
		} else {
			if (!this.idleAction && now >= this.randomAt) {
				const roll = this.random();
				this.idleAction = roll < 0.4 ? "searching" : roll < 0.7 ? "thinking" : roll < 0.9 ? "reading" : "success";
			}
			player.play(this.idleAction ?? "idle", now);
			deadline = this.idleAction ? this.sleepAt : Math.min(this.sleepAt, this.randomAt);
		}
		return Math.min(player.nextFrame, deadline, interaction.advance(now));
	}
}
