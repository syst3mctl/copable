import Link from "next/link";
import { listProjects } from "@/lib/projects";
import { NewProjectForm } from "./new-project-form";

export const dynamic = "force-dynamic";

export default async function Home() {
  const projects = await listProjects();
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-3xl px-6 py-20">
        <h1 className="text-4xl font-semibold tracking-tight">Copable</h1>
        <p className="mt-2 text-zinc-400">
          Describe an app. The assistant builds it. Edit by chat.
        </p>

        <div className="mt-10">
          <NewProjectForm />
        </div>

        <h2 className="mt-16 text-sm font-medium uppercase tracking-wider text-zinc-500">
          Your projects
        </h2>
        <ul className="mt-4 divide-y divide-zinc-800 rounded-lg border border-zinc-800">
          {projects.length === 0 && (
            <li className="px-4 py-6 text-sm text-zinc-500">
              No projects yet.
            </li>
          )}
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                href={`/p/${p.id}`}
                className="flex items-center justify-between px-4 py-3 hover:bg-zinc-900"
              >
                <span className="font-medium">{p.name}</span>
                <span className="text-xs text-zinc-500">
                  {new Date(p.createdAt).toLocaleDateString()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
