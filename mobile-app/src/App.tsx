import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import L from "leaflet";
import emailjs from "@emailjs/browser";
import {
  CheckCircle2,
  Droplets,
  Home,
  LogOut,
  MapPin,
  Minus,
  Moon,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Sun,
  Trash2,
  User as UserIcon,
  Wrench,
  X,
  ZoomIn,
} from "lucide-react";
import { auth, db } from "./firebase";

// Optional live keys (leave defaults to test flow immediately, swap in real test keys before recording)
const RAZORPAY_KEY_ID = "rzp_test_REPLACE_ME";
const EMAILJS_SERVICE_ID = "YOUR_SERVICE_ID";
const EMAILJS_TEMPLATE_ID = "YOUR_TEMPLATE_ID";
const EMAILJS_PUBLIC_KEY = "YOUR_PUBLIC_KEY";

type Role = "customer" | "dealer" | "admin";
type NavTab = "catalog" | "cart" | "orders" | "service" | "profile";

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  retailPrice: number;
  wholesalePrice: number;
  moq: number;
  stock: number;
  warranty: string;
  rating: number;
  description: string;
  imageUrl: string;
  specs?: Record<string, string>;
}

interface UserProfile {
  name: string;
  email: string;
  phone: string;
  companyName?: string;
  role: Role;
  dealerStatus?: "pending" | "approved" | "rejected";
}

interface CartItem {
  product: Product;
  qty: number;
}

interface OrderDoc {
  id: string;
  orderId: string;
  totalAmount: number;
  status: string;
  paymentId: string;
  address: string;
  createdAt: string;
  items: { name: string; qty: number; price: number }[];
}

const CATEGORIES = ["All", "Purifiers", "Dispensers", "Pumps", "Filters", "Spares"];

