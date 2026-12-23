"use client";

import { ContentCard } from "@/components/shared/cards/content-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  useGetServicesQuery,
  useGetTechniciansQuery,
} from "@/lib/features/service/service-api";
import type { TechnicianDto } from "@/lib/features/service/schema/responses/technician.dto";
import { WorkShift } from "@/lib/features/service/service-enums";
import { VehicleServiceStatus } from "@/lib/features/vehicle/vehicle-enums";
import {
  useGetCustomerVehicleServicesQuery,
  useGetCustomerVehiclesQuery,
} from "@/lib/features/vehicle/vehicle-api";
import { useAppSelector } from "@/lib/hooks/use-state";
import { getAuthorizedImage } from "@/lib/shared/base-api-client";
import { cn } from "@/lib/shared/utils";
import {
  AlertCircle,
  Calendar,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  Gauge,
  Plus,
  Star,
  TrendingUp,
  User,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const StatusBadge = ({ status }: { status: VehicleServiceStatus }) => {
  const statusConfig = {
    [VehicleServiceStatus.Pending]: {
      label: "Pending",
      icon: Clock,
      className: "bg-blue-100 text-blue-700 border-blue-200",
    },
    [VehicleServiceStatus.InWork]: {
      label: "In Work",
      icon: AlertCircle,
      className: "bg-amber-100 text-amber-700 border-amber-200",
    },
    [VehicleServiceStatus.Done]: {
      label: "Completed",
      icon: CheckCircle2,
      className: "bg-green-100 text-green-700 border-green-200",
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <Badge variant="outline" className={cn("gap-1", config.className)}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
};

const RatingStars = ({ rating }: { rating: number }) => (
  <div className="flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((star) => (
      <Star
        key={star}
        className={cn(
          "h-4 w-4",
          star <= rating
            ? "fill-yellow-400 text-yellow-400"
            : "fill-gray-200 text-gray-200",
        )}
      />
    ))}
    <span className="ml-2 text-sm font-medium text-muted-foreground">
      {rating.toFixed(1)}
    </span>
  </div>
);

const WorkShiftBadge = ({ shift }: { shift: WorkShift }) => (
  <Badge variant="outline" className="bg-muted text-xs">
    {shift}
  </Badge>
);

