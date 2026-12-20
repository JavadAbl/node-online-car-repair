"use client";
import { Resolver, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/shared/buttons/loading-button";
import { useTechnicianCreateMutation } from "@/lib/features/service/service-api";
import { FormMessageFixed } from "@/components/shared/inputs/form-message-fixed";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { enumToSelectOptions } from "@/lib/shared/utils";
import { WorkShift } from "@/lib/features/service/service-enums";
import {
  TechnicianCreateDto,
  TechnicianCreateSchema,
} from "@/lib/features/service/schema/requests/technician-create-schema";

interface Props {
  onClose: () => any;
}
const defaultValues: TechnicianCreateDto = {
  firstName: "",
  lastName: "",
  technicianNumber: "",
  mobile: "",
  profession: "",
  workShift: null as unknown as WorkShift,
};

export default function TechnicianCreate({ onClose }: Props) {
  //Hooks-----------------------------------------------------
  const form = useForm<TechnicianCreateDto>({
    resolver: zodResolver(
      TechnicianCreateSchema,
    ) as Resolver<TechnicianCreateDto>,
    defaultValues,
  });

  //Data Hooks--------------------------------------------------
  const [mutateTechnicianCreate, { isLoading: isLoadingTechnicianCreate }] =
    useTechnicianCreateMutation();

  //Handlers----------------------------------------------------
  const handleSubmit = async (data: TechnicianCreateDto) => {
    const res = await mutateTechnicianCreate(data);

    if (!res?.error) onClose();
  };

  //Component----------------------------------------------------
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="flex flex-col w-full max-w-md"
      >
        {/* technicianNumber */}
        <FormField
          control={form.control}
          name="technicianNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Technician Number</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessageFixed />
            </FormItem>
          )}
        />

        {/* Mobile */}
        <FormField
          control={form.control}
          name="mobile"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mobile</FormLabel>
              <FormControl>
                <Input type="tel" autoComplete="tel" {...field} />
              </FormControl>
              <FormMessageFixed />
            </FormItem>
          )}
        />

        {/* First Name */}
        <FormField
          control={form.control}
          name="firstName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>First Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessageFixed />
            </FormItem>
          )}
        />

        {/* Last Name */}
        <FormField
          control={form.control}
          name="lastName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Last Name</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessageFixed />
            </FormItem>
          )}
        />

        {/* profession */}
        <FormField
          control={form.control}
          name="profession"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Profession</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessageFixed />
            </FormItem>
          )}
        />

        {/* Work Shift */}
        <FormField
          control={form.control}
          name="workShift"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Work Shift</FormLabel>
              <Select
                onValueChange={(e) => e !== "" && field.onChange(e)}
                value={field.value}
                required
              >
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select work shift" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {enumToSelectOptions(WorkShift).map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessageFixed />
            </FormItem>
          )}
        />

        <LoadingButton
          type="submit"
          className="w-full"
          isLoading={isLoadingTechnicianCreate}
        >
          {"Create Technician"}
        </LoadingButton>
      </form>
    </Form>
  );
}
