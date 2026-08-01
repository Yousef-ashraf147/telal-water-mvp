"use client";

import { useId, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { MAX_CASES_PER_ITEM, type Locale } from "@/app/lib/catalog";

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function normalizeIntegerDigits(value: string) {
  return [...value].map((character) => {
    const arabicIndex = ARABIC_DIGITS.indexOf(character);
    if (arabicIndex >= 0) return String(arabicIndex);
    const easternIndex = EASTERN_ARABIC_DIGITS.indexOf(character);
    return easternIndex >= 0 ? String(easternIndex) : character;
  }).join("");
}

/**
 * Shared quantity control for product cards and detail pages. A text input with numeric inputMode
 * is intentional: number inputs accept `e`, signs and decimals in several browsers.
 */
export function AddToCartControl({
  locale,
  onAdd,
  disabled = false,
  buttonClassName = "add-button",
  className = "",
}: {
  locale: Locale;
  onAdd: (quantity: number) => boolean;
  disabled?: boolean;
  buttonClassName?: string;
  className?: string;
}) {
  const isArabic = locale === "ar";
  const errorId = useId();
  const [value, setValue] = useState("1");
  const [error, setError] = useState("");
  const copy = isArabic
    ? {
        label: "عدد الكراتين",
        unit: "كرتون",
        add: "أضف للسلة",
        required: "اكتب عدد الكراتين.",
        invalid: "استخدم أرقامًا صحيحة فقط من ١ إلى ٩٩٩.",
        limit: "لا يمكن أن يتجاوز إجمالي هذا المنتج ٩٩٩ كرتون.",
      }
    : {
        label: "Number of cases",
        unit: "cases",
        add: "Add to cart",
        required: "Enter the number of cases.",
        invalid: "Use whole numbers only, from 1 to 999.",
        limit: "The total for this product cannot exceed 999 cases.",
      };

  function acceptValue(nextRawValue: string) {
    const nextValue = normalizeIntegerDigits(nextRawValue);
    if (!/^\d{0,3}$/.test(nextValue)) {
      setError(copy.invalid);
      return;
    }
    setValue(nextValue);
    setError("");
  }

  function addQuantity() {
    if (!value) {
      setError(copy.required);
      return;
    }
    const quantity = Number(value);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CASES_PER_ITEM) {
      setError(copy.invalid);
      return;
    }
    if (!onAdd(quantity)) {
      setError(copy.limit);
      return;
    }
    setValue(String(quantity));
    setError("");
  }

  return (
    <div className={`add-to-cart-control ${className}`.trim()}>
      <label className="add-quantity-field">
        <span>{copy.label}</span>
        <span className={`quantity-input-shell${error ? " is-invalid" : ""}`}>
          {/* Quantities are always read left-to-right, including inside the Arabic storefront. */}
          <input
            type="text"
            dir="ltr"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            value={value}
            maxLength={3}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onBeforeInput={(event) => {
              const inputEvent = event.nativeEvent as InputEvent;
              if (inputEvent.data && !/^[0-9٠-٩۰-۹]+$/.test(inputEvent.data)) {
                event.preventDefault();
                setError(copy.invalid);
              }
            }}
            onChange={(event) => acceptValue(event.target.value)}
            onPaste={(event) => {
              const pasted = normalizeIntegerDigits(event.clipboardData.getData("text").trim());
              if (!/^\d{1,3}$/.test(pasted) || Number(pasted) < 1) {
                event.preventDefault();
                setError(copy.invalid);
              }
            }}
            onBlur={() => {
              if (!value || Number(value) < 1) setValue("1");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addQuantity();
              }
            }}
          />
          <small>{copy.unit}</small>
        </span>
      </label>
      <button type="button" className={buttonClassName} onClick={addQuantity} disabled={disabled}>
        <ShoppingBag size={18} /> {copy.add}
      </button>
      {error && <p id={errorId} className="quantity-input-error" role="alert">{error}</p>}
    </div>
  );
}
