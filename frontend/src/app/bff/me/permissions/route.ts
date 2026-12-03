import type { NextRequest } from "next/server";
import { proxyUserRoles } from "../userRolesProxy";

export const GET = (request: NextRequest) =>
  proxyUserRoles(request, "ansattporten", "/api/v4/user/permissions");
