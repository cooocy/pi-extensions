import { randomUUID } from "node:crypto";
import {
	closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync,
	readSync, renameSync, unlinkSync, writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { StringDecoder } from "node:string_decoder";

export const memoryTypes = ["user", "feedback", "project", "reference"] as const;
export const namePattern = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
const validName = new RegExp(namePattern);

type Memory = {
	name: string;
	type: typeof memoryTypes[number];
	description: string;
	content: string;
};

export function memoryDirectory(agentDir: string, cwd: string) {
	if (!isAbsolute(cwd)) throw new Error("Expected an absolute working directory");
	const encoded = cwd.replace(/^[/\\]/, "").replace(/[/\\:]/g, "-");
	return join(agentDir, "pi-catin-memories", `--${encoded}--`);
}

function checkDirectory(directory: string) {
	if (!lstatSync(directory).isDirectory()) throw new Error(`Not a memory directory: ${directory}`);
}

function checkName(name: string) {
	if (typeof name !== "string" || !validName.test(name)) throw new Error("Invalid memory name");
}

function checkMetadata(type: string, description: string) {
	if (!memoryTypes.some(value => value === type)) throw new Error("Invalid memory type");
	if (!description?.trim() || /[\r\n\u2028\u2029]/.test(description)) {
		throw new Error("Expected a non-empty single-line description");
	}
}

export function localTime(date: Date) {
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function encode({ name, type, description, content }: Memory) {
	checkMetadata(type, description);
	if (!content.trim()) throw new Error("Empty memory content");
	return [
		"---", `name: ${name}`, `type: ${type}`, `description: ${JSON.stringify(description)}`,
		`updated: ${JSON.stringify(localTime(new Date()))}`, "---", "", content,
	].join("\n");
}

function decodeString(value: string) {
	if (value.startsWith('"') && value.endsWith('"')) {
		try {
			return JSON.parse(value) as string;
		} catch {
			throw new Error("Invalid quoted memory field");
		}
	}
	throw new Error("Expected a quoted memory field");
}

function parseHeader(header: string, expected: string) {
	const fields: Record<string, string> = {};
	for (const line of header.split(/\r?\n/)) {
		const colon = line.indexOf(":");
		const key = line.slice(0, colon);
		if (colon < 1 || !["name", "type", "description", "updated"].includes(key)) {
			throw new Error("Invalid frontmatter field");
		}
		if (Object.hasOwn(fields, key)) throw new Error(`Duplicate ${key}`);
		fields[key] = line.slice(colon + 1).trim();
	}
	if (fields.name !== expected) throw new Error("Memory name does not match filename");
	let description = fields.description;
	if (description?.startsWith('"')) description = decodeString(description);
	else if (/^(?:[\[{>|]|-\s)|:\s/.test(description)) throw new Error("Expected a plain description");
	checkMetadata(fields.type, description);
	const updated = decodeString(fields.updated ?? "");
	const timestamp = updated.replace(" ", "T") + ":00.000Z";
	const date = new Date(timestamp);
	if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(updated) || date.toJSON() !== timestamp) {
		throw new Error("Invalid updated time");
	}
	return { type: fields.type, description };
}

function regularFile(path: string) {
	const stat = lstatSync(path, { throwIfNoEntry: false });
	if (stat && !stat.isFile()) throw new Error(`Not a regular memory file: ${path}`);
	return !!stat;
}

const frontmatter = /^---\r?\n((?:[^\r\n]+\r?\n){4})---(?:\r?\n|$)/;

function readHeader(fd: number) {
	const buffer = Buffer.alloc(1024);
	const decoder = new StringDecoder("utf8");
	let text = "";
	let lines = 0;
	while (lines < 6) {
		const count = readSync(fd, buffer);
		if (!count) return text + decoder.end();
		const chunk = decoder.write(buffer.subarray(0, count));
		text += chunk;
		lines += chunk.split("\n").length - 1;
		if (lines && !/^---\r?\n/.test(text)) throw new Error("Invalid frontmatter start");
	}
	return text;
}

function readMemory(directory: string, name: string, indexOnly: boolean) {
	const filename = `${name}.md`;
	const path = join(directory, filename);
	try {
		if (!regularFile(path)) return undefined;
		const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
		try {
			if (!fstatSync(fd).isFile()) throw new Error("Not a regular file");
			const markdown = indexOnly ? readHeader(fd) : readFileSync(fd, "utf8");
			const match = frontmatter.exec(markdown);
			if (!match) throw new Error("Expected four frontmatter fields between --- lines");
			const { type, description } = parseHeader(match[1].trimEnd(), name);
			if (indexOnly) {
				const hint = description.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
				return `- [${type}] ${name}: ${hint}`;
			}
			if (!markdown.slice(match[0].length).trim()) throw new Error("Empty memory content");
			return markdown;
		} finally {
			closeSync(fd);
		}
	} catch (error) {
		throw new Error(`${filename}: ${error instanceof Error ? error.message : String(error)}`);
	}
}

function buildIndex(directory: string) {
	const names = readdirSync(directory, { withFileTypes: true })
		.filter(entry => entry.isFile() && entry.name.endsWith(".md"))
		.map(entry => entry.name.slice(0, -3)).sort();
	return names.map(name => {
		if (!validName.test(name)) throw new Error(`Invalid memory filename: ${name}.md`);
		const line = readMemory(directory, name, true);
		if (!line) throw new Error(`Memory disappeared: ${name}.md`);
		return line;
	}).join("\n");
}

function replaceFile(directory: string, path: string, markdown: string) {
	regularFile(path);
	const temporary = join(directory, `${randomUUID()}.tmp`);
	const fd = openSync(temporary, "wx", 0o600);
	try {
		try {
			writeFileSync(fd, markdown);
		} finally {
			closeSync(fd);
		}
		renameSync(temporary, path);
	} catch (error) {
		unlinkSync(temporary);
		throw error;
	}
}

export class MemorySession {
	private directory?: string;
	private rules = "";
	private memoryIndex = "";
	private dirty = true;

	start(agentDir: string, cwd: string, prompt: URL) {
		this.directory = undefined;
		this.rules = "";
		this.memoryIndex = "";
		this.dirty = true;
		const directory = memoryDirectory(agentDir, cwd);
		mkdirSync(dirname(directory), { recursive: true, mode: 0o700 });
		checkDirectory(dirname(directory));
		mkdirSync(directory, { recursive: true, mode: 0o700 });
		checkDirectory(directory);
		this.rules = readFileSync(prompt, "utf8");
		if (!this.rules.trim()) throw new Error("Empty memory prompt");
		this.directory = directory;
	}

	private currentDirectory() {
		if (!this.directory) throw new Error("Memory session is not ready");
		checkDirectory(dirname(this.directory));
		checkDirectory(this.directory);
		return this.directory;
	}

	inject(sections: Record<string, string>) {
		delete sections.catin_memory_index;
		if (!this.directory) {
			delete sections.catin_memory;
			return;
		}
		sections.catin_memory = this.rules;
		if (this.dirty) {
			this.memoryIndex = buildIndex(this.currentDirectory());
			this.dirty = false;
		}
		if (this.memoryIndex) sections.catin_memory_index = this.memoryIndex;
	}

	read(names: string[]) {
		if (!names.length) throw new Error("Expected at least one memory name");
		for (const name of names) checkName(name);
		const directory = this.currentDirectory();
		const missing: string[] = [];
		const results = [...new Set(names)].map(name => {
			const markdown = readMemory(directory, name, false);
			if (!markdown) missing.push(name);
			return `## ${name}\n\n${markdown ?? "Memory not found"}`;
		});
		if (missing.length === results.length) throw new Error(`Memories not found: ${missing.join(", ")}`);
		return { text: results.join("\n\n"), missing };
	}

	save(memory: Memory) {
		checkName(memory.name);
		const markdown = encode(memory);
		const directory = this.currentDirectory();
		replaceFile(directory, join(directory, `${memory.name}.md`), markdown);
		this.dirty = true;
	}

	delete(name: string) {
		checkName(name);
		const path = join(this.currentDirectory(), `${name}.md`);
		if (!regularFile(path)) throw new Error(`Memory not found: ${name}`);
		unlinkSync(path);
		this.dirty = true;
	}
}
