import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const art = new URL("../art/", import.meta.url);
const assets = new URL("../assets/", import.meta.url);
const preview = readFileSync(new URL("index.html", art), "utf8");
const durations = new Map();
for (const [, path, ms] of preview.matchAll(/href="(frames\/[^"]+\.svg)" title="(\d+) ms"/g)) {
	if (durations.has(path)) throw new Error(`${path}: 时长重复`);
	durations.set(path, Number(ms));
}

function chunk(type, data) {
	const result = Buffer.alloc(12 + data.length);
	result.writeUInt32BE(data.length);
	result.write(type, 4, "ascii");
	data.copy(result, 8);
	result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
	return result;
}

function encodeFrame(path) {
	const svg = readFileSync(new URL(path, art), "utf8").trim().split(/\r?\n/);
	const header = svg.shift();
	if (!header.includes('viewBox="0 0 64 64"') || svg.pop() !== "</svg>") throw new Error(`${path}: 需要 64×64 SVG`);
	const palette = ["000000"];
	const pixels = Buffer.alloc(64 * 65);
	for (const line of svg) {
		if (/^\s*<title>.*<\/title>$/.test(line)) continue;
		const match = /^\s*<path fill="#([\da-fA-F]{6})" d="([^"]+)"\s*\/>$/.exec(line);
		if (!match) throw new Error(`${path}: 仅支持原画的纯色水平像素段`);
		const [, color, commands] = match;
		const index = palette.push(color) - 1;
		if (index > 255) throw new Error(`${path}: 调色板超过 255 个不透明色块`);
		const run = /M(\d+) (\d+)h(\d+)v1h-\3Z/y;
		while (run.lastIndex < commands.length) {
			const segment = run.exec(commands);
			if (!segment) throw new Error(`${path}: 无法识别像素段`);
			const [, x, y, width] = segment.map(Number);
			if (width < 1 || x + width > 64 || y >= 64) throw new Error(`${path}: 像素段越界`);
			const start = y * 65 + 1 + x;
			pixels.fill(index, start, start + width);
		}
	}
	if (palette.length === 1) throw new Error(`${path}: 未找到像素`);
	return Buffer.concat([
		Buffer.from("89504e470d0a1a0a", "hex"),
		chunk("IHDR", Buffer.from([0, 0, 0, 64, 0, 0, 0, 64, 8, 3, 0, 0, 0])),
		chunk("PLTE", Buffer.from(palette.join(""), "hex")),
		chunk("tRNS", Buffer.from([0])),
		chunk("IDAT", deflateSync(pixels)),
		chunk("IEND", Buffer.alloc(0)),
	]).toString("base64");
}

function generate(name) {
	if (!/^[a-z]+$/.test(name)) throw new Error(`无效动作名：${name}`);
	const folder = `frames/${name}/`;
	const files = readdirSync(new URL(folder, art)).filter((file) => file.endsWith(".svg")).sort();
	const pngs = [];
	const frames = [];
	for (const file of files) {
		const path = folder + file;
		const duration = durations.get(path);
		durations.delete(path);
		if (!Number.isSafeInteger(duration) || duration <= 0) throw new Error(`${path}: art/index.html 中缺少有效时长`);
		const png = encodeFrame(path);
		if (!pngs.includes(png)) pngs.push(png);
		const id = pngs.indexOf(png) + 1;
		if (frames.at(-1)?.id === id) frames.at(-1).duration += duration;
		else frames.push({ id, duration });
	}
	if (!frames.length) throw new Error(`${name}: 没有可生成的帧`);
	// Idle's last and first frames are identical across the loop boundary.
	if (name === "idle" && frames.length > 1 && frames[0].id === frames.at(-1).id) {
		frames[0].duration += frames.pop().duration;
	}
	const declarations = pngs.map((png, i) => `const frame${i + 1} = "${png}";`).join("\n");
	const entries = frames.map(({ id, duration }) => `\t{ png: frame${id}, duration: ${duration} },`).join("\n");
	return { name, content: `${declarations}\n\nexport const ${name} = [\n${entries}\n] as const;\n` };
}

const modules = readdirSync(new URL("frames/", art), { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => generate(entry.name));
if (durations.size) throw new Error(`缺少原画：${[...durations.keys()].join(", ")}`);
for (const { name, content } of modules) writeFileSync(new URL(`${name}.ts`, assets), content);
console.log(`已生成 ${modules.length} 组动画资源。`);
