"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  SandpackProvider,
  SandpackLayout,
  SandpackPreview,
  SandpackCodeEditor,
  SandpackFileExplorer,
} from "@codesandbox/sandpack-react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  pending?: boolean;
};

type Props = {
  projectId: string;
  projectName: string;
  initialFiles: Record<string, string>;
  initialChat: ChatMessage[];
};

export function ProjectView({
  projectId,
  projectName,
  initialFiles,
  initialChat,
}: Props) {
  const [files, setFiles] = useState<Record<string, string>>(initialFiles);
  const [chat, setChat] = useState<ChatMessage[]>(initialChat);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 9e9 });
  }, [chat]);

  const send = useCallback(async () => {
    const message = input.trim();
    if (!message || streaming) return;
    setInput("");
    const userId = crypto.randomUUID();
    const asstId = crypto.randomUUID();
    setChat((c) => [
      ...c,
      { id: userId, role: "user", text: message },
      { id: asstId, role: "assistant", text: "Thinking…", pending: true },
    ]);
    setStreaming(true);

    try {
      const res = await fetch(`/api/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const json = line.slice(5).trim();
          if (!json) continue;
          let event: {
            type: string;
            path?: string;
            content?: string;
            text?: string;
            message?: string;
            name?: string;
          };
          try {
            event = JSON.parse(json);
          } catch {
            continue;
          }
          if (event.type === "file_write" && event.path) {
            setFiles((f) => ({ ...f, [event.path!]: event.content ?? "" }));
          } else if (event.type === "file_delete" && event.path) {
            setFiles((f) => {
              const next = { ...f };
              delete next[event.path!];
              return next;
            });
          } else if (event.type === "assistant_text" && event.text) {
            setChat((c) =>
              c.map((m) =>
                m.id === asstId
                  ? { ...m, text: event.text!, pending: false }
                  : m,
              ),
            );
          } else if (event.type === "tool_use" && event.name) {
            const label =
              event.name === "write_file"
                ? `Writing ${(event as { input?: { path?: string } }).input?.path ?? "file"}…`
                : `${event.name}…`;
            setChat((c) =>
              c.map((m) =>
                m.id === asstId && m.pending ? { ...m, text: label } : m,
              ),
            );
          } else if (event.type === "error" && event.message) {
            setChat((c) =>
              c.map((m) =>
                m.id === asstId
                  ? { ...m, text: `Error: ${event.message}`, pending: false }
                  : m,
              ),
            );
          }
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setChat((c) =>
        c.map((m) =>
          m.id === asstId
            ? { ...m, text: `Error: ${message}`, pending: false }
            : m,
        ),
      );
    } finally {
      setStreaming(false);
    }
  }, [input, projectId, streaming]);

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-zinc-400 hover:text-zinc-100">
            ← Copable
          </Link>
          <span className="text-zinc-600">/</span>
          <span className="font-medium">{projectName}</span>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-zinc-800 p-1 text-xs">
          <button
            onClick={() => setTab("preview")}
            className={
              tab === "preview"
                ? "rounded bg-zinc-800 px-3 py-1"
                : "px-3 py-1 text-zinc-400"
            }
          >
            Preview
          </button>
          <button
            onClick={() => setTab("code")}
            className={
              tab === "code"
                ? "rounded bg-zinc-800 px-3 py-1"
                : "px-3 py-1 text-zinc-400"
            }
          >
            Code
          </button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[380px_1fr] overflow-hidden">
        <aside className="flex flex-col border-r border-zinc-800">
          <div
            ref={scrollRef}
            className="flex-1 space-y-4 overflow-y-auto p-4 text-sm"
          >
            {chat.length === 0 && (
              <div className="text-zinc-500">
                Describe what you want to build…
              </div>
            )}
            {chat.map((m) => (
              <div
                key={m.id}
                className={
                  m.role === "user"
                    ? "ml-8 rounded-lg bg-zinc-100 px-3 py-2 text-zinc-900"
                    : "mr-8 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2"
                }
              >
                <div className="whitespace-pre-wrap">{m.text}</div>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="border-t border-zinc-800 p-3"
          >
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder="Make a todo app with dark mode…"
                rows={3}
                className="w-full resize-none bg-transparent text-sm outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={streaming || !input.trim()}
                  className="rounded-md bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-900 hover:bg-white disabled:opacity-50"
                >
                  {streaming ? "Building…" : "Send"}
                </button>
              </div>
            </div>
          </form>
        </aside>

        <section className="overflow-hidden">
          <SandpackProvider
            template="react-ts"
            theme="dark"
            files={toSandpackFiles(files)}
            options={{ recompileMode: "delayed", recompileDelay: 300 }}
          >
            <SandpackLayout style={{ height: "100%", borderRadius: 0 }}>
              {tab === "preview" ? (
                <SandpackPreview
                  style={{ height: "100%" }}
                  showOpenInCodeSandbox={false}
                />
              ) : (
                <>
                  <SandpackFileExplorer />
                  <SandpackCodeEditor
                    style={{ height: "100%" }}
                    showTabs
                    showLineNumbers
                  />
                </>
              )}
            </SandpackLayout>
          </SandpackProvider>
        </section>
      </div>
    </div>
  );
}

function toSandpackFiles(files: Record<string, string>) {
  const out: Record<string, { code: string }> = {};
  for (const [path, code] of Object.entries(files)) out[path] = { code };
  return out;
}
