"use client";
import { Order } from "@/app/types/Orders";

/** أدوات مشتركة لصفحات الطلبيات (كانت مُصدَّرة من page.tsx — Next.js لا يسمح بذلك عند البناء) */

export function getDistanceKm(
  lat1: number,
  lat2: number,
  lon1: number,
  lon2: number,
) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = R * c;
  const distanceM = distanceKm * 1000;
  return distanceM.toFixed(0) + " m ";
}

export const handleOpenGoogleMaps = (order: Order) => {
  const originLat = order.restaurantId.postionsEtabliss.coordinates[1];
  const originLng = order.restaurantId.postionsEtabliss.coordinates[0];
  const destLat = order.postionsClient.coordinates[1];
  const destLng = order.postionsClient.coordinates[0];

  const navigationLink = `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${destLat},${destLng}&travelmode=driving`;
  window.open(navigationLink, "_blank");
};

interface DiscountRowProps {
  label: string;
  value: number;
  currency: string;
}

export function DiscountRow({ label, value, currency }: DiscountRowProps) {
  if (!value || value == 0) return null;
  return (
    <div className="flex justify-between">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-sm text-green-700">
        {value} {currency}
      </p>
    </div>
  );
}