const EmptyState = ({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-8 text-center">
    <Icon className="mb-3 h-9 w-9 text-muted-foreground" />
    <p className="font-medium">{title}</p>
    <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

const formatPrice = (value: number) => value.toLocaleString();

export default function CustomerOverviewPage() {
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const [techniciansAvatars, setTechniciansAvatars] = useState<
    Record<string, string | null>
  >({});

  const { data: vehiclesResponse, isLoading: isVehiclesLoading } =
    useGetCustomerVehiclesQuery({
      page: 1,
      pageSize: 1,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
  const { data: servicesResponse, isLoading: isVehicleServicesLoading } =
    useGetCustomerVehicleServicesQuery({
      page: 1,
      pageSize: 1,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
  const { data: serviceCatalogResponse, isLoading: isServicesLoading } =
    useGetServicesQuery({
      page: 1,
      pageSize: 5,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
  const { data: techniciansResponse, isLoading: isTechniciansLoading } =
    useGetTechniciansQuery({
      page: 1,
      pageSize: 4,
      sortBy: "rating",
      sortOrder: "desc",
    });

  const vehicle = vehiclesResponse?.items?.[0];
  const latestService = servicesResponse?.items?.[0];
  const services = serviceCatalogResponse?.items ?? [];
  const technicianItems = techniciansResponse?.items;
  const technicians = technicianItems ?? [];
  const isLoading =
    isVehiclesLoading ||
    isVehicleServicesLoading ||
    isServicesLoading ||
    isTechniciansLoading;

  useEffect(() => {
    let cancelled = false;

    const fetchAvatars = async (items: TechnicianDto[]) => {
      if (!accessToken) return;
      const entries = await Promise.all(
        items.map(
          async (technician) =>
            [
              String(technician.id),
              await getAuthorizedImage(technician.image, accessToken),
            ] as const,
        ),
      );
      if (!cancelled) setTechniciansAvatars(Object.fromEntries(entries));
    };

    void fetchAvatars(technicianItems ?? []);
    return () => {
      cancelled = true;
    };
  }, [accessToken, technicianItems]);

  if (isLoading) {
    return (
      <div className="container mx-auto flex min-h-[400px] items-center justify-center p-6">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto flex flex-col gap-6 p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-chart-2">
          Service Overview
        </h1>
        <p className="mt-2 text-card-foreground">
          Keep track of your vehicles and repair services.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Button
          asChild
          variant="outline"
          className="h-auto flex-col items-center justify-center p-4 hover:bg-slate-50"
        >
          <Link href="/customer-panel/vehicle-services/create">
            <Calendar className="mb-2 h-6 w-6 text-blue-500" />
            <span className="text-sm font-medium">Schedule Service</span>
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="h-auto flex-col items-center justify-center p-4 hover:bg-slate-50"
        >
          <Link href="/customer-panel/vehicles/create">
            <Plus className="mb-2 h-6 w-6 text-green-500" />
            <span className="text-sm font-medium">Add Vehicle</span>
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="h-auto flex-col items-center justify-center p-4 hover:bg-slate-50"
        >
          <Link href="/customer-panel/factors">
            <DollarSign className="mb-2 h-6 w-6 text-yellow-500" />
            <span className="text-sm font-medium">View Factors</span>
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <ContentCard>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-semibold">
                  Your Vehicle
                </CardTitle>
                <Car className="h-5 w-5 text-slate-400" />
              </div>
            </CardHeader>
            <CardContent>
              {vehicle ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-muted-foreground">
                        Make & Model
                      </span>
                      <span className="text-right font-medium">
                        {vehicle.year} {vehicle.make} {vehicle.model}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-muted-foreground">
                        License Plate
                      </span>
                      <Badge variant="outline" className="font-mono">
                        {vehicle.licensePlate}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-muted-foreground">VIN</span>
                      <span className="truncate font-mono text-sm">
                        {vehicle.vin}
                      </span>
                    </div>
                    <Separator className="my-3" />
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-muted-foreground">
                        Current Mileage
                      </span>
                      <span className="font-semibold">
                        {vehicle.mileage.toLocaleString()} mi
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-muted-foreground">
                        Status
                      </span>
                      <Badge>{vehicle.status}</Badge>
                    </div>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    className="w-full"
                    size="sm"
                  >
                    <Link href="/customer-panel/vehicles">
                      View Vehicles
                      <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <EmptyState
                  icon={Car}
                  title="No vehicles yet"
                  description="Add a vehicle to see its details here."
                  action={
                    <Button asChild size="sm">
                      <Link href="/customer-panel/vehicles/create">
                        Add Vehicle
                      </Link>
                    </Button>
                  }
                />
              )}
            </CardContent>
          </ContentCard>

          <ContentCard>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-lg font-semibold">
                  Latest Service
                </CardTitle>
                {latestService && <StatusBadge status={latestService.status} />}
              </div>
              <CardDescription>
                Your most recently recorded vehicle service.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {latestService ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <Wrench className="mt-0.5 h-5 w-5 text-blue-500" />
                    <div>
                      <p className="font-medium">{latestService.serviceName}</p>
                      <p className="text-sm text-muted-foreground">
                        {latestService.vehicleModel}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Calendar className="mt-0.5 h-5 w-5 text-purple-500" />
                    <div>
                      <p className="font-medium">
                        {formatDate(latestService.serviceDate)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Service date
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <User className="mt-0.5 h-5 w-5 text-green-500" />
                    <div>
                      <p className="font-medium">
                        {latestService.technicianName}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Assigned technician
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Gauge className="mt-0.5 h-5 w-5 text-orange-500" />
                    <div>
                      <p className="font-medium">
                        {latestService.mileageAtService.toLocaleString()} miles
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Mileage at service
                      </p>
                    </div>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    className="w-full"
                    size="sm"
                  >
                    <Link href="/customer-panel/vehicle-services">
                      View Services
                      <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <EmptyState
                  icon={Wrench}
                  title="No services yet"
                  description="Your recorded services will appear here."
                  action={
                    <Button asChild size="sm">
                      <Link href="/customer-panel/vehicle-services">
                        View Services
                      </Link>
                    </Button>
                  }
                />
              )}
            </CardContent>
          </ContentCard>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <ContentCard>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-semibold">
                    Available Services
                  </CardTitle>
                  <CardDescription>
                    Services currently offered by the repair shop.
                  </CardDescription>
                </div>
                <TrendingUp className="h-5 w-5 text-blue-500" />
              </div>
            </CardHeader>
            <CardContent>
              {services.length > 0 ? (
                <div className="space-y-3">
                  {services.map((service) => {
                    const discountedPrice =
                      service.price * (1 - service.discountPercent / 100);
                    return (
                      <div
                        key={service.id}
                        className="flex items-start justify-between gap-4 rounded-lg border p-3"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="rounded-full bg-blue-100 p-2">
                            <Wrench className="h-4 w-4 text-blue-600" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">{service.name}</p>
                              {service.discountPercent > 0 && (
                                <Badge className="bg-red-100 text-red-700">
                                  -{service.discountPercent}%
                                </Badge>
                              )}
                            </div>
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {service.description}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {service.discountPercent > 0 && (
                            <p className="text-sm text-muted-foreground line-through">
                              {formatPrice(service.price)}
                            </p>
                          )}
                          <p className="font-semibold">
                            {formatPrice(discountedPrice)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={Wrench}
                  title="No services available"
                  description="The service catalog is empty right now."
                />
              )}
            </CardContent>
          </ContentCard>

          <ContentCard>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-semibold">
                    Top Rated Specialists
                  </CardTitle>
                  <CardDescription>
                    Technicians available in the service catalog.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-yellow-100 px-3 py-1">
                  <Star className="h-4 w-4 fill-yellow-500 text-yellow-500" />
                  <span className="text-sm font-medium text-yellow-700">
                    Top Rated
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {technicians.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {technicians.map((technician) => (
                    <div key={technician.id} className="rounded-lg border p-4">
                      <div className="flex items-start gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-white shadow">
                          {techniciansAvatars[String(technician.id)] ? (
                            <img
                              src={
                                techniciansAvatars[String(technician.id)] ??
                                undefined
                              }
                              alt={`${technician.firstName} ${technician.lastName}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground">
                              <User className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">
                            {technician.firstName} {technician.lastName}
                          </p>
                          <p className="truncate text-sm font-medium text-blue-600">
                            {technician.profession}
                          </p>
                          <div className="mt-2 space-y-1">
                            <RatingStars rating={technician.rating} />
                            <div className="flex flex-wrap items-center gap-2">
                              <WorkShiftBadge shift={technician.workShift} />
                              <Badge variant="outline" className="text-xs">
                                ID: {technician.technicianNumber}
                              </Badge>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={User}
                  title="No specialists available"
                  description="Technician information will appear here when available."
                />
              )}
            </CardContent>
          </ContentCard>
        </div>
      </div>
    </div>
  );
}
