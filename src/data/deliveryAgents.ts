import { AgentContact, DeliveryAgent, DeliveryArea } from "../types";

export const AGENT_CONTACTS: Record<"HUSNA" | "AHDA" | "NAZIHAH" | "ALIA", AgentContact> = {
  HUSNA: { id: "husna", name: "HUSNA", phone: "60136863099" },
  AHDA: { id: "ahda", name: "AHDA", phone: "60198754912" },
  NAZIHAH: { id: "nazihah", name: "NAZIHAH", phone: "60132036230" },
  ALIA: { id: "alia", name: "ALIA", phone: "60148377488" },
};

export const TEAM_WHATSAPP_CONTACTS: AgentContact[] = [
  { id: "nazihah", name: "Nazihah", phone: AGENT_CONTACTS.NAZIHAH.phone },
  { id: "ahda", name: "Ahda", phone: AGENT_CONTACTS.AHDA.phone },
  { id: "husna", name: "Husna", phone: AGENT_CONTACTS.HUSNA.phone },
  { id: "alia", name: "Alia", phone: AGENT_CONTACTS.ALIA.phone },
];

export const DELIVERY_AREAS: DeliveryArea[] = [
  {
    id: "alam-damai",
    name: "Alam Damai, Kuala Lumpur",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "alam-idaman",
    name: "Alam Idaman, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "ampang",
    name: "Ampang, Kuala Lumpur / Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.HUSNA],
  },
  {
    id: "balakong",
    name: "Balakong, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.HUSNA],
  },
  {
    id: "bandar-baru-salak-tinggi",
    name: "Bandar Baru Salak Tinggi, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bandar-saujana-putra",
    name: "Bandar Saujana Putra, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bandar-seri-putra",
    name: "Bandar Seri Putra, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "bandar-tun-hussein-onn",
    name: "Bandar Tun Hussein Onn, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bangi",
    name: "Bangi, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "banting",
    name: "Banting, Selangor",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "bukit-jelutong",
    name: "Bukit Jelutong, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bukit-mahkota",
    name: "Bukit Mahkota, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "cheras",
    name: "Cheras, Kuala Lumpur / Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "cyberjaya",
    name: "Cyberjaya, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "damansara",
    name: "Damansara, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "denai-alam",
    name: "Denai Alam, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "dengkil",
    name: "Dengkil, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "elmina",
    name: "Elmina, Selangor",
    agents: [AGENT_CONTACTS.ALIA],
  },
  {
    id: "gombak",
    name: "Gombak, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.HUSNA],
  },
  {
    id: "jenderam",
    name: "Jenderam, Selangor",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "kajang",
    name: "Kajang, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "kelana-jaya",
    name: "Kelana Jaya, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "klang",
    name: "Klang, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.AHDA],
  },
  {
    id: "kota-warisan",
    name: "Kota Warisan, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "kuala-lumpur",
    name: "Kuala Lumpur",
    agents: [AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "langat-murni",
    name: "Langat Murni, Selangor",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "lestari",
    name: "Lestari, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "nilai",
    name: "Nilai, Negeri Sembilan",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "olak-lempit",
    name: "Olak Lempit, Selangor",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "petaling-jaya",
    name: "Petaling Jaya, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "puchong",
    name: "Puchong, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "puncak-jalil",
    name: "Puncak Jalil, Selangor",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "putra-heights",
    name: "Putra Heights, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA],
  },
  {
    id: "putrajaya",
    name: "Putrajaya",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "senawang",
    name: "Senawang, Negeri Sembilan",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "sepang",
    name: "Sepang, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "serdang",
    name: "Serdang, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "seremban",
    name: "Seremban, Negeri Sembilan",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "seri-kembangan",
    name: "Seri Kembangan, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "shah-alam",
    name: "Shah Alam, Selangor",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "subang-jaya",
    name: "Subang Jaya, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "teluk-panglima-garang",
    name: "Teluk Panglima Garang, Selangor",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "usj",
    name: "USJ, Selangor",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA],
  },
];

