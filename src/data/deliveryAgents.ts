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
    name: "Alam Damai",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "alam-idaman",
    name: "Alam Idaman",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bandar-baru-salak-tinggi",
    name: "Bandar Baru Salak Tinggi",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bandar-saujana-putra",
    name: "Bandar Saujana Putra",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bandar-seri-putra",
    name: "Bandar Seri Putra",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "bandar-tun-hussein-onn",
    name: "Bandar Tun Hussein Onn",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bangi",
    name: "Bangi",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "banting",
    name: "Banting",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "bukit-jelutong",
    name: "Bukit Jelutong",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "bukit-mahkota",
    name: "Bukit Mahkota",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "cheras",
    name: "Cheras",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "cyberjaya",
    name: "Cyberjaya",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "denai-alam",
    name: "Denai Alam",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "dengkil",
    name: "Dengkil",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "jenderam",
    name: "Jenderam",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "kajang",
    name: "Kajang",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "klang",
    name: "Klang",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.AHDA],
  },
  {
    id: "kota-warisan",
    name: "Kota Warisan",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "kuala-lumpur",
    name: "Kuala Lumpur",
    agents: [AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "langat-murni",
    name: "Langat Murni",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "lestari",
    name: "Lestari",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "nilai",
    name: "Nilai",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "olak-lempit",
    name: "Olak Lempit",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "puchong",
    name: "Puchong",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "puncak-jalil",
    name: "Puncak Jalil",
    agents: [AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "putra-heights",
    name: "Putra Heights",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA],
  },
  {
    id: "putrajaya",
    name: "Putrajaya",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "salak",
    name: "Salak",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "senawang",
    name: "Senawang",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "sepang",
    name: "Sepang",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.ALIA],
  },
  {
    id: "serdang",
    name: "Serdang",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "seremban",
    name: "Seremban",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "seri-kembangan",
    name: "Seri Kembangan",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA, AGENT_CONTACTS.NAZIHAH],
  },
  {
    id: "shah-alam",
    name: "Shah Alam",
    agents: [AGENT_CONTACTS.AHDA, AGENT_CONTACTS.ALIA],
  },
  {
    id: "teluk-panglima-garang",
    name: "Teluk Panglima Garang",
    agents: [AGENT_CONTACTS.AHDA],
  },
  {
    id: "usj",
    name: "USJ",
    agents: [AGENT_CONTACTS.NAZIHAH, AGENT_CONTACTS.AHDA, AGENT_CONTACTS.HUSNA],
  },
];

export const COVERAGE_AREA_FULL_NAMES: string[] = DELIVERY_AREAS.map((area) => area.name);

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
