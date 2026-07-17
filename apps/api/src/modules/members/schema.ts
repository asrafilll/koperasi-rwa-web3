import { z } from "zod";

export const documentParamsSchema = z.object({ id: z.string().min(1).max(64) });
