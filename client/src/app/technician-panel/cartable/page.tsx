"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, CalendarDays, CarFront, ClipboardList, Gauge, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { VehicleServiceDto } from "@/lib/features/vehicle/schema/responses/vehicle-service.dto";
import { VehicleServiceStatus } from "@/lib/features/vehicle/vehicle-enums";
import {
  useGetTechnicianVehicleServicesQuery,
  useTechnicianVehicleServiceStatusUpdateMutation,
} from "@/lib/features/vehicle/vehicle-api";

const PAGE_SIZE = 10;

function statusLabel(status: VehicleServiceStatus) {
  if (status === VehicleServiceStatus.InWork) return "In progress";
  if (status === VehicleServiceStatus.Done) return "Completed";
  return "Pending";
}

function statusClassName(status: VehicleServiceStatus) {
  if (status === VehicleServiceStatus.InWork) {
    return "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300";
  }
  if (status === VehicleServiceStatus.Done) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300";
  }
  return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300";
}

function nextStatus(status: VehicleServiceStatus) {
  if (status === VehicleServiceStatus.Pending) return VehicleServiceStatus.InWork;
  if (status === VehicleServiceStatus.InWork) return VehicleServiceStatus.Done;
  return null;
}

function errorMessage(error: unknown) {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (typeof data?.message === "string") return data.message;
  }
  return "Could not update this job. Please try again.";
}

export default function TechnicianCartablePage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [updatingJobId, setUpdatingJobId] = useState<number | null>(null);
  const { data, isLoading, isFetching, isError } = useGetTechnicianVehicleServicesQuery({
    page,
    pageSize: PAGE_SIZE,
    search: search.trim() || undefined,
    sortBy: "serviceDate",
    sortOrder: "desc",
  });
  const [updateStatus] = useTechnicianVehicleServiceStatusUpdateMutation();

  const jobs = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.totalCount ?? 0) / PAGE_SIZE));

  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleAdvanceStatus = async (job: VehicleServiceDto) => {
    const status = nextStatus(job.status);
    if (!status) return;

    setUpdatingJobId(job.id);
    try {
      await updateStatus({ id: job.id, body: { status } }).unwrap();
      toast.success(
        status === VehicleServiceStatus.InWork
          ? "Job started"
          : "Job marked as completed",
      );
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setUpdatingJobId(null);
    }
  };

  return (
    <main className="container mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <ClipboardList className="h-4 w-4" />
            Technician workspace
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Job cartable</h1>
          <p className="mt-1 text-muted-foreground">
            View your assigned jobs and keep their progress up to date.
          </p>
        </div>
        <div className="text-sm text-muted-foreground">
          {data?.totalCount ?? 0} assigned {(data?.totalCount ?? 0) === 1 ? "job" : "jobs"}
        </div>
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="gap-4 border-b py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Assigned jobs</CardTitle>
            <CardDescription className="mt-1">
              Start a pending job, then mark it complete when the work is done.
            </CardDescription>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => handleSearch(event.target.value)}
              placeholder="Search jobs or vehicles"
              className="pl-9"
              aria-label="Search assigned jobs"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 p-4 sm:p-5">
          {isLoading ? (
            <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
              Loading assigned jobs…
            </div>
          ) : isError ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center">
              <p className="font-medium">Could not load assigned jobs</p>
              <p className="text-sm text-muted-foreground">
                Refresh the page and try again.
              </p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center">
              <ClipboardList className="h-8 w-8 text-muted-foreground/60" />
              <p className="font-medium">No assigned jobs found</p>
              <p className="text-sm text-muted-foreground">
                {search ? "Try a different search." : "New assignments will appear here."}
              </p>
            </div>
          ) : (
            <>
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  isUpdating={updatingJobId === job.id}
                  isFetching={isFetching}
                  onAdvance={() => void handleAdvanceStatus(job)}
                />
              ))}
              <div className="flex items-center justify-between border-t pt-4 text-sm text-muted-foreground">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || isFetching}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages || isFetching}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

function JobCard({
  job,
  isUpdating,
  isFetching,
  onAdvance,
}: {
  job: VehicleServiceDto;
  isUpdating: boolean;
  isFetching: boolean;
  onAdvance: () => void;
}) {
  const next = nextStatus(job.status);
  const serviceDate = new Date(job.serviceDate).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const actionLabel = isUpdating
    ? "Updating…"
    : next === VehicleServiceStatus.InWork
      ? "Start job"
      : next === VehicleServiceStatus.Done
        ? "Mark as done"
        : "Completed";

  return (
    <article className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">{job.serviceName}</h2>
            <Badge variant="outline" className={statusClassName(job.status)}>
              {statusLabel(job.status)}
            </Badge>
            <span className="text-xs text-muted-foreground">Job #{job.id}</span>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <CarFront className="h-4 w-4" />
              {job.vehicleModel} · Vehicle #{job.vehicleId}
            </span>
            <span className="inline-flex items-center gap-2">
              <CalendarDays className="h-4 w-4" />
              {serviceDate}
            </span>
            <span className="inline-flex items-center gap-2">
              <Gauge className="h-4 w-4" />
              {job.mileageAtService.toLocaleString()} km
            </span>
          </div>
          {job.description && (
            <p className="max-w-3xl text-sm text-muted-foreground">{job.description}</p>
          )}
        </div>
        <Button
          className="w-full shrink-0 lg:w-auto"
          variant={next ? "default" : "secondary"}
          disabled={!next || isUpdating || isFetching}
          onClick={onAdvance}
        >
          {actionLabel}
          {next && !isUpdating && <ArrowRight className="h-4 w-4" />}
        </Button>
      </div>
    </article>
  );
}
