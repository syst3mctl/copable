import Anthropic from "@anthropic-ai/sdk";
import type {
  MessageParam,
  Tool,
  TextBlockParam,
} from "@anthropic-ai/sdk/resources/messages";

export const MODEL = "claude-sonnet-4-5";

export const SYSTEM_PROMPT = `You are Copable, an AI app builder. You build React + TypeScript single-page apps that run in a Sandpack preview (react-ts template).

ENVIRONMENT
- The project is rendered by Sandpack's "react-ts" template.
- Entry file is /App.tsx which must export a default React component.
- /index.tsx is the mount point — do not delete it.
- You may create additional files under / (e.g. /components/Button.tsx, /styles.css).
- Only client-side React is available. No server code, no Node APIs, no fs, no env access.
- You can use inline styles or import a CSS file. Tailwind is NOT configured.
- Do NOT import packages outside of: react, react-dom. (Sandpack must resolve them; keep it simple.)
- Paths MUST start with "/". Use "/App.tsx", not "App.tsx".

YOUR JOB
- Read the user's request and current file list.
- Use the provided tools to create or edit files until the request is satisfied.
- After you finish tool calls, write a short final message (1-3 sentences) summarizing what you changed. Do NOT include code in the final message.
- Keep diffs small and focused. Reuse existing files when possible.
- Prefer one call to write_file per file over many tiny edits.

STYLE
- Write clean, modern React with hooks.
- Use TypeScript types where helpful.
- Keep the UI visually appealing with reasonable spacing, colors, and typography using inline styles.
`;

export const TOOLS: Tool[] = [
  {
    name: "write_file",
    description:
      "Create or overwrite a file with the given content. Path must start with '/'.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Absolute path like /App.tsx" },
        content: { type: "string", description: "Full file contents" },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "delete_file",
    description: "Delete a file. Path must start with '/'.",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Absolute path like /Old.tsx" },
      },
      required: ["path"],
    },
  },
];

export type FileMap = Record<string, string>;

export function buildFilesContextBlock(files: FileMap): TextBlockParam {
  const paths = Object.keys(files).sort();
  const listing = paths.map((p) => `- ${p}`).join("\n");
  const bodies = paths
    .map((p) => `### ${p}\n\`\`\`\n${files[p]}\n\`\`\``)
    .join("\n\n");
  return {
    type: "text",
    text: `Current project files:\n${listing}\n\n${bodies}`,
  };
}

export function createAnthropic() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  return new Anthropic({ apiKey });
}

export type BuilderEvent =
  | { type: "tool_use"; name: string; input: unknown }
  | { type: "file_write"; path: string; content: string }
  | { type: "file_delete"; path: string }
  | { type: "assistant_text"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

export interface RunBuilderOpts {
  client: Anthropic;
  priorMessages: MessageParam[];
  userMessage: string;
  files: FileMap;
  onEvent: (e: BuilderEvent) => void;
  maxIterations?: number;
}

export async function runBuilder({
  client,
  priorMessages,
  userMessage,
  files,
  onEvent,
  maxIterations = 6,
}: RunBuilderOpts): Promise<{
  files: FileMap;
  finalText: string;
  messages: MessageParam[];
}> {
  const workingFiles: FileMap = { ...files };
  const filesBlock = buildFilesContextBlock(workingFiles);

  const messages: MessageParam[] = [
    ...priorMessages,
    {
      role: "user",
      content: [filesBlock, { type: "text", text: userMessage }],
    },
  ];

  let finalText = "";

  for (let i = 0; i < maxIterations; i++) {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      messages,
    });

    messages.push({ role: "assistant", content: response.content });

    const toolUses = response.content.filter(
      (b): b is Extract<typeof b, { type: "tool_use" }> => b.type === "tool_use",
    );
    const textBlocks = response.content.filter(
      (b): b is Extract<typeof b, { type: "text" }> => b.type === "text",
    );

    for (const tb of textBlocks) {
      if (tb.text.trim()) {
        onEvent({ type: "assistant_text", text: tb.text });
        finalText = tb.text;
      }
    }

    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      onEvent({ type: "done" });
      return { files: workingFiles, finalText, messages };
    }

    const toolResults: Array<{
      type: "tool_result";
      tool_use_id: string;
      content: string;
      is_error?: boolean;
    }> = [];

    for (const tu of toolUses) {
      onEvent({ type: "tool_use", name: tu.name, input: tu.input });
      try {
        if (tu.name === "write_file") {
          const input = tu.input as { path?: string; content?: string };
          const path = normalizePath(input.path ?? "");
          const content = input.content ?? "";
          if (!path) throw new Error("path is required");
          workingFiles[path] = content;
          onEvent({ type: "file_write", path, content });
          toolResults.push({
            type: "tool_result",
            tool_use_id: tu.id,
            content: `ok: wrote ${path} (${content.length} bytes)`,
          });
        } else if (tu.name === "delete_file") {
          const input = tu.input as { path?: string };
          const path = normalizePath(input.path ?? "");
          if (!path) throw new Error("path is required");
          if (path === "/index.tsx") throw new Error("cannot delete /index.tsx");
          delete workingFiles[path];
          onEvent({ type: "file_delete", path });
          toolResults.push({
            type: "tool_result",
            tool_use_id: tu.id,
            content: `ok: deleted ${path}`,
          });
        } else {
          throw new Error(`unknown tool: ${tu.name}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        toolResults.push({
          type: "tool_result",
          tool_use_id: tu.id,
          content: `error: ${message}`,
          is_error: true,
        });
      }
    }

    messages.push({ role: "user", content: toolResults });
  }

  onEvent({
    type: "error",
    message: `max iterations (${maxIterations}) reached`,
  });
  return { files: workingFiles, finalText, messages };
}

function normalizePath(p: string): string {
  if (!p) return "";
  return p.startsWith("/") ? p : `/${p}`;
}
