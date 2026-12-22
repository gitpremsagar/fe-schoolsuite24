import { schoolApi } from "@/lib/api/school";
import { formatClassLabel } from "@/lib/class-levels";
import type { UserRole } from "@/lib/types";

export type ClassOption = { id: string; label: string };

/** Classes the signed-in staff member may pick (all for admins, own for teachers). */
export async function loadClassOptions(role: UserRole): Promise<ClassOption[]> {
  const res = role === "TEACHER" ? await schoolApi.classes.mine() : await schoolApi.classes.list();
  return res.classes.map((c) => ({
    id: String(c.id),
    label: formatClassLabel(
      c.classLevel == null ? null : String(c.classLevel),
      c.section == null ? null : String(c.section),
    ),
  }));
}
