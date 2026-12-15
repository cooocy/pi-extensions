import type { TUI, allocateImageId, getCellDimensions, renderImage } from "@earendil-works/pi-tui";
import type { Config } from "./config.ts";
import { GugaState, type Signal } from "./state.ts";

const dimensions = { widthPx: 64, heightPx: 64 };

interface Images {
	allocateImageId: typeof allocateImageId;
	getCellDimensions: typeof getCellDimensions;
	renderImage: typeof renderImage;
}

interface WidgetHost {
	terminal: Pick<TUI["terminal"], "rows">;
	requestRender(): void;
}

export function createWidget(tui: WidgetHost, config: Config, images: Images) {
	const state = new GugaState(config, performance.now());
	const ids = new Map<string, number>();
	const cache = new Map<string, string[]>();
	let layout = "";
	let timer: ReturnType<typeof setTimeout> | undefined;
	let disposed = false;

	function update(event?: Signal) {
		if (disposed) return;
		const previous = state.player.frame.png;
		const next = state.update(performance.now(), event);
		clearTimeout(timer);
		const delay = Math.min(2_147_483_647, Math.max(1, Math.ceil(next - performance.now())));
		timer = setTimeout(update, delay);
		if (state.player.frame.png !== previous) tui.requestRender();
	}
	update();

	return {
		update,
		render(width: number) {
			const rows = tui.terminal.rows;
			if (disposed || width < 1 || rows < 2) return [];
			const cell = images.getCellDimensions();
			const size = `${width}:${rows}:${cell.widthPx}:${cell.heightPx}`;
			if (layout !== size) {
				cache.clear();
				layout = size;
			}
			const png = state.player.frame.png;
			const cached = cache.get(png);
			if (cached) return cached;

			const imageId = ids.get(png) ?? images.allocateImageId();
			ids.set(png, imageId);
			const image = images.renderImage(png, dimensions, {
				maxWidthCells: width,
				maxHeightCells: Math.min(config.height, rows - 1),
				imageId,
				moveCursor: false,
			});
			if (!image) return [];
			const left = Math.max(0, width - image.columns - config.rightColumns);
			const gap = Math.min(config.bottomRows, rows - image.rows - 1);
			const lines = Array<string>(image.rows + gap).fill("");
			lines[0] = " ".repeat(left) + image.sequence;
			cache.set(png, lines);
			return lines;
		},
		invalidate() {
			cache.clear();
		},
		dispose() {
			disposed = true;
			clearTimeout(timer);
			cache.clear();
			ids.clear();
		},
	};
}
