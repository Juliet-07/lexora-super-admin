import { api } from "./api";

// ─────────────────────────────────────────────────────────────
// Real API client for Platform Contract Templates. Same shape as
// knowledge.ts (super-admin/contract-templates, fully global — no
// tenant scoping). Published templates become available to every
// tenant; a tenant's own templates are a separate real collection
// on the tenant side, never written into this one.
// ─────────────────────────────────────────────────────────────

export const CATEGORIES = [
  "Employment",
  "Commercial",
  "Property",
  "NDA",
  "Services",
  "Corporate",
] as const;

// ─────────────────────────────────────────────────────────────
// Templates are scoped per platform module (and, where a module
// has them, per sub-area). Dummy taxonomy for now — the backend
// simply round-trips moduleKey/areaKey when it supports them.
// ─────────────────────────────────────────────────────────────
export interface ModuleArea {
  key: string;
  name: string;
}

export interface TemplateModule {
  key: string;
  name: string;
  description: string;
  areas: ModuleArea[];
}

export const TEMPLATE_MODULES: TemplateModule[] = [
  {
    key: "crm",
    name: "CRM",
    description: "Client-facing matter and contract templates",
    areas: [
      { key: "adr-litigation", name: "ADR & Litigation" },
      { key: "contracts", name: "Contracts" },
    ],
  },
  {
    key: "hr",
    name: "HR",
    description: "People, employment and workplace templates",
    areas: [
      { key: "employment", name: "Employment" },
      { key: "policies", name: "Policies & Handbooks" },
    ],
  },
  {
    key: "grc",
    name: "GRC",
    description:
      "Governance, risk and compliance templates — including the term sheets and contracts generated inside the Deal pipeline",
    areas: [
      { key: "term_sheets", name: "Term sheets" },
      { key: "deals", name: "Deal contracts" },
      { key: "compliance", name: "Compliance" },
      { key: "risk", name: "Risk & Audit" },
    ],
  },
  {
    key: "finance",
    name: "Finance",
    description:
      "Finance agreements — procurement, payments, loans and other financial contracts",
    areas: [
      { key: "finance-contracts", name: "Finance contracts" },
      { key: "procurement", name: "Procurement & Purchases" },
      { key: "fund", name: "Fund documents" },
    ],
  },
  {
    key: "kyc_aml",
    name: "KYC / AML",
    description: "Client onboarding engagement and contracting templates",
    areas: [
      { key: "client_engagement", name: "Client Engagement" },
      { key: "fund_trust", name: "Trust & Fiduciary" },
    ],
  },
];

export const getModule = (key?: string | null) =>
  TEMPLATE_MODULES.find((m) => m.key === key);

export const moduleLabel = (key?: string | null) =>
  getModule(key)?.name ?? "Unassigned";

export const areaLabel = (moduleKey?: string | null, areaKey?: string | null) =>
  getModule(moduleKey)?.areas.find((a) => a.key === areaKey)?.name ?? "—";

export type Category = (typeof CATEGORIES)[number];
export type TemplateStatus = "Draft" | "Published";
export type SourceType = "authored" | "uploaded";

export type HrWorkerCategory = "employee" | "consultant";

export interface ContractTemplate {
  id: string;
  title: string;
  category: Category;
  /** Platform module this template belongs to, e.g. "crm" | "hr" | "grc". */
  moduleKey: string;
  /** Sub-area within the module, e.g. "adr-litigation". */
  areaKey?: string | null;
  jurisdiction?: string;
  description: string;
  sourceType: SourceType;
  content: string; // HTML — the BODY of the agreement (authored directly, or extracted from a Word doc)
  /** Cover page (HTML, merge fields allowed). Empty = no cover page. */
  coverPage: string;
  /** Add a contents page, built from the body's headings. */
  tocEnabled: boolean;
  tocTitle: string;
  fileUrl?: string;
  fileName?: string;
  fileMimeType?: string;
  version: string;
  status: TemplateStatus;
  // Null/undefined means uncategorized — sits outside any folder.
  folderId?: string | null;
  createdAt: string;
  updatedAt: string;
  // ── HR-pipeline-specific — meaningful only when moduleKey is "hr" ──
  // Which worker category this template applies to; null means either.
  hrWorkerCategory: HrWorkerCategory | null;
  // False for a one-way letter (only the tenant signs, e.g. a
  // suspension letter) instead of a two-party contract.
  hrRequiresSignature: boolean;
}

export type TemplateInput = Omit<
  ContractTemplate,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "status"
  | "sourceType"
  | "fileUrl"
  | "fileName"
  | "fileMimeType"
>;

export const emptyTemplate: TemplateInput = {
  title: "",
  category: "Employment",
  moduleKey: "crm",
  areaKey: "contracts",
  jurisdiction: "",
  description: "",
  content: "",
  coverPage: "",
  tocEnabled: true,
  tocTitle: "Table of Contents",
  version: "1.0",
  folderId: null,
  hrWorkerCategory: null,
  hrRequiresSignature: true,
};

const unwrap = (res: any) =>
  Array.isArray(res.data?.data)
    ? res.data.data
    : Array.isArray(res.data)
      ? res.data
      : (res.data?.data ?? res.data);

