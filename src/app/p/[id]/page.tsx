import { notFound } from "next/navigation";
import { getProject } from "@/lib/projects";
import { ProjectView } from "./project-view";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getProject(id);
  if (!data) notFound();

  const initialChat = data.messages
    .map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant",
      text: extractText(m.content),
    }))
    .filter((m) => m.text.length > 0);

  return (
    <ProjectView
      projectId={id}
      projectName={data.project.name}
      initialFiles={data.files}
      initialChat={initialChat}
    />
  );
}

function extractText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const parts: string[] = [];
  for (const block of content as Array<Record<string, unknown>>) {
    if (block.type === "text" && typeof block.text === "string") {
      parts.push(block.text);
    }
  }
  return parts.join("\n");
}
