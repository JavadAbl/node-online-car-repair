import { z } from "zod";
import { WorkShift } from "../../service-enums";

export const TechnicianCreateSchema = z.object({
  firstName: z.string().min(1, "firstName is required").max(100),
  lastName: z.string().min(1, "lastName is required").max(100),
  profession: z.string().min(1, "profession is required").max(100),
  technicianNumber: z.string().min(1).max(100),
  mobile: z.string().min(1, "Mobile is required").max(30),
  workShift: z.enum(WorkShift),
});

export type TechnicianCreateDto = z.infer<typeof TechnicianCreateSchema>;