// Dummy fallback while the API doesn't return module scoping yet:
// place legacy records in a sensible module/area from their category.
const FALLBACK_SCOPE: Record<string, { moduleKey: string; areaKey: string }> = {
  Employment: { moduleKey: "hr", areaKey: "employment" },
  Corporate: { moduleKey: "grc", areaKey: "compliance" },
  Commercial: { moduleKey: "crm", areaKey: "contracts" },
  Services: { moduleKey: "crm", areaKey: "contracts" },
  Property: { moduleKey: "crm", areaKey: "contracts" },
  NDA: { moduleKey: "crm", areaKey: "contracts" },
};

function normalize(raw: any): ContractTemplate {
  const fallback = FALLBACK_SCOPE[raw.category] ?? {
    moduleKey: "crm",
    areaKey: "contracts",
  };
  return {
    id: raw._id ?? raw.id,
    title: raw.title,
    category: raw.category,
    moduleKey: raw.moduleKey || fallback.moduleKey,
    areaKey: raw.areaKey || (raw.moduleKey ? null : fallback.areaKey),
    jurisdiction: raw.jurisdiction || undefined,
    description: raw.description,
    sourceType: raw.sourceType ?? "authored",
    content: raw.content ?? "",
    coverPage: raw.coverPage ?? "",
    tocEnabled: raw.tocEnabled ?? false,
    tocTitle: raw.tocTitle || "Table of Contents",
    fileUrl: raw.fileUrl || undefined,
    fileName: raw.fileName || undefined,
    fileMimeType: raw.fileMimeType || undefined,
    version: raw.version,
    status: raw.status,
    folderId: raw.folderId ? String(raw.folderId) : null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    hrWorkerCategory: raw.hrWorkerCategory ?? null,
    hrRequiresSignature: raw.hrRequiresSignature ?? true,
  };
}

export async function fetchTemplates(): Promise<ContractTemplate[]> {
  const res = await api.get("/super-admin/contract-templates");
  const d = unwrap(res);
  return Array.isArray(d) ? d.map(normalize) : [];
}

export async function fetchTemplate(id: string): Promise<ContractTemplate> {
  const res = await api.get(`/super-admin/contract-templates/${id}`);
  return normalize(unwrap(res));
}

export async function createTemplate(
  input: TemplateInput,
): Promise<ContractTemplate> {
  const res = await api.post("/super-admin/contract-templates", input);
  return normalize(unwrap(res));
}

export async function updateTemplate(
  id: string,
  input: TemplateInput,
): Promise<ContractTemplate> {
  const res = await api.patch(`/super-admin/contract-templates/${id}`, input);
  return normalize(unwrap(res));
}

export async function setStatus(
  id: string,
  status: TemplateStatus,
): Promise<ContractTemplate> {
  const res = await api.post(`/super-admin/contract-templates/${id}/status`, {
    status,
  });
  return normalize(unwrap(res));
}

export async function deleteTemplate(id: string): Promise<void> {
  await api.delete(`/super-admin/contract-templates/${id}`);
}

// Real multipart upload — a Word document's real, extracted content
// becomes the template's real content (extracted server-side via
// mammoth), so it can be previewed and merge-field substituted the
// same way an authored template is. Only Word documents are
// accepted — no PDF.
// Works for either source type — folder placement doesn't touch a
// template's content.
export async function setTemplateFolder(
  id: string,
  folderId: string | null,
): Promise<ContractTemplate> {
  const res = await api.patch(`/super-admin/contract-templates/${id}/folder`, {
    folderId: folderId ?? "",
  });
  return normalize(unwrap(res));
}

// ─────────────────────────────────────────────────────────────
// Folders — organize the template library for browsing. Not
// tenant-scoped, same as templates themselves: one real folder
// structure, shown identically to every tenant.
// ─────────────────────────────────────────────────────────────

export interface TemplateFolder {
  id: string;
  name: string;
  description?: string;
  templateCount: number;
  createdAt: string;
  updatedAt: string;
}

function normalizeFolder(raw: any): TemplateFolder {
  return {
    id: raw._id ?? raw.id,
    name: raw.name,
    description: raw.description || undefined,
    templateCount: raw.templateCount ?? 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function fetchFolders(): Promise<TemplateFolder[]> {
  const res = await api.get("/super-admin/contract-template-folders");
  const d = unwrap(res);
  return Array.isArray(d) ? d.map(normalizeFolder) : [];
}

export async function createFolder(input: {
  name: string;
  description?: string;
}): Promise<TemplateFolder> {
  const res = await api.post("/super-admin/contract-template-folders", input);
  return normalizeFolder(unwrap(res));
}

export async function updateFolder(
  id: string,
  input: { name: string; description?: string },
): Promise<TemplateFolder> {
  const res = await api.patch(
    `/super-admin/contract-template-folders/${id}`,
    input,
  );
  return normalizeFolder(unwrap(res));
}

// Backend refuses this if the folder still has templates in it —
// the error surfaces through the caller's own error handling.
export async function deleteFolder(id: string): Promise<void> {
  await api.delete(`/super-admin/contract-template-folders/${id}`);
}