declare global {
  interface Window {
    Razorpay?: any;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Auth form
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [signupRole, setSignupRole] = useState<"customer" | "dealer">("customer");
  const [authError, setAuthError] = useState("");

  // App state
  const [tab, setTab] = useState<NavTab>("catalog");
  const [products, setProducts] = useState<Product[]>([]);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [address, setAddress] = useState("Saidapet, Chennai, Tamil Nadu");
  const [coords, setCoords] = useState<[number, number]>([13.0213, 80.2231]);
  const [checkingOut, setCheckingOut] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<OrderDoc | null>(null);

  const [orders, setOrders] = useState<OrderDoc[]>([]);

  // Service booking
  const [srvType, setSrvType] = useState("RO Filter Replacement");
  const [srvDate, setSrvDate] = useState("2026-12-21");
  const [srvNotes, setSrvNotes] = useState("");
  const [srvSuccess, setSrvSuccess] = useState(false);

  const isApprovedDealer = profile?.role === "dealer" && profile?.dealerStatus === "approved";

  // Auth listener
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  // Real-time profile listener (instant dealer approval sync!)
  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    return onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      }
    });
  }, [user]);

  // Live products listener (52 items)
  useEffect(() => {
    return onSnapshot(collection(db, "products"), (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, "id">),
      }));
      list.sort((a, b) => a.sku.localeCompare(b.sku));
      setProducts(list);
    });
  }, []);

  // Live user orders listener
  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    const q = query(collection(db, "orders"), where("userId", "==", user.uid));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderDoc, "id">),
      }));
      list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      setOrders(list);
    });
  }, [user]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = category === "All" || p.category === category;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, category, search]);

  function unitPrice(p: Product) {
    return isApprovedDealer ? p.wholesalePrice : p.retailPrice;
  }

  function addToCart(product: Product) {
    const minQty = isApprovedDealer ? product.moq || 1 : 1;
    setCart((prev) => {
      const found = prev.find((i) => i.product.id === product.id);
      if (found) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { product, qty: minQty }];
    });
    setSelectedProduct(null);
  }

  function updateQty(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.product.id !== id) return i;
          const minQty = isApprovedDealer ? i.product.moq || 1 : 1;
          const next = i.qty + delta;
          return next < minQty ? null : { ...i, qty: next };
        })
        .filter(Boolean) as CartItem[]
    );
  }

  function removeItem(id: string) {
    setCart((prev) => prev.filter((i) => i.product.id !== id));
  }

  const cartTotal = useMemo(
    () => cart.reduce((sum, i) => sum + unitPrice(i.product) * i.qty, 0),
    [cart, isApprovedDealer]
  );

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    try {
      if (authMode === "login") {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const newProfile: UserProfile = {
          name: name.trim() || "AquaPure User",
          email: email.trim(),
          phone: phone.trim(),
          companyName: signupRole === "dealer" ? companyName.trim() : "",
          role: signupRole,
          dealerStatus: signupRole === "dealer" ? "pending" : "approved",
        };
        await setDoc(doc(db, "users", cred.user.uid), {
          ...newProfile,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      setAuthError(err?.message || "Authentication failed");
    }
  }

  async function finalizeOrder(paymentId: string) {
    if (!user) return;
    const orderId = `AQP-${Date.now().toString().slice(-6)}`;
    const items = cart.map((i) => ({
      name: i.product.name,
      qty: i.qty,
      price: unitPrice(i.product),
    }));
    const payload = {
      orderId,
      userId: user.uid,
      userName: profile?.name || user.email || "Customer",
      userEmail: user.email || "",
      role: profile?.role || "customer",
      items,
      totalAmount: cartTotal,
      paymentId,
      address: `${address} (${coords[0].toFixed(4)}, ${coords[1].toFixed(4)})`,
      status: "Placed",
      createdAt: new Date().toISOString(),
    };

    const ref = await addDoc(collection(db, "orders"), payload);

    // Optional EmailJS notification (safe no-op until real keys are entered)
    if (!EMAILJS_SERVICE_ID.startsWith("YOUR_")) {
      try {
        await emailjs.send(
          EMAILJS_SERVICE_ID,
          EMAILJS_TEMPLATE_ID,
          {
            to_email: user.email,
            to_name: payload.userName,
            order_id: orderId,
            amount: `₹${cartTotal.toLocaleString("en-IN")}`,
            address: payload.address,
          },
          EMAILJS_PUBLIC_KEY
        );
      } catch (err) {
        console.warn("EmailJS skipped:", err);
      }
    }

    setOrderSuccess({ id: ref.id, ...payload });
    setCart([]);
    setCheckingOut(false);
  }

  function handleCheckout() {
    if (cart.length === 0 || !user) return;
    setCheckingOut(true);

    // Live Razorpay Test Checkout when key is configured
    if (window.Razorpay && !RAZORPAY_KEY_ID.includes("REPLACE_ME")) {
      const rzp = new window.Razorpay({
        key: RAZORPAY_KEY_ID,
        amount: cartTotal * 100,
        currency: "INR",
        name: "AquaPure by Califnco",
        description: `${cart.length} item(s)`,
        prefill: {
          name: profile?.name || "",
          email: user.email || "",
          contact: profile?.phone || "9876543210",
        },
        theme: { color: "#0ea5e9" },
        handler: (res: { razorpay_payment_id: string }) => {
          finalizeOrder(res.razorpay_payment_id);
        },
        modal: {
          ondismiss: () => setCheckingOut(false),
        },
      });
      rzp.open();
      return;
    }

    // Fallback demo test payment if Razorpay test key isn't pasted yet
    setTimeout(() => {
      finalizeOrder(`pay_test_${Date.now().toString().slice(-8)}`);
    }, 600);
  }

  async function handleBookService(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    await addDoc(collection(db, "service_bookings"), {
      userId: user.uid,
      customerName: profile?.name || user.email || "Customer",
      phone: profile?.phone || "—",
      serviceType: srvType,
      address,
      preferredDate: srvDate,
      status: "Open",
      notes: srvNotes,
      createdAt: new Date().toISOString(),
    });
    setSrvNotes("");
    setSrvSuccess(true);
    setTimeout(() => setSrvSuccess(false), 4000);
  }

  const bg = darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900";
  const card = darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200";
  const muted = darkMode ? "text-slate-400" : "text-slate-500";
  const inputCls = darkMode
    ? "bg-slate-950 border-slate-700 text-white"
    : "bg-slate-50 border-slate-300 text-slate-900";

  if (!authReady) {
    return <div className={`min-h-screen flex items-center justify-center ${bg}`}>Loading AquaPure...</div>;
  }

  if (!user) {
    return (
      <div className={`min-h-screen flex items-center justify-center px-4 py-8 ${bg}`}>
        <form onSubmit={handleAuth} className={`w-full max-w-sm border rounded-2xl p-6 shadow-xl ${card}`}>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2 text-sky-500">
              <Droplets className="w-7 h-7" />
              <div>
                <h1 className="text-xl font-bold leading-tight">AquaPure</h1>
                <p className={`text-xs ${muted}`}>Water Purifiers & Wholesale</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className={`p-2 rounded-lg border ${card}`}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-800/30 mb-4 text-xs font-medium">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`py-1.5 rounded-md ${authMode === "login" ? "bg-sky-500 text-slate-950" : muted}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("register")}
              className={`py-1.5 rounded-md ${authMode === "register" ? "bg-sky-500 text-slate-950" : muted}`}
            >
              Create Account
            </button>
          </div>

          {authMode === "register" && (
            <>
              <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                <button
                  type="button"
                  onClick={() => setSignupRole("customer")}
                  className={`py-2 rounded-lg border font-medium ${
                    signupRole === "customer" ? "border-sky-500 bg-sky-500/15 text-sky-400" : card
                  }`}
                >
                  Customer
                </button>
                <button
                  type="button"
                  onClick={() => setSignupRole("dealer")}
                  className={`py-2 rounded-lg border font-medium ${
                    signupRole === "dealer" ? "border-amber-500 bg-amber-500/15 text-amber-400" : card
                  }`}
                >
                  Dealer (Wholesale)
                </button>
              </div>

              <input
                required
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm mb-3 ${inputCls}`}
              />
              <input
                required
                placeholder="Phone (+91...)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-sm mb-3 ${inputCls}`}
              />
              {signupRole === "dealer" && (
                <input
                  required
                  placeholder="Business / Company Name"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm mb-3 ${inputCls}`}
                />
              )}
            </>
          )}

          <input
            type="email"
            required
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`w-full rounded-lg border px-3 py-2 text-sm mb-3 ${inputCls}`}
          />
          <input
            type="password"
            required
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`w-full rounded-lg border px-3 py-2 text-sm mb-4 ${inputCls}`}
          />

          {authError && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2 mb-3">
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-lg py-2.5 text-sm"
          >
            {authMode === "login" ? "Sign In" : "Register"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`min-h-screen pb-20 ${bg}`}>
      {/* Top Bar */}
      <header className={`sticky top-0 z-20 border-b backdrop-blur px-4 h-14 flex items-center justify-between ${card}`}>
        <div className="flex items-center gap-2">
          <Droplets className="w-5 h-5 text-sky-500" />
          <span className="font-bold tracking-tight">AquaPure</span>
          {isApprovedDealer && (
            <span className="text-[10px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded-full">
              WHOLESALE
            </span>
          )}
        </div>
        <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-lg">
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Pending Dealer Banner */}
        {profile?.role === "dealer" && profile?.dealerStatus === "pending" && (
          <div className="text-xs bg-amber-500/15 border border-amber-500/40 text-amber-300 rounded-xl p-3">
            Your Dealer account is <strong>pending admin approval</strong>. Retail prices are shown until approved.
          </div>
        )}

        {/* Order Success Modal Card */}
        {orderSuccess && (
          <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-4 space-y-1">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold">
              <CheckCircle2 className="w-5 h-5" /> Order Placed!
            </div>
            <p className="text-xs">
              Order ID: <span className="font-mono font-bold">{orderSuccess.orderId}</span>
            </p>
            <p className="text-xs">Payment ID: <span className="font-mono">{orderSuccess.paymentId}</span></p>
            <p className="text-xs">Total: ₹{orderSuccess.totalAmount.toLocaleString("en-IN")}</p>
            <button
              onClick={() => {
                setOrderSuccess(null);
                setTab("orders");
              }}
              className="mt-2 text-xs text-emerald-300 underline"
            >
              View in Order History
            </button>
          </div>
        )}

        {/* CATALOG */}
        {tab === "catalog" && (
          <>
            <div className="relative">
              <Search className={`w-4 h-4 absolute left-3 top-2.5 ${muted}`} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 52+ purifiers, pumps, filters..."
                className={`w-full rounded-xl border pl-9 pr-3 py-2 text-sm ${inputCls}`}
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                    category === c ? "bg-sky-500 text-slate-950" : `${card} border`
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedProduct(p)}
                  className={`border rounded-xl overflow-hidden flex flex-col cursor-pointer ${card}`}
                >
                  <img src={p.imageUrl} alt={p.name} className="w-full h-28 object-cover" />
                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className={`text-[10px] uppercase tracking-wider ${muted}`}>{p.category}</p>
                      <h3 className="text-xs font-semibold line-clamp-2">{p.name}</h3>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-sm font-bold text-sky-400">
                          ₹{unitPrice(p).toLocaleString("en-IN")}
                        </span>
                        {isApprovedDealer && (
                          <span className={`text-[10px] line-through ${muted}`}>
                            ₹{p.retailPrice.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                      {isApprovedDealer && (
                        <p className="text-[10px] text-amber-400">MOQ: {p.moq} units</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* CART + MAP + RAZORPAY */}
        {tab === "cart" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Your Cart</h2>
            {cart.length === 0 ? (
              <div className={`border rounded-xl p-8 text-center text-sm ${card} ${muted}`}>
                Your cart is empty. Browse the catalog to add products.
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  {cart.map(({ product, qty }) => (
                    <div key={product.id} className={`border rounded-xl p-3 flex items-center gap-3 ${card}`}>
                      <img src={product.imageUrl} alt={product.name} className="w-14 h-14 rounded-lg object-cover" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{product.name}</p>
                        <p className="text-xs text-sky-400 font-bold">
                          ₹{unitPrice(product).toLocaleString("en-IN")} × {qty}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => updateQty(product.id, -1)} className="p-1 rounded border border-slate-700">
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs">{qty}</span>
                        <button onClick={() => updateQty(product.id, 1)} className="p-1 rounded border border-slate-700">
                          <Plus className="w-3 h-3" />
                        </button>
                        <button onClick={() => removeItem(product.id)} className="p-1 text-rose-400 ml-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* OpenStreetMap Delivery Picker */}
                <div className={`border rounded-xl p-3 space-y-2 ${card}`}>
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <MapPin className="w-4 h-4 text-sky-400" /> Pin Delivery Address (OpenStreetMap)
                  </div>
                  <MapPicker coords={coords} onPick={setCoords} />
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street / landmark / pincode"
                    className={`w-full rounded-lg border px-3 py-2 text-xs ${inputCls}`}
                  />
                  <p className={`text-[10px] ${muted}`}>
                    Selected GPS: {coords[0].toFixed(4)}, {coords[1].toFixed(4)}
                  </p>
                </div>

                <div className={`border rounded-xl p-4 space-y-3 ${card}`}>
                  <div className="flex justify-between text-sm font-bold">
                    <span>Total Payable</span>
                    <span className="text-emerald-400">₹{cartTotal.toLocaleString("en-IN")}</span>
                  </div>
                  <button
                    disabled={checkingOut}
                    onClick={handleCheckout}
                    className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-xl py-3 text-sm disabled:opacity-60"
                  >
                    {checkingOut ? "Processing Payment..." : "Pay with Razorpay (Test Mode)"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ORDERS */}
        {tab === "orders" && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold">Order History</h2>
            {orders.length === 0 ? (
              <div className={`border rounded-xl p-8 text-center text-sm ${card} ${muted}`}>
                No orders yet.
              </div>
            ) : (
              orders.map((o) => (
                <div key={o.id} className={`border rounded-xl p-3.5 space-y-1.5 ${card}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-sky-400 font-bold">{o.orderId}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                      {o.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold">₹{o.totalAmount.toLocaleString("en-IN")}</p>
                  <p className={`text-[11px] ${muted}`}>{o.address}</p>
                  <p className={`text-[10px] font-mono ${muted}`}>Payment: {o.paymentId}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* SERVICE BOOKING */}
        {tab === "service" && (
          <form onSubmit={handleBookService} className={`border rounded-xl p-4 space-y-3 ${card}`}>
            <h2 className="text-lg font-bold">Book RO Service</h2>
            <select
              value={srvType}
              onChange={(e) => setSrvType(e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${inputCls}`}
            >
              <option>RO Filter Replacement</option>
              <option>New Installation</option>
              <option>Leakage / Pump Repair</option>
              <option>Annual Maintenance (AMC)</option>
            </select>
            <input
              type="date"
              required
              value={srvDate}
              onChange={(e) => setSrvDate(e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${inputCls}`}
            />
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Service Address"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${inputCls}`}
            />
            <textarea
              rows={3}
              value={srvNotes}
              onChange={(e) => setSrvNotes(e.target.value)}
              placeholder="Describe issue or preferred time..."
              className={`w-full rounded-lg border px-3 py-2 text-sm ${inputCls}`}
            />
            {srvSuccess && (
              <p className="text-xs text-emerald-400">Service request submitted! Visible live in Admin Desk.</p>
            )}
            <button type="submit" className="w-full bg-sky-500 text-slate-950 font-semibold rounded-lg py-2.5 text-sm">
              Submit Service Request
            </button>
          </form>
        )}

        {/* PROFILE */}
        {tab === "profile" && (
          <div className={`border rounded-xl p-5 space-y-4 ${card}`}>
            <div>
              <h2 className="text-lg font-bold">{profile?.name || "AquaPure User"}</h2>
              <p className={`text-xs ${muted}`}>{user.email}</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-400 capitalize">
                Role: {profile?.role || "customer"}
              </span>
              {profile?.role === "dealer" && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-400 capitalize">
                  Status: {profile.dealerStatus || "pending"}
                </span>
              )}
            </div>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`w-full border rounded-lg py-2.5 text-sm flex items-center justify-center gap-2 ${card}`}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              Switch to {darkMode ? "Light" : "Dark"} Mode
            </button>
            <button
              onClick={() => signOut(auth)}
              className="w-full bg-rose-600/90 hover:bg-rose-500 text-white font-semibold rounded-lg py-2.5 text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        )}
      </main>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-40 bg-black/70 flex items-end sm:items-center justify-center p-4">
          <div className={`w-full max-w-md border rounded-2xl overflow-hidden ${card}`}>
            <div className="relative">
              <img src={selectedProduct.imageUrl} alt={selectedProduct.name} className="w-full h-52 object-cover" />
              <button
                onClick={() => setSelectedProduct(null)}
                className="absolute top-3 right-3 bg-black/60 text-white p-1.5 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoomedImg(selectedProduct.imageUrl)}
                className="absolute bottom-3 right-3 bg-black/60 text-white px-2.5 py-1 rounded-full text-xs flex items-center gap-1"
              >
                <ZoomIn className="w-3.5 h-3.5" /> Zoom
              </button>
            </div>
            <div className="p-4 space-y-2">
              <p className={`text-xs uppercase ${muted}`}>{selectedProduct.brand} • {selectedProduct.category}</p>
              <h3 className="font-bold text-base">{selectedProduct.name}</h3>
              <p className={`text-xs ${muted}`}>{selectedProduct.description}</p>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-xl font-bold text-sky-400">
                  ₹{unitPrice(selectedProduct).toLocaleString("en-IN")}
                </span>
                {isApprovedDealer && (
                  <span className={`text-xs line-through ${muted}`}>
                    ₹{selectedProduct.retailPrice.toLocaleString("en-IN")}
                  </span>
                )}
              </div>
              <button
                onClick={() => addToCart(selectedProduct)}
                className="w-full mt-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-xl py-2.5 text-sm"
              >
                {isApprovedDealer ? `Add Bulk (${selectedProduct.moq} min)` : "Add to Cart"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Image Zoom */}
      {zoomedImg && (
        <div
          onClick={() => setZoomedImg(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <img src={zoomedImg} alt="Zoomed product" className="max-h-[85vh] max-w-full rounded-xl" />
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className={`fixed bottom-0 inset-x-0 border-t h-16 grid grid-cols-5 z-30 ${card}`}>
        <NavBtn active={tab === "catalog"} onClick={() => setTab("catalog")} icon={<Home className="w-5 h-5" />} label="Shop" />
        <NavBtn active={tab === "cart"} onClick={() => setTab("cart")} icon={<ShoppingCart className="w-5 h-5" />} label={`Cart (${cart.length})`} />
        <NavBtn active={tab === "orders"} onClick={() => setTab("orders")} icon={<Package className="w-5 h-5" />} label="Orders" />
        <NavBtn active={tab === "service"} onClick={() => setTab("service")} icon={<Wrench className="w-5 h-5" />} label="Service" />
        <NavBtn active={tab === "profile"} onClick={() => setTab("profile")} icon={<UserIcon className="w-5 h-5" />} label="Profile" />
      </nav>
    </div>
  );
}

function NavBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${
        active ? "text-sky-400 font-semibold" : "text-slate-400"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function MapPicker({
  coords,
  onPick,
}: {
  coords: [number, number];
  onPick: (c: [number, number]) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView(coords, 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
    }).addTo(map);
    const marker = L.circleMarker(coords, { radius: 8, color: "#0284c7", fillOpacity: 0.9 }).addTo(map);
    map.on("click", (e: L.LeafletMouseEvent) => {
      const next: [number, number] = [e.latlng.lat, e.latlng.lng];
      marker.setLatLng(next);
      onPick(next);
    });
    mapRef.current = map;
    markerRef.current = marker;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  return <div ref={containerRef} className="w-full h-44 rounded-lg overflow-hidden z-0" />;
}