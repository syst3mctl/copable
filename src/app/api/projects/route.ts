import { NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await listProjects();
  return NextResponse.json({ projects: rows });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: string };
  const name = body.name?.trim() || "Untitled";
  const project = await createProject(name);
  return NextResponse.json({ project });
}
