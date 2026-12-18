import assert from "node:assert/strict";
import {
	mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { localTime, memoryDirectory, MemorySession } from "../memory.ts";

const prompt = new URL("../memory-prompt.md", import.meta.url);
const sample = {
	name: "cache-policy",
	type: "project" as const,
	description: '缓存: "local" #1 \\ <hint> & more',
	content: "  第一行\n\n---\n\n**Why:** body-only [[other]]\n",
};

function setup(t: TestContext) {
	const root = mkdtempSync(join(tmpdir(), "catin-test-"));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const cwd = join(root, "project");
	const directory = memoryDirectory(root, cwd);
	const file = join(directory, `${sample.name}.md`);
	const session = new MemorySession();
	session.start(root, cwd, prompt);
	const sections: Record<string, string> = { other: "keep" };
	return { session, root, cwd, directory, file, sections };
}

test("cwd encoding uses the launch directory, including its subdirectories", () => {
	assert.equal(memoryDirectory("agent", "/a/b:c\\d"), join("agent", "pi-catin-memories", "--a-b-c-d--"));
	assert.equal(memoryDirectory("agent", "/a-b/c"), memoryDirectory("agent", "/a/b-c"));
	assert.notEqual(memoryDirectory("agent", "/a"), memoryDirectory("agent", "/a/b"));
	assert.throws(() => memoryDirectory("agent", "relative"), /absolute/);
});

test("validate the whole batch and all input before filesystem access", t => {
	const { session, directory } = setup(t);
	rmSync(directory, { recursive: true });
	for (const name of ["", "..", ".", "../x", "a/b", "a\\b", "a.md", "A", "a ", "-a", "a--b", "a-", "a\n"]) {
		assert.throws(() => session.read(["ok", name]), /Invalid memory name/);
		assert.throws(() => session.save({ ...sample, name }), /Invalid memory name/);
		assert.throws(() => session.delete(name), /Invalid memory name/);
	}
	assert.throws(() => session.read([]), /at least one/);
	for (const description of [" ", "a\nb", "a\rb", "a\u2028b"]) {
		assert.throws(() => session.save({ ...sample, description }), /description/);
	}
	assert.throws(() => session.save({ ...sample, content: " \n" }), /Empty memory content/);
});

test("local minute precision, exact Markdown round trip, replacement and precise deletion", t => {
	const { session, file, directory } = setup(t);
	assert.equal(localTime(new Date(2026, 0, 2, 15, 4, 59)), "2026-01-02 15:04");
	const before = localTime(new Date());
	session.save(sample);
	const after = localTime(new Date());
	const markdown = readFileSync(file, "utf8");
	assert.ok([before, after].some(time => markdown ===
		`---\nname: cache-policy\ntype: project\ndescription: ${JSON.stringify(sample.description)}\nupdated: "${time}"\n---\n\n${sample.content}`));
	assert.equal(session.read([sample.name]).text, `## cache-policy\n\n${markdown}`);
	session.save({ ...sample, content: "replacement", description: "new" });
	assert.deepEqual(readdirSync(directory), ["cache-policy.md"]);
	assert.ok(session.read([sample.name]).text.endsWith("\n\nreplacement"));
	assert.doesNotMatch(readFileSync(file, "utf8"), /body-only/);
	session.save({ ...sample, name: "cache-policy-extra" });
	session.delete(sample.name);
	assert.throws(() => session.delete(sample.name), /not found/);
	assert.deepEqual(readdirSync(directory), ["cache-policy-extra.md"]);
});

test("reads preserve first occurrence order and distinguish missing from invalid files", t => {
	const { session, directory } = setup(t);
	for (const name of ["a", "b"]) session.save({ ...sample, name });
	const result = session.read(["b", "missing", "b", "a", "missing"]);
	assert.deepEqual(result.missing, ["missing"]);
	assert.deepEqual(result.text.match(/^## .+$/gm), ["## b", "## missing", "## a"]);
	assert.match(result.text, /## missing\n\nMemory not found/);
	assert.throws(() => session.read(["x", "y"]), /not found: x, y/);
	mkdirSync(join(directory, "invalid.md"));
	assert.throws(() => session.read(["a", "invalid"]), /Not a regular/);
});

test("ignore links and nested files in the index, reject direct operations on links", t => {
	const { session, file, directory, root, sections } = setup(t);
	const outside = join(root, "outside.md");
	writeFileSync(outside, "unchanged");
	symlinkSync(outside, file);
	mkdirSync(join(directory, "nested"));
	writeFileSync(join(directory, "nested", "bad.md"), "invalid");
	writeFileSync(join(directory, "pending.tmp"), "invalid");
	session.inject(sections);
	assert.ok(!("catin_memory_index" in sections));
	assert.throws(() => session.read([sample.name]), /Not a regular/);
	assert.throws(() => session.save(sample), /Not a regular/);
	assert.throws(() => session.delete(sample.name), /Not a regular/);
	assert.equal(readFileSync(outside, "utf8"), "unchanged");
	renameSync(directory, `${directory}-old`);
	symlinkSync(`${directory}-old`, directory, "dir");
	assert.throws(() => session.save(sample), /Not a memory directory/);
});

test("scan lazily, sort names, escape hints and reuse a clean index through reads and failed writes", t => {
	const { session, sections, file, directory } = setup(t);
	assert.deepEqual(readdirSync(directory), []);
	session.inject(sections);
	assert.deepEqual({ ...sections }, { other: "keep", catin_memory: readFileSync(prompt, "utf8") });
	session.save(sample);
	session.save({ ...sample, name: "cache", type: "user", description: "first" });
	assert.equal(sections.catin_memory_index, undefined);
	session.inject(sections);
	const expected = '- [user] cache: first\n- [project] cache-policy: 缓存: "local" #1 \\ &lt;hint&gt; &amp; more';
	assert.equal(sections.catin_memory_index, expected);
	writeFileSync(file, readFileSync(file, "utf8").replace("缓存", "changed"));
	assert.match(session.read([sample.name]).text, /changed/);
	assert.throws(() => session.delete("missing"), /not found/);
	assert.throws(() => session.save({ ...sample, description: "" }), /description/);
	session.inject(sections);
	assert.equal(sections.catin_memory_index, expected);
	session.delete("cache");
	session.inject(sections);
	assert.match(sections.catin_memory_index, /^- \[project\] cache-policy: changed/);
	session.delete(sample.name);
	session.inject(sections);
	assert.equal(sections.catin_memory_index, undefined);
	assert.equal(sections.other, "keep");
});

test("bad headers never inject a partial or stale index and the next request retries", t => {
	const { session, sections, file } = setup(t);
	session.save({ ...sample, name: "a" });
	session.inject(sections);
	session.save(sample);
	const valid = readFileSync(file, "utf8");
	for (const invalid of [
		valid.replace("---", "bad"), valid.replace("\n---\n", "\n"), valid.replace("cache-policy", "wrong"),
		valid.replace("project", "unknown"), valid.replace("type:", "tags:"), valid.replace("type:", "type: user\ntype:"),
		valid.replace("type:", "  type:"), valid.replace(/description:.+/, "description: \"\""),
		valid.replace(/description:.+/, "description: {key: value}"), valid.replace(/description:.+/, 'description: "open'),
		valid.replace(/description:.+/, 'description: "a\\nb"'), valid.replace(/updated:.+/, 'updated: "2026-02-30 12:30"'),
		valid.replace(/updated:.+\n/, ""),
	]) {
		writeFileSync(file, invalid);
		assert.throws(() => session.inject(sections), /^Error: cache-policy\.md: (?!.*body-only)/);
		assert.equal(sections.catin_memory_index, undefined);
		assert.ok(sections.catin_memory);
		assert.throws(() => session.read([sample.name]), /cache-policy\.md/);
	}
	const longHint = "橘".repeat(1024);
	session.save({ ...sample, description: longHint });
	session.inject(sections);
	assert.ok(sections.catin_memory_index.endsWith(longHint));
	session.save(sample);
	const legacy = valid.replace(/description:.+/, "description: 简单摘要").replaceAll("\n", "\r\n");
	writeFileSync(file, legacy);
	session.inject(sections);
	assert.match(sections.catin_memory_index, /cache-policy: 简单摘要$/);
	assert.ok(session.read([sample.name]).text.endsWith(legacy));
});

test("directory I/O errors propagate; session restart and failed initialization discard old state", t => {
	const { session, directory, root, cwd, file, sections } = setup(t);
	session.save(sample);
	renameSync(directory, `${directory}-away`);
	assert.throws(() => session.inject(sections), /ENOENT/);
	assert.throws(() => session.read([sample.name]), /ENOENT/);
	renameSync(`${directory}-away`, directory);
	session.inject(sections);
	assert.match(sections.catin_memory_index, /cache-policy/);
	session.start(root, join(cwd, "child"), prompt);
	session.inject(sections);
	assert.equal(sections.catin_memory_index, undefined);
	assert.throws(() => session.read([sample.name]), /not found/);
	session.start(root, cwd, prompt);
	writeFileSync(file, readFileSync(file, "utf8").replace("缓存", "after-start"));
	session.inject(sections);
	assert.match(sections.catin_memory_index, /after-start/);
	assert.throws(() => session.start(root, cwd, new URL("./missing.md", prompt)), /ENOENT/);
	session.inject(sections);
	assert.deepEqual(sections, { other: "keep" });
	assert.throws(() => session.save(sample), /not ready/);
	assert.throws(() => session.delete(sample.name), /not ready/);
	assert.throws(() => session.read([sample.name]), /not ready/);
});
