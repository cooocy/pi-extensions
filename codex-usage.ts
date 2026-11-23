import { BorderedLoader, type ExtensionAPI, type ExtensionCommandContext, type Theme } from "@earendil-works/pi-coding-agent";
import { Key, matchesKey, Text, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const AUTH_PATH = join(homedir(), ".pi", "agent", "auth.json");
const USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
const CONSUME_URL = "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits/consume";

function object(value: unknown, label: string): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		throw new Error(`${label} 格式无效。`);
	}
	return value as Record<string, unknown>;
}

function number(value: unknown, label: string): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
		throw new Error(`${label} 必须是非负数。`);
	}
	return value;
}

function messageOf(error: unknown, fallback: string): string {
	return error instanceof Error ? error.message : fallback;
}

async function readCredentials(): Promise<{ access: string; accountId: string }> {
	let text: string;
	try {
		text = await readFile(AUTH_PATH, "utf8");
	} catch {
		throw new Error(`无法读取 ${AUTH_PATH}，请检查文件是否存在以及读取权限。`);
	}
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error("auth.json 不是有效的 JSON。");
	}
	const auth = object(object(data, "auth.json")["openai-codex"], "openai-codex 凭证");
	if (
		auth.type !== "oauth" ||
		typeof auth.access !== "string" || !auth.access.trim() ||
		typeof auth.accountId !== "string" || !auth.accountId.trim()
	) {
		throw new Error("缺少 openai-codex OAuth access 或 accountId，请通过 /login 登录 OpenAI Codex。");
	}
	return { access: auth.access, accountId: auth.accountId };
}

async function whamJson(url: string, action: string, init: RequestInit, cancelSignal?: AbortSignal): Promise<unknown> {
	cancelSignal?.throwIfAborted();
	const timeout = AbortSignal.timeout(15_000);
	const signal = cancelSignal ? AbortSignal.any([cancelSignal, timeout]) : timeout;
	let response: Response;
	try {
		response = await fetch(url, { ...init, redirect: "error", signal });
	} catch {
		cancelSignal?.throwIfAborted();
		throw new Error(timeout.aborted ? `${action}超时（15 秒）。` : `${action}请求失败，请检查网络或代理配置。`);
	}
	if (response.status === 401) {
		throw new Error("凭证无效或已过期，请通过 /login 重新登录 OpenAI Codex 后重试。");
	}
	if (response.status === 403) {
		throw new Error("接口拒绝访问（HTTP 403），请检查账户权限或访问限制。");
	}
	if (!response.ok) {
		throw new Error(`${action}失败（HTTP ${response.status}）。`);
	}
	try {
		return await response.json();
	} catch {
		cancelSignal?.throwIfAborted();
		throw new Error(timeout.aborted ? `${action}超时（15 秒）。` : `无法读取${action}的 JSON 响应。`);
	}
}

async function loadUsage(cancelSignal?: AbortSignal): Promise<unknown> {
	const { access, accountId } = await readCredentials();
	const usage = await whamJson(USAGE_URL, "额度查询", {
		headers: {
			Authorization: `Bearer ${access}`,
			"ChatGPT-Account-Id": accountId,
			Accept: "application/json",
		},
	}, cancelSignal);
	formatUsage(usage, new Date());
	return usage;
}

