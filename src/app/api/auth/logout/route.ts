import { NextResponse } from "next/server";
import { sessionCookie } from "@/lib/backend";

export async function POST() {
  // Path relatif: browser memakai alamat yang sedang dibuka, bukan alamat internal di belakang proxy.
  const response = new NextResponse(null, { status: 303, headers: { Location: "/login" } });
  response.headers.set("Cache-Control", "private, no-store");
  response.cookies.delete(sessionCookie);
  return response;
}
