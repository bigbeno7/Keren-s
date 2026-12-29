export type CategoryId = "bags" | "shoes" | "jewelry" | "accessories" | "ready-to-wear";

export type ConditionId = "new" | "pristine" | "excellent" | "very-good" | "vintage";

export interface Category {
  id: CategoryId;
  he: string;
  en: string;
  descriptionHe: string;
  image: string;
}

export interface Condition {
  id: ConditionId;
  he: string;
  short: string;
  descriptionHe: string;
  /** 1–4 dots */
  grade: number;
}

export interface Designer {
  slug: string;
  name: string;
  originHe: string;
  founded: number;
  noteHe: string;
}

export interface Product {
  id: string;
  slug: string;
  designer: string; // designer slug
  nameHe: string;
  modelEn?: string;
  category: CategoryId;
  condition: ConditionId;
  /** Rental price per booking (one event), ILS */
  rentalPrice: number;
  /** Replacement value of the piece, ILS — context and damage policy only */
  price: number;
  estimatedRetail?: number; // ILS, for context only
  year: string;
  colorHe: string;
  materialHe: string;
  size?: string;
  measurementsHe?: string;
  includesHe: string[];
  conditionNotesHe: string;
  storyHe: string;
  images: string[];
  /** Live pieces: which of `images` Keren marked as a real photo of the piece (the rest are illustrations) */
  realImages?: string[];
  /** Live pieces: a short video of the piece (played muted under the photos) */
  video?: { src: string; poster: string; w: number; h: number };
  /** True for pieces Keren uploaded in the admin app (vs. sample inventory) */
  live?: boolean;
  /** Live pieces: date ranges [pickup, return] already reserved */
  held?: [string, string][];
  /** Live pieces: ids of the other pieces of the same outfit (suit/set) */
  setIds?: string[];
  /** Price for the whole outfit when all its pieces are rented together (0/absent = sum of pieces) */
  setPrice?: number;
  /** Live pieces: how many pieces the full set has (non-archived pieces, drafts included) */
  setSize?: number;
  /** Days since it joined the boutique — drives "new arrivals" sort */
  addedDaysAgo: number;
  featured?: boolean;
}
