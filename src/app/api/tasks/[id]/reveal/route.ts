import { renderTask } from "@/features/catalog/tasks";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/tasks/[id]/reveal">,
) {
  const task = await renderTask((await params).id);
  if (!task) return new Response(null, { status: 404 });
  return Response.json({ html: task.solution });
}
