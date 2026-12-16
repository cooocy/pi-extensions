import { join } from "node:path";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { allocateImageId, getCapabilities, getCellDimensions, renderImage } from "@earendil-works/pi-tui";
import { loadConfig, type Config } from "./config.ts";
import { createWidget } from "./widget.ts";

const widgetKey = "pi-guga";

export default function guga(pi: ExtensionAPI) {
	let widget: ReturnType<typeof createWidget> | undefined;

	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		const configPath = join(getAgentDir(), "pi-guga.json");
		let config: Config;
		try {
			config = loadConfig(configPath);
		} catch (error) {
			ctx.ui.notify(`${configPath}：${error instanceof Error ? error.message : String(error)}`, "error");
			return;
		}
		if (!config.enabled) return;
		if (getCapabilities().images !== "kitty") {
			ctx.ui.notify("Guga 已暂停：当前终端未启用 Kitty 图片协议。", "warning");
			return;
		}
		ctx.ui.setWidget(widgetKey, (tui) => {
			widget = createWidget(tui, config, { allocateImageId, getCellDimensions, renderImage });
			return widget;
		}, { placement: "aboveEditor" });
	});

	pi.on("agent_start", (event) => widget?.update(event));
	pi.on("turn_start", (event) => widget?.update(event));
	pi.on("message_end", ({ message }) => {
		if (message.role === "assistant") widget?.update({ type: "assistant_end", reason: message.stopReason });
	});
	pi.on("tool_execution_start", (event) => widget?.update(event));
	pi.on("tool_execution_end", (event, ctx) => {
		widget?.update({
			type: event.type,
			toolCallId: event.toolCallId,
			isError: event.isError && !ctx.signal?.aborted,
		});
	});
	pi.on("ui_prompt_start", (event) => widget?.update(event));
	pi.on("ui_prompt_end", (event) => widget?.update(event));
	pi.on("agent_settled", (event) => widget?.update(event));
	pi.on("session_shutdown", (_event, ctx) => {
		if (!widget) return;
		widget.dispose();
		widget = undefined;
		ctx.ui.setWidget(widgetKey, undefined);
	});
}
