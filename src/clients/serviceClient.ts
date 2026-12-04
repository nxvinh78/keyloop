import type { VehicleDocument } from "../types";

function waitForServiceTimeout(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, 2_500);

    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new Error("Service request aborted"));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function getVehicleDocuments(vin: string, signal: AbortSignal): Promise<VehicleDocument[]> {
  if (vin === "5YJSA1E26HF000001") {
    await waitForServiceTimeout(signal);
  }

  if (vin !== "1HGCM82633A004352") {
    return [];
  }

  return [
    {
      id: "service-inspection-2001",
      source: "service",
      title: "Annual inspection report",
      type: "inspection",
      createdAt: "2025-02-20T14:15:00.000Z",
      url: "https://documents.example.test/service/inspection-2001"
    },
    {
      id: "service-repair-2002",
      source: "service",
      title: "Brake service record",
      type: "service-record",
      createdAt: "2024-08-03T08:45:00.000Z",
      url: "https://documents.example.test/service/repair-2002"
    }
  ];
}
