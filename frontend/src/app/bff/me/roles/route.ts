import type { NextRequest } from "next/server";
import { proxyUserRoles } from "../userRolesProxy";

export const GET = (request: NextRequest) =>
  proxyUserRoles(request, "geoid", "/api/v3/user/roles");
