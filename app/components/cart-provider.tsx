"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  CustomerCategory,
  DELIVERY_FEE,
  findVariantInProducts,
  MINIMUM_CASES,
  type Product,
} from "@/app/lib/catalog";

type StoredCartItem = { sku: string; quantity: number };

type CartContextValue = {
  category: CustomerCategory | null;
  items: StoredCartItem[];
  totalCases: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  minimumMet: boolean;
  isCartOpen: boolean;
  products: Product[];
  getVariant: (sku: string) => ReturnType<typeof findVariantInProducts>;
  setCartOpen: (open: boolean) => void;
  setCategory: (category: CustomerCategory) => "changed" | "conflict";
  clearAndSetCategory: (category: CustomerCategory) => void;
  addItem: (sku: string) => boolean;
  updateQuantity: (sku: string, quantity: number) => void;
  removeItem: (sku: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "telal-water-cart-v1";

export function CartProvider({
  children,
  products,
}: {
  children: React.ReactNode;
  products: Product[];
}) {
  const [category, setCategoryState] = useState<CustomerCategory | null>(null);
  const [items, setItems] = useState<StoredCartItem[]>([]);
  const [isCartOpen, setCartOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Restore only device-local cart state. Orders are always persisted server-side.
  useEffect(() => {
    let restoredCategory: CustomerCategory | null = null;
    let restoredItems: StoredCartItem[] = [];
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as {
          category?: CustomerCategory;
          items?: StoredCartItem[];
        };
        if (["home", "mosque", "restaurant", "hotel"].includes(parsed.category ?? "")) {
          restoredCategory = parsed.category ?? null;
        }
        if (Array.isArray(parsed.items)) {
          restoredItems = parsed.items.filter(
            (item) =>
              findVariantInProducts(products, item.sku) &&
              Number.isInteger(item.quantity) &&
              item.quantity > 0,
          );
        }
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }

    // Defer hydration to a browser task so the first client render matches the server output.
    const hydrationTask = window.setTimeout(() => {
      setCategoryState(restoredCategory);
      setItems(restoredItems);
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(hydrationTask);
  }, [products]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ category, items }));
  }, [category, items, hydrated]);

  const totalCases = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const subtotal = useMemo(() => {
    if (!category) return 0;
    return items.reduce((sum, item) => {
      const entry = findVariantInProducts(products, item.sku);
      return sum + (entry?.variant.prices[category] ?? 0) * item.quantity;
    }, 0);
  }, [category, items, products]);

  const getVariant = useCallback(
    (sku: string) => findVariantInProducts(products, sku),
    [products],
  );

  const setCategory = useCallback(
    (nextCategory: CustomerCategory) => {
      if (items.length > 0 && category && category !== nextCategory) return "conflict" as const;
      setCategoryState(nextCategory);
      return "changed" as const;
    },
    [category, items.length],
  );

  const clearAndSetCategory = useCallback((nextCategory: CustomerCategory) => {
    setItems([]);
    setCategoryState(nextCategory);
  }, []);

  const addItem = useCallback(
    (sku: string) => {
      if (!category || !getVariant(sku)) return false;
      setItems((current) => {
        const existing = current.find((item) => item.sku === sku);
        if (existing) {
          return current.map((item) =>
            item.sku === sku ? { ...item, quantity: item.quantity + 1 } : item,
          );
        }
        return [...current, { sku, quantity: 1 }];
      });
      setCartOpen(true);
      return true;
    },
    [category, getVariant],
  );

  const updateQuantity = useCallback((sku: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((current) => current.filter((item) => item.sku !== sku));
      return;
    }
    setItems((current) =>
      current.map((item) => (item.sku === sku ? { ...item, quantity } : item)),
    );
  }, []);

  const removeItem = useCallback((sku: string) => {
    setItems((current) => current.filter((item) => item.sku !== sku));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setCategoryState(null);
    setCartOpen(false);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      category,
      items,
      products,
      getVariant,
      totalCases,
      subtotal,
      deliveryFee: DELIVERY_FEE,
      total: subtotal + DELIVERY_FEE,
      minimumMet: totalCases >= MINIMUM_CASES,
      isCartOpen,
      setCartOpen,
      setCategory,
      clearAndSetCategory,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    }),
    [
      category,
      items,
      products,
      getVariant,
      totalCases,
      subtotal,
      isCartOpen,
      setCategory,
      clearAndSetCategory,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
