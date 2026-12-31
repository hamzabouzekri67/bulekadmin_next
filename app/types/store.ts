export interface DocumentItem {
  iv: string;
  encryptedData: string;
}

export interface Workday {
  _id: string;
  day: number;
  time: string;
  totime: string;
}

export interface GeoPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface StoreData {
  _id: string;
  /** instant | scheduled (مبرمج برك، مثلاً من الدار) | both */
  orderMode?: "instant" | "scheduled" | "both";
  clientId: string;
  name: string;
  namefamilly: string;
  nameEtabliss: string;
  pays: string;
  ville: string;
  phoneNumber: string;
  image?: string;
  status: string;
  typeAccount: string;
  typeEtabliss: string;
  isOpen: boolean;
  /** غلق مؤقت: يتحل وحدو في هاد الوقت (ISO). null/غائب = بلا */
  closedUntil?: string | null;
  isAppManagingOrders: boolean;
  feeDeliveryPrcent?: number;
  feedriver?: number;
  limitDelivery?: number;
  location?: GeoPoint;
  postionsEtabliss?: GeoPoint;
  workdays?: Workday[];
  temp_workdays?: Workday[];
  weightedRating?: number;
  avrgRating?: number;
  numRatings?: number;
  compeletedOrderCount?: number;
  document?: DocumentItem[];
  tag?: Array<string | { id: string; name: string }>;
  catgId?: string | null;
  category?: {
    id: string;
    name: string;
    name_ar: string;
    color: string;
    icons: string;
  } | null;
  event?: boolean;
  course?: boolean;
  isMonthly?: boolean;
  time?: string;
  timeP?: string | null;
  timeZone?: string;
  amountValue?: number;
  cin?: string | null;
  message?: string | null;
  numberofId?: string;
  createdAt?: string;
  updatedAt?: string;
  notificationsToken?: string;
  isFeatured: boolean;
  campaignStart?: string;
  campaignEnd?: string;
  secondaryPhones:string[]
  taxPercent?: number | null;
  sponsored?: StoreSponsored | null;
  __v?: number;
}

/** ADS: محل مميز في التطبيق */
export interface StoreSponsored {
  active: boolean;
  rank: number;
  startAt?: string | null;
  endAt?: string | null;
}
