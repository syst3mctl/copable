import {
  appendMessage,
  getProject,
  removeFile,
  rowsToMessageParams,
  writeFile,
} from "@/lib/projects";
import {
  createAnthropic,
  runBuilder,
  type BuilderEvent,
} from "@/lib/builder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { message?: string };
  const userMessage = body.message?.trim();
  if (!userMessage) {
    return new Response(JSON.stringify({ error: "message required" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const data = await getProject(id);
  if (!data) {
    return new Response(JSON.stringify({ error: "project not found" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });
  }

  await appendMessage(id, "user", [{ type: "text", text: userMessage }]);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: BuilderEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        );
      };
      try {
        const client = createAnthropic();
        const priorMessages = rowsToMessageParams(data.messages);
        const { files: finalFiles, messages: convoMessages } = await runBuilder({
          client,
          priorMessages,
          userMessage,
          files: data.files,
          onEvent: (e) => {
            send(e);
            if (e.type === "file_write") {
              writeFile(id, e.path, e.content).catch(() => {});
            } else if (e.type === "file_delete") {
              removeFile(id, e.path).catch(() => {});
            }
          },
        });

        const lastAssistant = [...convoMessages]
          .reverse()
          .find((m) => m.role === "assistant");
        if (lastAssistant) {
          await appendMessage(id, "assistant", lastAssistant.content);
        }

        void finalFiles;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
