export type DriverStatus = 'sent' | 'completed' | 'disabled' | 'rejected' | 'deleted';

export type DriverData =  {
  _id: string;
  firstName: string;
  lastName: string;
  Model: string;
  color: { name: string; code: string };
  phoneNumber: string;
  status: DriverStatus; 
  totalOrders: number;
  ville: string;
  online: boolean;
  createdAt: string;
  document:[];
  pay:string;
  balance:number
  isAccountActive:boolean,
  notificationsToken:string,
  postionsDriver: DriverPosition
  last_active_at:Date
  typeVehicle?: string
  numberVehicle?: string
  disabledReason?: string | null
  isBanned?: boolean
  bannedUntil?: string | null
  panneCount?: number
}

export interface DriverPosition {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}