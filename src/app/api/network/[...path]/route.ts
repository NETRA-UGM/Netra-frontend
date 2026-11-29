import { networkProxy } from "@/lib/network-proxy";

async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return networkProxy(request, (await context.params).path);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
