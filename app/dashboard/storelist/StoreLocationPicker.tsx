"use client";

import { useState } from "react";
import { APIProvider, Map, Marker, type MapMouseEvent } from "@vis.gl/react-google-maps";

/**
 * تعديل موقع المحل (postionsEtabliss) في نافذة تعديل المحل — الخريطة تُحمَّل عند النقر فقط.
 * النقر على الخريطة أو سحب الدبوس يحدد النقطة؛ location يُنسخ تلقائياً في الخادم.
 */
type LL = { lat: number; lng: number };
const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

export default function StoreLocationPicker({
  value,
  onChange,
  fallbackCenter,
}: {
  value: LL | null;
  onChange: (v: LL) => void;
  fallbackCenter?: LL | null;
}) {
  const [open, setOpen] = useState(false);
  const center = value ?? fallbackCenter ?? { lat: 36.75, lng: 3.06 };
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-widest text-gray-700 mb-2">موقع المحل على الخريطة</label>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`w-full border-2 border-dashed px-3 py-3 text-sm font-bold ${value ? "border-green-600 text-green-700 bg-green-50" : "border-red-500 text-red-600 bg-red-50"}`}
        >
          {value ? `✅ ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)} — تعديل الموقع` : "⚠️ لا موقع — حدّد موقع المحل"}
        </button>
      ) : (
        <div className="relative h-72 border border-gray-300">
          {KEY ? (
            <APIProvider apiKey={KEY}>
              <Map
                defaultCenter={center}
                defaultZoom={value ? 17 : 13}
                gestureHandling="greedy"
                disableDefaultUI
                onClick={(e: MapMouseEvent) => {
                  const l = e.detail.latLng;
                  if (l) onChange({ lat: l.lat, lng: l.lng });
                }}
              >
                {value && (
                  <Marker
                    position={value}
                    draggable
                    onDragEnd={(e) => e.latLng && onChange({ lat: e.latLng.lat(), lng: e.latLng.lng() })}
                  />
                )}
              </Map>
            </APIProvider>
          ) : (
            <div className="h-full grid place-items-center text-xs text-gray-500">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</div>
          )}
          <div className="absolute bottom-2 inset-x-2 text-center text-xs font-bold bg-white/90 py-1">
            {value ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)} — اسحب الدبوس للتعديل` : "انقر على مكان المحل"}
          </div>
          <button type="button" onClick={() => setOpen(false)} className="absolute top-2 end-2 bg-white px-3 py-1 text-xs font-bold shadow">
            إغلاق الخريطة
          </button>
        </div>
      )}
    </div>
  );
}
