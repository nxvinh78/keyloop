export type DocumentSource = "sales" | "service";

export interface VehicleDocument {
  id: string;
  source: DocumentSource;
  title: string;
  type: string;
  createdAt: string;
  url: string;
}

export interface ClientWarning {
  source: DocumentSource;
  code: "CLIENT_TIMEOUT" | "CLIENT_ERROR";
  message: string;
}

export interface VehicleDocumentsResult {
  documents: VehicleDocument[];
  warnings: ClientWarning[];
  cacheHit: boolean;
}

export type AuditStatus = "success" | "partial_failure" | "failure";

export interface AuditLog {
  id: number;
  vinMasked: string;
  requestedAt: string;
  resultCount: number;
  status: AuditStatus;
}
