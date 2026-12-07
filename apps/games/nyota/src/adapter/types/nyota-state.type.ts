import type { z } from "zod";

import type { nyotaStateSchema } from "../schemas/nyota-state.schema";

export type NyotaState = z.infer<typeof nyotaStateSchema>;
