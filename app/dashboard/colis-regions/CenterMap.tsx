"use client";

import { useEffect, useRef } from "react";
import { APIProvider, Map, Marker, useMap, type MapMouseEvent } from "@vis.gl/react-google-maps";

/*
 * اختيار مركز منطقة الطرود على الخريطة: نقرة على الخريطة أو سحب الدبوس،
 * مع دائرة التغطية (نصف القطر) — نفس مكتبة خريطة المتاجر (app/store/components/StoreMap.tsx).
 */

type LatLng = { lat: number; lng: number };

/** دائرة التغطية (لا يوجد مكوّن Circle جاهز في @vis.gl) */
function CoverageCircle({ center, radiusKm }: { center: LatLng; radiusKm: number }) {
  const map = useMap();
  const circle = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;
    circle.current = new google.maps.Circle({
      map,
      strokeColor: "#FF0000",
      strokeOpacity: 0.8,
      strokeWeight: 2,
      fillColor: "#FF0000",
      fillOpacity: 0.08,
      clickable: false,
    });
    return () => circle.current?.setMap(null);
  }, [map]);

  useEffect(() => {
    circle.current?.setCenter(center);
    circle.current?.setRadius(Math.max(0, radiusKm) * 1000);
  }, [center, radiusKm]);

  return null;
}

/** تقريب الخريطة على الدائرة عند تغيّر المدينة أو نصف القطر (لا عند كل سحب للدبوس) */
function FitToCircle({ center, radiusKm, fitKey }: { center: LatLng; radiusKm: number; fitKey: string }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const c = new google.maps.Circle({ center, radius: Math.max(1, radiusKm) * 1000 });
    const b = c.getBounds();
    if (b) map.fitBounds(b, 24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

export default function CenterMap({
  center,
  radiusKm,
  fitKey,
  onChange,
}: {
  center: LatLng | null;
  radiusKm: number;
  /** يتغير عند اختيار مدينة أخرى أو تعديل نصف القطر → إعادة التقريب */
  fitKey: string;
  onChange: (c: LatLng) => void;
}) {
  const fallback = { lat: 36.75, lng: 3.06 }; // الجزائر العاصمة إن لم يُحدد مركز بعد
  const pos = center ?? fallback;
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  if (!key) {
    return <div className="h-full flex items-center justify-center text-sm text-gray-400">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</div>;
  }

  const pick = (e: MapMouseEvent) => {
    const ll = e.detail.latLng;
    if (ll) onChange({ lat: round(ll.lat), lng: round(ll.lng) });
  };

  return (
    <APIProvider apiKey={key}>
      <Map
        style={{ width: "100%", height: "100%" }}
        defaultCenter={pos}
        defaultZoom={11}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        clickableIcons={false}
        onClick={pick}
      >
        {center && (
          <>
            <Marker
              position={center}
              draggable
              onDragEnd={(e) => {
                const ll = e.latLng;
                if (ll) onChange({ lat: round(ll.lat()), lng: round(ll.lng()) });
              }}
            />
            <CoverageCircle center={center} radiusKm={radiusKm} />
            <FitToCircle center={center} radiusKm={radiusKm} fitKey={fitKey} />
          </>
        )}
      </Map>
    </APIProvider>
  );
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;
