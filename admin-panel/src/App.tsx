import React, { useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import {
  CheckCircle2,
  Droplets,
  LogOut,
  Package,
  RefreshCw,
  ShieldCheck,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import { auth, db } from "./firebase";

type Tab = "orders" | "dealers" | "services";

interface OrderItem {
  name: string;
  qty: number;
  price: number;
}

interface OrderDoc {
  id: string;
  orderId?: string;
  userName?: string;
  userEmail?: string;
  role?: string;
  items?: OrderItem[];
  totalAmount?: number;
  paymentId?: string;
  address?: string;
  status?: string;
  createdAt?: string;
}

interface UserDoc {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  companyName?: string;
  role?: string;
  dealerStatus?: "pending" | "approved" | "rejected";
  createdAt?: string;
}

interface ServiceDoc {
  id: string;
  customerName?: string;
  phone?: string;
  serviceType?: string;
  address?: string;
  preferredDate?: string;
  status?: string;
  notes?: string;
  createdAt?: string;
}

const ORDER_STATUSES = ["Placed", "Confirmed", "Shipped", "Delivered", "Cancelled"];
const SERVICE_STATUSES = ["Open", "Assigned", "In Progress", "Completed"];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [services, setServices] = useState<ServiceDoc[]>([]);
  const [lastSync, setLastSync] = useState<string>("");

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  // Real-time Firestore listeners (zero manual refresh needed)
  useEffect(() => {
    if (!user) return;

    const unsubOrders = onSnapshot(
      query(collection(db, "orders"), orderBy("createdAt", "desc")),
      (snap) => {
        setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderDoc, "id">) })));
        setLastSync(new Date().toLocaleTimeString());
      },
      (err) => console.error("Orders listener error:", err)
    );

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserDoc, "id">) })));
        setLastSync(new Date().toLocaleTimeString());
      },
      (err) => console.error("Users listener error:", err)
    );

    const unsubServices = onSnapshot(
      collection(db, "service_bookings"),
      (snap) => {
        setServices(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceDoc, "id">) })));
        setLastSync(new Date().toLocaleTimeString());
      },
      (err) => console.error("Services listener error:", err)
    );

    return () => {
      unsubOrders();
      unsubUsers();
      unsubServices();
    };
  }, [user]);

  const dealers = useMemo(() => users.filter((u) => u.role === "dealer"), [users]);
  const totalRevenue = useMemo(
    () => orders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0),
    [orders]
  );
  const pendingDealers = useMemo(
    () => dealers.filter((d) => d.dealerStatus === "pending").length,
    [dealers]
  );
  const openServices = useMemo(
    () => services.filter((s) => s.status !== "Completed").length,
    [services]
  );

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      setAuthError(err?.message || "Sign-in failed");
    }
  }

  async function updateOrderStatus(id: string, status: string) {
    await updateDoc(doc(db, "orders", id), { status });
  }

  async function updateDealerStatus(id: string, dealerStatus: "approved" | "rejected") {
    await updateDoc(doc(db, "users", id), { dealerStatus });
  }

  async function updateServiceStatus(id: string, status: string) {
    await updateDoc(doc(db, "service_bookings", id), { status });
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200">
        Loading AquaPure Admin...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl"
        >
          <div className="flex items-center gap-2 text-sky-400 mb-6">
            <Droplets className="w-7 h-7" />
            <div>
              <h1 className="text-xl font-bold text-white leading-tight">AquaPure Admin</h1>
              <p className="text-xs text-slate-400">Califnco Live Operations Panel</p>
            </div>
          </div>

          <label className="block text-xs text-slate-400 mb-1">Admin Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@califnco.com"
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white mb-4 focus:outline-none focus:border-sky-500"
          />

          <label className="block text-xs text-slate-400 mb-1">Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white mb-4 focus:outline-none focus:border-sky-500"
          />

          {authError && (
            <p className="text-xs text-rose-400 bg-rose-950/50 border border-rose-800 rounded-lg p-2 mb-4">
              {authError}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold rounded-lg py-2.5 text-sm transition cursor-pointer"
          >
            Sign In to Admin Panel
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Droplets className="w-6 h-6 text-sky-400" />
            <span className="font-bold text-lg tracking-tight">AquaPure Admin</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
              <RefreshCw className="w-3 h-3 animate-spin" />
              LIVE {lastSync && `• ${lastSync}`}
            </span>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <span className="hidden md:inline text-slate-400">{user.email}</span>
            <button
              onClick={() => signOut(auth)}
              className="flex items-center gap-1.5 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard icon={<Package className="w-5 h-5 text-sky-400" />} label="Total Orders" value={orders.length} />
          <KpiCard
            icon={<ShieldCheck className="w-5 h-5 text-emerald-400" />}
            label="Order Revenue"
            value={`₹${totalRevenue.toLocaleString("en-IN")}`}
          />
          <KpiCard icon={<Users className="w-5 h-5 text-amber-400" />} label="Pending Dealers" value={pendingDealers} />
          <KpiCard icon={<Wrench className="w-5 h-5 text-violet-400" />} label="Open Services" value={openServices} />
        </section>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-800 pb-3 overflow-x-auto">
          <TabButton active={tab === "orders"} onClick={() => setTab("orders")} icon={<Package className="w-4 h-4" />} label={`Orders (${orders.length})`} />
          <TabButton active={tab === "dealers"} onClick={() => setTab("dealers")} icon={<Users className="w-4 h-4" />} label={`Dealers (${dealers.length})`} />
          <TabButton active={tab === "services"} onClick={() => setTab("services")} icon={<Wrench className="w-4 h-4" />} label={`Service Desk (${services.length})`} />
        </div>

        {/* Orders Table */}
        {tab === "orders" && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-800/60 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Payment ID</th>
                    <th className="px-4 py-3">Address</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        Waiting for live orders from the mobile app...
                      </td>
                    </tr>
                  ) : (
                    orders.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3 font-mono text-sky-300">{order.orderId || order.id}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{order.userName || "—"}</div>
                          <div className="text-xs text-slate-400">{order.userEmail || ""}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-xs bg-slate-800 text-slate-200 capitalize">
                            {order.role || "customer"}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-300">
                          ₹{(Number(order.totalAmount) || 0).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-400">{order.paymentId || "—"}</td>
                        <td className="px-4 py-3 text-xs text-slate-300 max-w-xs truncate">{order.address || "—"}</td>
                        <td className="px-4 py-3">
                          <select
                            value={order.status || "Placed"}
                            onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Dealers Table */}
        {tab === "dealers" && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-800/60 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Dealer</th>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {dealers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No dealer registrations yet.
                      </td>
                    </tr>
                  ) : (
                    dealers.map((dealer) => (
                      <tr key={dealer.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{dealer.name || "—"}</div>
                          <div className="text-xs text-slate-400">{dealer.email || ""}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{dealer.companyName || "—"}</td>
                        <td className="px-4 py-3 text-slate-300">{dealer.phone || "—"}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs capitalize ${
                              dealer.dealerStatus === "approved"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : dealer.dealerStatus === "rejected"
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {dealer.dealerStatus || "pending"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            onClick={() => updateDealerStatus(dealer.id, "approved")}
                            className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-2.5 py-1.5 rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => updateDealerStatus(dealer.id, "rejected")}
                            className="inline-flex items-center gap-1 bg-rose-600 hover:bg-rose-500 text-white text-xs px-2.5 py-1.5 rounded-lg cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Service Desk Table */}
        {tab === "services" && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-800/60 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Service Type</th>
                    <th className="px-4 py-3">Address</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {services.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No service bookings yet.
                      </td>
                    </tr>
                  ) : (
                    services.map((srv) => (
                      <tr key={srv.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-medium text-white">{srv.customerName || "—"}</div>
                          <div className="text-xs text-slate-400">{srv.phone || ""}</div>
                        </td>
                        <td className="px-4 py-3 text-sky-300">{srv.serviceType || "—"}</td>
                        <td className="px-4 py-3 text-slate-300">{srv.address || "—"}</td>
                        <td className="px-4 py-3 text-slate-300">{srv.preferredDate || "—"}</td>
                        <td className="px-4 py-3 text-xs text-slate-400 max-w-xs truncate">{srv.notes || "—"}</td>
                        <td className="px-4 py-3">
                          <select
                            value={srv.status || "Open"}
                            onChange={(e) => updateServiceStatus(srv.id, e.target.value)}
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white"
                          >
                            {SERVICE_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function KpiCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
      <div className="p-2.5 bg-slate-800 rounded-lg">{icon}</div>
      <div>
        <div className="text-xs text-slate-400">{label}</div>
        <div className="text-xl font-bold text-white">{value}</div>
      </div>
    </div>
  );
}

function TabButton({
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
      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer transition ${
        active
          ? "bg-sky-500 text-slate-950"
          : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}