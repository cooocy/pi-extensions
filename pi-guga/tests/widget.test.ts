import assert from "node:assert/strict";
import test from "node:test";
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
