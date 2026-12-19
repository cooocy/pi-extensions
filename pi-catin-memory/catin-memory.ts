import { StringEnum } from "@earendil-works/pi-ai";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { MemorySession, memoryTypes, namePattern } from "./memory.ts";

const nameSchema = Type.String({ pattern: namePattern });
const readDescription = "Read complete Markdown memories by name in this working directory. Missing entries are marked.";
const saveDescription = "Create or entirely replace one memory. Supply a one-line description and Markdown content without frontmatter.";
const deleteDescription = "Delete one memory by exact name only when the user explicitly asks to forget it. No undo.";

export default function catinMemory(pi: ExtensionAPI) {
	const session = new MemorySession();

	pi.on("session_start", (_event, ctx) => {
		session.start(getAgentDir(), ctx.cwd, new URL("./memory-prompt.md", import.meta.url));
	});

	pi.on("before_agent_start", event => {
		session.inject(event.systemPromptOptions.sections);
	});

	pi.registerTool({
		name: "memory_read",
		label: "Read memories",
		description: readDescription,
		promptSnippet: readDescription,
		parameters: Type.Object({ names: Type.Array(nameSchema, { minItems: 1 }) }, { additionalProperties: false }),
		async execute(_id, { names }) {
			const { text, missing } = session.read(names);
			return { content: [{ type: "text", text }], details: { missing } };
		},
	});

	pi.registerTool({
		name: "memory_save",
		label: "Save memory",
		description: saveDescription,
		promptSnippet: saveDescription,
		parameters: Type.Object({
			name: nameSchema,
			type: StringEnum(memoryTypes),
			description: Type.String(),
			content: Type.String(),
		}, { additionalProperties: false }),
		async execute(_id, memory) {
			session.save(memory);
			return { content: [{ type: "text", text: `Saved memory: ${memory.name}` }], details: { name: memory.name } };
		},
	});

	pi.registerTool({
		name: "memory_delete",
		label: "Delete memory",
		description: deleteDescription,
		promptSnippet: deleteDescription,
		parameters: Type.Object({ name: nameSchema }, { additionalProperties: false }),
		async execute(_id, { name }) {
			session.delete(name);
			return { content: [{ type: "text", text: `Deleted memory: ${name}` }], details: { name } };
		},
	});
}