async function consumeResetCredit(access: string, accountId: string, cancelSignal?: AbortSignal): Promise<{ code: string; windowsReset: number }> {
	const response = object(
		await whamJson(CONSUME_URL, "额度重置", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${access}`,
				"ChatGPT-Account-Id": accountId,
				Accept: "application/json",
				"Content-Type": "application/json",
			},
			body: JSON.stringify({ redeem_request_id: crypto.randomUUID() }),
		}, cancelSignal),
		"额度重置响应",
	);
	if (typeof response.code !== "string" || !response.code) {
		throw new Error("额度重置响应缺少 code 字段，接口格式可能已变更。");
	}
	const windowsReset = response.windows_reset == null ? 0 : number(response.windows_reset, "重置窗口数");
	if (!Number.isInteger(windowsReset)) throw new Error("重置窗口数必须是整数。");
	return { code: response.code, windowsReset };
}

function describeResetResult(code: string, windowsReset: number): { message: string; error: boolean } {
	switch (code) {
		case "reset":
			return {
				message: windowsReset > 0 ? `额度重置成功，已重置 ${windowsReset} 个额度窗口。` : "额度重置成功。",
				error: false,
			};
		case "nothing_to_reset":
			return { message: "额度未达上限，无需重置。", error: false };
		case "no_credit":
			return { message: "没有可用的重置次数。", error: true };
		case "already_redeemed":
			return { message: "该重置请求已被使用，请重试。", error: true };
		default:
			return { message: `额度重置返回未知状态：${code}。`, error: true };
	}
}

async function performReset(cancelSignal?: AbortSignal): Promise<{ message: string; error: boolean }> {
	try {
		const { access, accountId } = await readCredentials();
		const { code, windowsReset } = await consumeResetCredit(access, accountId, cancelSignal);
		return describeResetResult(code, windowsReset);
	} catch (error) {
		return { message: messageOf(error, "Codex 额度重置失败。"), error: true };
	}
}

function formatUsage(value: unknown, queriedAt: Date, theme?: Theme, width = 60): string {
	const row = (left: string, right: string) => {
		const gap = width - visibleWidth(left) - visibleWidth(right);
		return gap >= 2 ? `${left}${" ".repeat(gap)}${right}` : `${left}\n${right}`;
	};
	const dim = (text: string) => theme ? theme.fg("dim", text) : text;
	const accent = (text: string) => theme ? theme.fg("accent", theme.bold(text)) : text;
	const usage = object(value, "额度响应");
	if (!("rate_limit" in usage) || !("rate_limit_reset_credits" in usage)) {
		throw new Error("额度响应缺少预期字段，接口格式可能已变更。");
	}
	const limits = usage.rate_limit == null ? undefined : object(usage.rate_limit, "rate_limit");
	const windows = [limits?.primary_window, limits?.secondary_window]
		.filter((window) => window != null)
		.map((window) => {
			const entry = object(window, "额度窗口");
			const seconds = number(entry.limit_window_seconds, "窗口长度");
			const used = number(entry.used_percent, "已用百分比");
			let reset = "未提供";
			if (entry.reset_at != null) {
				const date = new Date(number(entry.reset_at, "重置时间") * 1000);
				if (!Number.isFinite(date.getTime())) throw new Error("重置时间超出有效范围。");
				if (seconds === 18_000) {
					const minutes = Math.max(0, Math.ceil((date.getTime() - queriedAt.getTime()) / 60_000));
					const hours = Math.floor(minutes / 60);
					const remainder = minutes % 60;
					const duration = [hours ? `${hours}h` : "", remainder ? `${remainder}min` : ""].filter(Boolean).join(" ");
					reset = duration ? `${duration} 后` : "即将重置";
				} else {
					reset = date.toLocaleString("zh-CN", { hour12: false });
				}
			}
			return { seconds, used, reset };
		});
	const lines = [accent("CODEX  /  订阅额度"), ""];
	for (const [label, seconds] of [["5 小时窗口", 18_000], ["7 天窗口", 604_800]] as const) {
		const window = windows.find((entry) => entry.seconds === seconds);
		if (!window) {
			lines.push(row(accent(label), dim("未提供")), "");
			continue;
		}
		const color = window.used >= 90 ? "error" : window.used >= 70 ? "warning" : "success";
		const remainingPercent = Math.max(0, 100 - window.used);
		const remaining = `剩余 ${remainingPercent}%`;
		const filled = Math.round(width * remainingPercent / 100);
		const bar = "━".repeat(filled);
		lines.push(
			row(accent(label), theme ? theme.fg(color, theme.bold(remaining)) : remaining),
			`${theme ? theme.fg(color, bar) : bar}${dim("─".repeat(width - filled))}`,
			dim(`${seconds === 18_000 ? "重置：" : "重置于 "}${window.reset}`),
			"",
		);
	}
	if (usage.rate_limit_reset_credits == null) {
		lines.push(dim("重置次数：未提供"));
	} else {
		const credits = object(usage.rate_limit_reset_credits, "rate_limit_reset_credits");
		for (const [label, field] of [
			["可用重置次数", "available_count"],
			["当前可应用次数", "applicable_available_count"],
		] as const) {
			if (credits[field] == null) {
				lines.push(row(label, dim("未提供")));
			} else {
				const count = number(credits[field], field);
				if (!Number.isInteger(count)) throw new Error(`${field} 必须是整数。`);
				lines.push(row(label, accent(String(count))));
			}
		}
	}
	return lines.join("\n");
}

type LoaderOutcome<T> = { ok: true; value: T } | { ok: false; error: unknown } | null;

function runWithLoader<T>(ctx: ExtensionCommandContext, label: string, task: (signal: AbortSignal) => Promise<T>): Promise<LoaderOutcome<T>> {
	return ctx.ui.custom<LoaderOutcome<T>>((tui, theme, _keys, done) => {
		const loader = new BorderedLoader(tui, theme, label);
		const controller = new AbortController();
		const signal = AbortSignal.any([loader.signal, controller.signal]);
		loader.onAbort = () => done(null);
		void task(signal).then(
			(value) => { if (!signal.aborted) done({ ok: true, value }); },
			(error: unknown) => { if (!signal.aborted) done({ ok: false, error }); },
		);
		return {
			render: (width) => loader.render(width),
			invalidate: () => loader.invalidate(),
			handleInput: (data) => loader.handleInput(data),
			dispose() {
				controller.abort();
				loader.dispose();
			},
		};
	}, { overlay: true, overlayOptions: { width: 64, maxHeight: "80%", anchor: "center" } });
}

type PanelState = {
	queriedAt: Date;
	usage?: unknown;
	errorMessage?: string;
	status?: { message: string; error: boolean };
};

function showResultPanel(ctx: ExtensionCommandContext, state: PanelState): Promise<"close" | "reset"> {
	return ctx.ui.custom<"close" | "reset">((tui, theme, _keys, done) => {
		let scrollTop = 0;
		let maxScroll = 0;
		let pageSize = 1;
		let confirming = false;
		return {
			render(width) {
				const padding = Math.min(1, Math.max(0, Math.floor((width - 1) / 2)));
				const body = state.errorMessage !== undefined
					? `${theme.fg("error", theme.bold("CODEX  /  查询失败"))}\n\n${state.errorMessage}`
					: state.usage === undefined
						? theme.fg("dim", "额度数据未加载。")
						: formatUsage(state.usage, state.queriedAt, theme, Math.max(1, width - padding * 2));
				const content = state.status === undefined
					? body
					: `${theme.fg(state.status.error ? "error" : "success", theme.bold(state.status.message))}\n\n${body}`;
				const text = new Text(content, padding, 1);
				const lines = text.render(width);
				pageSize = Math.max(1, Math.floor(tui.terminal.rows * 0.8) - 1);
				maxScroll = Math.max(0, lines.length - pageSize);
				scrollTop = Math.min(scrollTop, maxScroll);
				const visible = lines.slice(scrollTop, scrollTop + pageSize);
				if (confirming) {
					visible.push(truncateToWidth(theme.fg("warning", theme.bold(" 将消耗一次重置额度：y 确认 · Esc 取消")), width));
				} else {
					const hint = maxScroll > 0 ? "↑↓ / PgUp PgDn 滚动 · " : "";
					visible.push(truncateToWidth(theme.fg("dim", ` ${hint}r 重置额度 · Esc / Enter / q 关闭`), width));
				}
				return visible;
			},
			invalidate() {},
			handleInput(data) {
				if (confirming) {
					if (matchesKey(data, "y")) {
						done("reset");
					} else if (matchesKey(data, Key.escape) || matchesKey(data, "n")) {
						confirming = false;
						tui.requestRender();
					}
					return;
				}
				if (matchesKey(data, Key.escape) || matchesKey(data, Key.enter) || matchesKey(data, "q")) {
					done("close");
					return;
				}
				if (matchesKey(data, "r")) {
					confirming = true;
					tui.requestRender();
					return;
				}
				if (matchesKey(data, Key.up)) scrollTop = Math.max(0, scrollTop - 1);
				else if (matchesKey(data, Key.down)) scrollTop = Math.min(maxScroll, scrollTop + 1);
				else if (matchesKey(data, Key.pageUp)) scrollTop = Math.max(0, scrollTop - pageSize);
				else if (matchesKey(data, Key.pageDown)) scrollTop = Math.min(maxScroll, scrollTop + pageSize);
				else return;
				tui.requestRender();
			},
		};
	}, { overlay: true, overlayOptions: { width: 64, maxHeight: "80%", anchor: "center" } });
}

async function interactUsagePanel(ctx: ExtensionCommandContext, state: PanelState): Promise<void> {
	for (;;) {
		const action = await showResultPanel(ctx, state);
		if (action === "close") return;
		const reset = await runWithLoader(ctx, "正在重置 Codex 额度…", performReset);
		if (reset === null) {
			state.status = undefined;
			continue;
		}
		state.status = reset.ok
			? reset.value
			: { message: messageOf(reset.error, "Codex 额度重置失败。"), error: true };
		const refresh = await runWithLoader(ctx, "正在刷新 Codex 订阅额度…", loadUsage);
		if (refresh === null) continue;
		if (refresh.ok) {
			state.usage = refresh.value;
			state.queriedAt = new Date();
			state.errorMessage = undefined;
		} else {
			state.errorMessage = messageOf(refresh.error, "Codex 额度查询失败。");
		}
	}
}

export default function (pi: ExtensionAPI) {
	pi.registerCommand("codex-usage", {
		description: "查询 Codex 订阅的 5 小时、7 天窗口额度和重置次数",
		handler: async (_args, ctx) => {
			if (!ctx.hasUI) throw new Error("/codex-usage 需要支持通知的交互界面。");
			if (ctx.mode !== "tui") {
				ctx.ui.notify("正在查询 Codex 订阅额度…", "info");
				try {
					const usage = await loadUsage();
					ctx.ui.notify(formatUsage(usage, new Date()), "info");
				} catch (error) {
					ctx.ui.notify(messageOf(error, "Codex 额度查询失败。"), "error");
				}
				return;
			}
			const result = await runWithLoader(ctx, "正在查询 Codex 订阅额度…", loadUsage);
			if (result === null) return;
			const state: PanelState = { queriedAt: new Date() };
			if (result.ok) {
				state.usage = result.value;
				state.queriedAt = new Date();
			} else {
				state.errorMessage = messageOf(result.error, "Codex 额度查询失败。");
			}
			await interactUsagePanel(ctx, state);
		},
	});
}