export const COVERAGE_AREA_FULL_NAMES: string[] = [...DELIVERY_AREAS]
  .sort((a, b) => a.name.localeCompare(b.name, "ms", { sensitivity: "base" }))
  .map((area) => area.name);

export const DEFAULT_DELIVERY_AREA = DELIVERY_AREAS[0];

export const DELIVERY_AGENTS: DeliveryAgent[] = DELIVERY_AREAS.flatMap((area) =>
  area.agents.map((agent) => ({
    id: `${area.id}__${agent.id}`,
    name: agent.name,
    area: area.name,
    phone: agent.phone,
  }))
);

export const DEFAULT_DELIVERY_AGENT: DeliveryAgent = DELIVERY_AGENTS[0];

const AGENT_LOOKUP: Record<string, AgentContact> = {
  husna: AGENT_CONTACTS.HUSNA,
  ahda: AGENT_CONTACTS.AHDA,
  nazihah: AGENT_CONTACTS.NAZIHAH,
  izyan: AGENT_CONTACTS.NAZIHAH,
  alia: AGENT_CONTACTS.ALIA,
};

export const CUSTOM_COVERAGE_AREAS_STORAGE_KEY = "fb_custom_coverage_areas";
export const COVERAGE_AREAS_UPDATED_EVENT = "fb_coverage_areas_updated";

export interface CustomCoverageAreaRecord {
  name: string;
  teams: string[];
}

export function sortAreaNamesAlphabetically(names: string[]): string[] {
  return [...names].sort((a, b) =>
    a.localeCompare(b, "ms", { sensitivity: "base" })
  );
}

export function sortDeliveryAreasAlphabetically<T extends { name: string }>(areas: T[]): T[] {
  return [...areas].sort((a, b) =>
    a.name.localeCompare(b.name, "ms", { sensitivity: "base" })
  );
}

function slugifyAreaId(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "custom-area"
  );
}

function normalizeCustomAreaList(rawList: unknown): CustomCoverageAreaRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const result: CustomCoverageAreaRecord[] = [];
  for (const item of rawList) {
    const name = String((item as any)?.name || "").trim();
    if (!name) continue;
    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const teams = Array.isArray((item as any)?.teams)
      ? (item as any).teams.map((t: unknown) => String(t || "").trim()).filter(Boolean)
      : [];
    result.push({ name, teams });
  }
  return sortDeliveryAreasAlphabetically(result);
}

export function loadCustomCoverageAreasFromStorage(): CustomCoverageAreaRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_COVERAGE_AREAS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeCustomAreaList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveCustomCoverageAreasToStorage(records: CustomCoverageAreaRecord[]): void {
  if (typeof window === "undefined") return;
  const normalized = normalizeCustomAreaList(records);
  try {
    window.localStorage.setItem(
      CUSTOM_COVERAGE_AREAS_STORAGE_KEY,
      JSON.stringify(normalized)
    );
    window.dispatchEvent(new CustomEvent(COVERAGE_AREAS_UPDATED_EVENT));
  } catch {}
}

export function buildDeliveryAreaFromCustom(record: CustomCoverageAreaRecord): DeliveryArea {
  const agents: AgentContact[] = [];
  const seenIds = new Set<string>();
  for (const rawTeam of record.teams) {
    const key = rawTeam.trim().toLowerCase();
    const contact = AGENT_LOOKUP[key];
    if (contact && !seenIds.has(contact.id)) {
      seenIds.add(contact.id);
      agents.push(contact);
    }
  }
  return {
    id: `custom-${slugifyAreaId(record.name)}`,
    name: record.name.trim(),
    agents: agents.length > 0 ? agents : [AGENT_CONTACTS.NAZIHAH],
  };
}

export function getCombinedSortedDeliveryAreas(
  customOverride?: CustomCoverageAreaRecord[]
): DeliveryArea[] {
  const customRecords = customOverride ?? loadCustomCoverageAreasFromStorage();
  const byLowerName = new Map<string, DeliveryArea>();

  for (const area of DELIVERY_AREAS) {
    byLowerName.set(area.name.trim().toLowerCase(), area);
  }

  for (const rec of customRecords) {
    const lower = rec.name.trim().toLowerCase();
    if (!lower) continue;
    if (!byLowerName.has(lower)) {
      byLowerName.set(lower, buildDeliveryAreaFromCustom(rec));
    }
  }

  return sortDeliveryAreasAlphabetically(Array.from(byLowerName.values()));
}

