import { and, asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db/client";
import { files, messages, projects, type MessageRow } from "@/db/schema";
import { STARTER_FILES } from "./starter-template";
import type { FileMap } from "./builder";
import type { MessageParam } from "@anthropic-ai/sdk/resources/messages";

export async function listProjects() {
  return db.select().from(projects).orderBy(asc(projects.createdAt));
}

export async function createProject(name: string) {
  const id = nanoid(10);
  const now = new Date();
  await db.insert(projects).values({ id, name, createdAt: now, updatedAt: now });
  const seeded = Object.entries(STARTER_FILES).map(([path, content]) => ({
    id: nanoid(12),
    projectId: id,
    path,
    content,
    updatedAt: now,
  }));
  if (seeded.length) await db.insert(files).values(seeded);
  return { id, name, createdAt: now, updatedAt: now };
}

export async function getProject(projectId: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) return null;
  const fileRows = await db
    .select()
    .from(files)
    .where(eq(files.projectId, projectId))
    .orderBy(asc(files.path));
  const msgRows = await db
    .select()
    .from(messages)
    .where(eq(messages.projectId, projectId))
    .orderBy(asc(messages.createdAt));
  const fileMap: FileMap = {};
  for (const f of fileRows) fileMap[f.path] = f.content;
  return { project, files: fileMap, messages: msgRows };
}

export async function deleteProject(projectId: string) {
  await db.delete(projects).where(eq(projects.id, projectId));
}

export async function writeFile(
  projectId: string,
  path: string,
  content: string,
) {
  const now = new Date();
  const existing = await db
    .select()
    .from(files)
    .where(and(eq(files.projectId, projectId), eq(files.path, path)))
    .limit(1);
  if (existing.length) {
    await db
      .update(files)
      .set({ content, updatedAt: now })
      .where(and(eq(files.projectId, projectId), eq(files.path, path)));
  } else {
    await db.insert(files).values({
      id: nanoid(12),
      projectId,
      path,
      content,
      updatedAt: now,
    });
  }
  await db
    .update(projects)
    .set({ updatedAt: now })
    .where(eq(projects.id, projectId));
}

export async function removeFile(projectId: string, path: string) {
  await db
    .delete(files)
    .where(and(eq(files.projectId, projectId), eq(files.path, path)));
}

export async function appendMessage(
  projectId: string,
  role: "user" | "assistant",
  content: MessageParam["content"],
) {
  await db.insert(messages).values({
    id: nanoid(12),
    projectId,
    role,
    content: content as unknown as object,
    createdAt: new Date(),
  });
}

export function rowsToMessageParams(rows: MessageRow[]): MessageParam[] {
  return rows.map((r) => ({
    role: r.role as "user" | "assistant",
    content: r.content as MessageParam["content"],
  }));
}
