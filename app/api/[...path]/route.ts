import { handleWebApi, projectRoot } from "../../../server/webApi.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  return handleWebApi(request, projectRoot());
}

export const GET = handle;
export const POST = handle;