export async function syncCustomCoverageAreasFromServer(): Promise<CustomCoverageAreaRecord[]> {
  const localRecords = loadCustomCoverageAreasFromStorage();
  if (typeof fetch === "undefined") return localRecords;

  try {
    const res = await fetch(`/api/coverage-areas?_t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return localRecords;
    const data = await res.json();
    if (!data?.success || !Array.isArray(data.areas)) return localRecords;

    const serverRecords = normalizeCustomAreaList(data.areas);
    const mergedMap = new Map<string, CustomCoverageAreaRecord>();
    for (const item of serverRecords) {
      mergedMap.set(item.name.toLowerCase(), item);
    }
    for (const item of localRecords) {
      const key = item.name.toLowerCase();
      if (!mergedMap.has(key)) {
        mergedMap.set(key, item);
      }
    }
    const merged = sortDeliveryAreasAlphabetically(Array.from(mergedMap.values()));
    saveCustomCoverageAreasToStorage(merged);
    return merged;
  } catch {
    return localRecords;
  }
}

export async function persistCustomCoverageAreaToServer(
  record: CustomCoverageAreaRecord,
  authToken?: string
): Promise<void> {
  if (typeof fetch === "undefined") return;
  try {
    await fetch("/api/coverage-areas", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        name: record.name,
        teams: record.teams,
        ...(authToken ? { token: authToken } : {}),
      }),
    });
  } catch {}
}

export const MANAGEMENT_FALLBACK_PHONE = AGENT_CONTACTS.NAZIHAH.phone;

export function sanitizeWhatsAppDigits(rawPhone?: string | null): string {
  const digits = String(rawPhone || "").replace(/[^0-9]/g, "");
  if (!digits || digits === "60123456789" || digits.length < 9) {
    return MANAGEMENT_FALLBACK_PHONE;
  }
  if (digits.startsWith("0")) {
    return `6${digits}`;
  }
  if (!digits.startsWith("60")) {
    return `60${digits}`;
  }
  return digits;
}

export function resolveScheduleTeamAgents(
  teamName?: string,
  locations?: string,
  fallbackWhatsapp?: string
): AgentContact[] {
  const normalizedTeam = String(teamName || "").replace(/\bizyan\b/gi, "Nazihah");
  const lowerTeam = normalizedTeam.toLowerCase();
  const matched: AgentContact[] = [];
  const seenPhones = new Set<string>();

  const pushUnique = (contact: AgentContact) => {
    const cleanPhone = sanitizeWhatsAppDigits(contact.phone);
    if (!seenPhones.has(cleanPhone)) {
      seenPhones.add(cleanPhone);
      matched.push({
        id: contact.id,
        name: contact.name,
        phone: cleanPhone,
      });
    }
  };

  for (const key of ["nazihah", "ahda", "husna", "alia", "izyan"]) {
    if (lowerTeam.includes(key)) {
      pushUnique(AGENT_LOOKUP[key]);
    }
  }

  if (matched.length > 0) {
    return matched;
  }

  const lowerLoc = String(locations || "").toLowerCase();
  if (lowerLoc) {
    for (const area of getCombinedSortedDeliveryAreas()) {
      const areaCity = area.name.split(",")[0].trim().toLowerCase();
      if (areaCity && lowerLoc.includes(areaCity)) {
        for (const agent of area.agents) {
          pushUnique(agent);
        }
        break;
      }
    }
  }

  if (matched.length > 0) {
    return matched.slice(0, 2);
  }

  const fallbackDigits = sanitizeWhatsAppDigits(fallbackWhatsapp);
  const matchingContact = Object.values(AGENT_CONTACTS).find((a) => a.phone === fallbackDigits);
  return [
    matchingContact || {
      id: "pengurusan",
      name: "Pasukan FrozenBergerak",
      phone: fallbackDigits,
    },
  ];
}

