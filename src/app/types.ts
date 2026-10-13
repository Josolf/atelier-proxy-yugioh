import type { Rendered } from "../render";

export type Settings = {
  gap: number;
  marks: boolean;
  stripLines: boolean;
  dpi: number;
  bleed: number;
  bleedStyle: "edge" | "black";
  trimHints: boolean;
  duplex: boolean;
  flip: "long" | "short";
  backOffsetX: number;
  backOffsetY: number;
  mark: string;
};
export type Picture = { signature: string; result?: Rendered; error?: string };
export type CatalogStatus = {
  state: string;
  total: number;
  french: number;
  updatedAt: string | null;
  warnings: string[];
  error: string;
};
