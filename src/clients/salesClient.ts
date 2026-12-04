import type { VehicleDocument } from "../types";

export async function getVehicleDocuments(vin: string, _signal: AbortSignal): Promise<VehicleDocument[]> {
  if (vin !== "1HGCM82633A004352" && vin !== "5YJSA1E26HF000001") {
    return [];
  }

  return [
    {
      id: "sales-invoice-1001",
      source: "sales",
      title: "Vehicle purchase invoice",
      type: "invoice",
      createdAt: "2024-04-15T10:30:00.000Z",
      url: "https://documents.example.test/sales/invoice-1001"
    },
    {
      id: "sales-contract-1002",
      source: "sales",
      title: "Vehicle purchase agreement",
      type: "contract",
      createdAt: "2023-12-01T09:00:00.000Z",
      url: "https://documents.example.test/sales/contract-1002"
    }
  ];
}
