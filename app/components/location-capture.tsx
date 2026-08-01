"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, LocateFixed, MapPinned, RefreshCw } from "lucide-react";
import type { Coordinates } from "@/app/lib/customer-account";
import type { Locale } from "@/app/lib/catalog";

export function LocationCapture({
  locale,
  value,
  onChange,
  required = true,
  showMapPreview = false,
}: {
  locale: Locale;
  value: Coordinates | null;
  onChange: (coordinates: Coordinates | null) => void;
  required?: boolean;
  showMapPreview?: boolean;
}) {
  const isArabic = locale === "ar";
  const [state, setState] = useState<"idle" | "locating" | "error">("idle");
  const [error, setError] = useState("");
  const locationUrl = value
    ? `https://www.google.com/maps?q=${value.latitude},${value.longitude}`
    : "";
  const locationEmbedUrl = value
    ? `https://www.google.com/maps?q=${value.latitude},${value.longitude}&z=16&output=embed`
    : "";

  function capture() {
    setError("");
    if (!navigator.geolocation) {
      setState("error");
      setError(isArabic ? "هذا المتصفح لا يدعم تحديد الموقع." : "This browser cannot capture your location.");
      return;
    }
    setState("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange({
          latitude: Number(coords.latitude.toFixed(6)),
          longitude: Number(coords.longitude.toFixed(6)),
        });
        setState("idle");
      },
      (geolocationError) => {
        setState("error");
        setError(
          geolocationError.code === geolocationError.PERMISSION_DENIED
            ? isArabic
              ? "اسمح للموقع بالوصول إلى موقعك من إعدادات المتصفح ثم حاول مجددًا."
              : "Allow location access in your browser settings, then try again."
            : isArabic
              ? "تعذر تحديد موقعك بدقة. انتقل لمكان مفتوح وحاول مجددًا."
              : "We could not capture an accurate location. Move to an open area and retry.",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60_000 },
    );
  }

  return (
    <div className={`location-capture-panel${value && showMapPreview ? " has-map-preview" : ""}`}>
      <div className={`location-capture${value ? " has-location" : ""}`}>
        <div className="location-capture-icon">
          {value ? <CheckCircle2 size={24} /> : <MapPinned size={24} />}
        </div>
        <div className="location-capture-copy">
          <strong>
            {value
              ? isArabic
                ? "تم تثبيت موقع التوصيل"
                : "Delivery location captured"
              : isArabic
                ? "ثبّت موقع التوصيل"
                : "Capture delivery location"}
          </strong>
          <small>
            {value
              ? isArabic
                ? showMapPreview
                  ? "راجع موقع التوصيل المحدد على الخريطة أدناه."
                  : "الموقع محفوظ كإحداثيات دقيقة ويمكن فتحه على الخريطة."
                : showMapPreview
                  ? "Review the selected delivery location on the map below."
                  : "Saved as precise coordinates and ready to open in Maps."
              : isArabic
                ? "سنستخدم موقع جهازك؛ لا تحتاج لنسخ أو كتابة أي رابط."
                : "We use your device location—there is no map link to copy or type."}
          </small>
          {required && !value && (
            <span className="location-required">{isArabic ? "مطلوب لإتمام الطلب" : "Required to continue"}</span>
          )}
          {error && <span className="location-error" role="alert">{error}</span>}
        </div>
        <div className="location-capture-actions">
          <button type="button" onClick={capture} disabled={state === "locating"}>
            {state === "locating" ? <RefreshCw className="spin" size={17} /> : <LocateFixed size={17} />}
            {state === "locating"
              ? isArabic ? "جارٍ التحديد…" : "Locating…"
              : value
                ? isArabic ? "تحديث الموقع" : "Update"
                : isArabic ? "استخدم موقعي الآن" : "Use my location"}
          </button>
          {value && (
            <a href={locationUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={15} />
              {isArabic ? "فتح الخريطة" : "Open map"}
            </a>
          )}
        </div>
      </div>
      {value && showMapPreview && (
        <section className="location-map-preview" aria-label={isArabic ? "معاينة موقع التوصيل" : "Delivery location preview"}>
          <div className="location-map-heading">
            <span><MapPinned size={18} /></span>
            <div>
              <strong>{isArabic ? "موقع التوصيل المحدد" : "Selected delivery location"}</strong>
              <small>{isArabic ? "تأكد أن العلامة في المكان الصحيح قبل إتمام الطلب." : "Make sure the pin is in the correct place before placing your order."}</small>
            </div>
          </div>
          <div className="location-map-frame">
            <iframe
              src={locationEmbedUrl}
              title={isArabic ? "خريطة موقع التوصيل" : "Delivery location map"}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </section>
      )}
    </div>
  );
}
