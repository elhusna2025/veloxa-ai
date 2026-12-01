import { errorResponse, noStoreJson } from '@/lib/server/http';
import { createWorkspaceEvent, listWorkspaceEvents } from '@/lib/server/workspace-campaigns';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    return noStoreJson(await listWorkspaceEvents(request));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    return noStoreJson(await createWorkspaceEvent(request), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
