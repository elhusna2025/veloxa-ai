import { errorResponse, noStoreJson } from '@/lib/server/http';
import { listWorkspaceAdPlans, saveWorkspaceAdPlan } from '@/lib/server/workspace-campaigns';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    return noStoreJson(await listWorkspaceAdPlans(request));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    return noStoreJson(await saveWorkspaceAdPlan(request), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
