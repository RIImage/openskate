import { readSkateChat } from "@/lib/chat";
import { isChatToken } from "@/shared/chat";

// Players authenticate with a roster token, not a Supabase session, so they
// cannot subscribe to postgres changes under RLS. Both sides poll this route.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const header = request.headers.get("x-skate-token")?.trim() ?? "";
  const token = header ? header : null;
  if (token && !isChatToken(token)) {
    return Response.json({ error: "Not allowed." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const chat = await readSkateChat({ skateId: id, token });
  if (chat.status === "denied") {
    return Response.json({ error: "Not allowed." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (chat.status === "hidden") {
    return Response.json({ available: false, messages: [] }, { headers: { "Cache-Control": "no-store" } });
  }
  return Response.json({ available: true, messages: chat.messages }, { headers: { "Cache-Control": "no-store" } });
}
