import assert from "node:assert/strict";
import test from "node:test";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { interactions } from "../interaction.ts";
import { parseConfig } from "../config.ts";
import { createWidget } from "../widget.ts";

test("按实际列宽右对齐，缩放使缓存失效，图片 ID 复用，销毁后不刷新", (t) => {
	let allocated = 0;
	let renders = 0;
	let refreshes = 0;
	const terminal = { rows: 24 };
	const cell = { widthPx: 9, heightPx: 18 };
	const config = parseConfig({ rightColumns: 3, bottomRows: 2 });
	const widget = createWidget({ terminal, requestRender() { refreshes++; } }, config, {
		allocateImageId: () => ++allocated,
		getCellDimensions: () => cell,
		renderImage(_data, _dimensions, options) {
			renders++;
			assert.equal(options?.moveCursor, false);
			return {
				sequence: `img${options?.imageId}`,
				columns: Math.min(8, options?.maxWidthCells ?? 8),
				rows: options?.maxHeightCells ?? 4,
			};
		},
	});
	t.after(() => widget.dispose());
	const lines = widget.render(20);
	assert.equal(lines.length, 6);
	assert.equal(lines[0], "         img1");
	assert.equal(widget.render(20), lines);
	assert.equal(renders, 1);
	cell.heightPx = 20;
	widget.render(20);
	assert.equal(renders, 2);
	widget.invalidate();
	widget.render(20);
	assert.equal(renders, 3);
	assert.equal(allocated, 1);
	terminal.rows = 3;
	assert.deepEqual(widget.render(4), ["img1", ""]);
	assert.deepEqual(widget.render(0), []);
	widget.update({ type: "agent_start" });
	assert.equal(widget.render(4)[0], "img2");
	assert.equal(refreshes, 1);
	widget.dispose();
	widget.update({ type: "ui_prompt_start" });
	assert.equal(refreshes, 1);
	assert.deepEqual(widget.render(20), []);
});

test("仅图片内左键 click 计数，留白、拖动、失效和销毁不响应", (t) => {
	const widget = createWidget({ terminal: { rows: 20 }, requestRender() {} }, parseConfig({
		rightColumns: 3, bottomRows: 2,
	}), {
		allocateImageId: () => 1,
		getCellDimensions: () => ({ widthPx: 9, heightPx: 18 }),
		renderImage: (sequence) => ({ columns: 8, rows: 4, sequence }),
	});
	t.after(() => widget.dispose());
	const click: TuiMouseEvent = {
		type: "click", button: "left", x: 9, y: 0, screenX: 9, screenY: 10,
		width: 20, height: 6, shift: false, alt: false, ctrl: false,
	};
	assert.equal(widget.handleMouse(click), undefined);
	widget.render(20);
	assert.equal(widget.handleMouse({ ...click, x: 8 }), undefined);
	assert.equal(widget.handleMouse({ ...click, x: 17 }), undefined);
	assert.equal(widget.handleMouse({ ...click, y: 4 }), undefined);
	assert.equal(widget.handleMouse({ ...click, button: "right" }), undefined);
	assert.equal(widget.handleMouse({ ...click, type: "press" })?.handled, true);
	assert.equal(widget.handleMouse({ ...click, type: "drag" }), undefined);
	assert.equal(widget.handleMouse({ ...click, x: 16, y: 3 })?.handled, true);
	assert.equal(widget.render(20)[0].trim(), interactions.poke[0].png);
	widget.invalidate();
	assert.equal(widget.handleMouse(click), undefined);
	widget.render(30);
	assert.equal(widget.handleMouse(click), undefined);
	widget.dispose();
	assert.equal(widget.handleMouse({ ...click, x: 19 }), undefined);
});
