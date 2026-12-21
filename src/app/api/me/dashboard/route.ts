import { api } from "@/lib/api/handler";
import { getDashboard } from "@/lib/game/state";
export const GET = api(async ({ user, db }) => getDashboard(db, user.id));
