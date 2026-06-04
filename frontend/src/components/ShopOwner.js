import React, { useState, useEffect, useCallback, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

// Reusable combo input: pick from list OR type custom value
function ComboInput({ label, value, onChange, options }) {
  const [custom, setCustom] = useState(false);
  return (
    <div>
      <label style={labelSt}>{label}</label>
      <div style={{ display: "flex", gap: "8px" }}>
        {custom ? (
          <input
            type="text" value={value} onChange={(e) => onChange(e.target.value)}
            placeholder={`Type custom ${label.toLowerCase()}`}
            style={{ ...inputSt, flex: 1 }}
          />
        ) : (
          <select value={value} onChange={(e) => onChange(e.target.value)} style={{ ...inputSt, flex: 1, cursor: "pointer" }}>
            <option value="" style={{ background: "#1a1a2e" }}>— Select {label} —</option>
            {options.map((o) => <option key={o} value={o} style={{ background: "#1a1a2e" }}>{o}</option>)}
          </select>
        )}
        <button type="button" onClick={() => { setCustom((c) => !c); onChange(""); }} style={{
          padding: "11px 14px", borderRadius: "10px", whiteSpace: "nowrap",
          background: custom ? "rgba(255,255,255,0.1)" : "linear-gradient(135deg,#6c63ff,#4a42cc)",
          color: "white", border: "1px solid rgba(255,255,255,0.15)", cursor: "pointer", fontSize: "12px", fontWeight: "600",
        }}>
          {custom ? "← Pick" : "✏ Custom"}
        </button>
      </div>
    </div>
  );
}
function ImageInput({ label, value, onChange }) {
  const fileRef = useRef();
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res  = await fetch("/api/upload_image", { method: "POST", body: fd });
      const data = await res.json();
      if (data.url) onChange(data.url);
      else alert(data.error || "Upload failed");
    } catch { alert("Upload failed"); }
    finally { setUploading(false); }
  };

  return (
    <div>
      <label style={labelSt}>{label}</label>
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <input
          type="text" value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste image URL  or  upload →"
          style={{ ...inputSt, flex: 1 }}
        />
        <button type="button" onClick={() => fileRef.current.click()} style={{
          padding: "11px 14px", borderRadius: "10px", whiteSpace: "nowrap",
          background: "linear-gradient(135deg,#6c63ff,#4a42cc)",
          color: "white", border: "none", cursor: "pointer", fontSize: "13px", fontWeight: "600",
        }}>
          {uploading ? "Uploading…" : "📁 Upload"}
        </button>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleFile} />
      </div>
      {value && (
        <img src={value} alt="preview" style={{ width: "100%", height: "120px", objectFit: "cover", borderRadius: "10px", marginTop: "10px" }}
          onError={(e) => e.target.style.display = "none"} />
      )}
    </div>
  );
}

const STATUS_OPTIONS = ["Pending", "Preparing", "Ready", "Cancelled"];
const STATUS_COLORS  = {
  Pending:   { bg: "rgba(33,150,243,0.2)",  text: "#64b5f6", dot: "#2196f3" },
  Preparing: { bg: "rgba(255,152,0,0.2)",   text: "#ffb74d", dot: "#ff9800" },
  Ready:     { bg: "rgba(76,175,80,0.2)",   text: "#81c784", dot: "#4caf50" },
  Cancelled: { bg: "rgba(244,67,54,0.2)",   text: "#e57373", dot: "#f44336" },
};

export default function ShopOwner({ onLogout }) {
  const [activeTab, setActiveTab]     = useState("orders");
  const [shop, setShop]               = useState(null);
  const [shopForm, setShopForm]       = useState({ name: "", description: "", image: "", category: "" });
  const [hours, setHours]             = useState({ enabled: false, open: "09:00", close: "22:00" });
  const [menu, setMenu]               = useState([]);
  const [chartData, setChartData]     = useState([]);
  const [newItem, setNewItem] = useState({ name: "", price: "", image: "", complexity: 1, category: "Main Course" });
  const [orders, setOrders]           = useState([]);
  const [page, setPage]               = useState(1);
  const [totalPages, setTotalPages]   = useState(1);
  const [total, setTotal]             = useState(0);
  const [noShop, setNoShop]           = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingStatus, setPendingStatus] = useState({});
  const [toast, setToast]             = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteStart, setDeleteStart] = useState("");
  const [deleteEnd, setDeleteEnd]     = useState("");

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // load shop info
  useEffect(() => {
    fetch("/api/my_shop")
      .then((r) => r.json())
      .then((d) => {
        if (d.shop) {
          setShop(d.shop);
          setShopForm({ name: d.shop.name, description: d.shop.description || "", image: d.shop.image || "", category: d.shop.category || "" });
          setMenu(d.shop.menu || []);
          if (d.shop.hours) setHours(d.shop.hours);
        }
      });
    fetch("/api/my_revenue_chart").then((r) => r.json()).then((d) => setChartData(d.chart || []));
  }, []);

  const fetchOrders = useCallback(() => {
    fetch(`/api/my_orders?page=${page}`)
      .then((r) => r.json())
      .then((d) => {
        setOrders(d.orders || []);
        setTotalPages(d.total_pages || 1);
        setTotal(d.total || 0);
        setNoShop(d.no_shop || false);
      });
  }, [page]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const saveShop = async (e) => {
    e.preventDefault();
    const res  = await fetch("/api/my_shop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(shopForm) });
    const data = await res.json();
    if (data.success) { showToast("Shop saved!"); fetch("/api/my_shop").then((r) => r.json()).then((d) => d.shop && setShop(d.shop)); }
    else showToast(data.error || "Error", "error");
  };

  const saveMenu = async () => {
    const res  = await fetch("/api/my_shop/menu", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ menu }) });
    const data = await res.json();
    if (data.success) showToast("Menu saved!");
    else showToast(data.error || "Error", "error");
  };

  const saveHours = async () => {
    const res  = await fetch("/api/my_shop/hours", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hours }) });
    const data = await res.json();
    if (data.success) showToast("Opening hours saved!");
    else showToast(data.error || "Error", "error");
  };

  const toggleAvailability = async (itemName, current) => {
    const avail = { [itemName]: !current };
    await fetch("/api/my_shop/availability", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ availability: avail }) });
    setMenu((prev) => prev.map((i) => i.name === itemName ? { ...i, available: !current } : i));
  };

  const printReceipt = (order) => {
    const w = window.open("", "_blank");
    w.document.write(`
      <html><head><title>Receipt #${order.queue_number}</title>
      <style>body{font-family:monospace;padding:20px;max-width:300px;margin:0 auto}
      h2{text-align:center}hr{border:1px dashed #000}.row{display:flex;justify-content:space-between}
      .total{font-weight:bold;font-size:18px}.footer{text-align:center;margin-top:20px;font-size:12px}
      </style></head><body>
      <h2>${order.shop_name || shop?.name || "Receipt"}</h2>
      <p style="text-align:center">${order.timestamp}</p><hr>
      <p><b>Customer:</b> ${order.name}</p>
      <p><b>Queue #:</b> ${order.queue_number}</p><hr>
      ${(order.items || []).map((item) => `<div class="row"><span>${item}</span></div>`).join("")}
      <hr><div class="row total"><span>Total</span><span>₹${order.cost}</span></div>
      <div class="footer">Thank you! Come again 🙏</div>
      </body></html>`);
    w.document.close();
    w.print();
  };

  const addItem = () => {
    if (!newItem.name || !newItem.price) return;
    setMenu((prev) => [...prev, { ...newItem, price: parseFloat(newItem.price), complexity: parseInt(newItem.complexity) }]);
    setNewItem({ name: "", price: "", image: "", complexity: 1, category: "Main Course" });
  };

  const removeItem = (idx) => setMenu((prev) => prev.filter((_, i) => i !== idx));

  const saveStatus = async (order) => {
    const newStatus = pendingStatus[order.order_id] || order.status;
    const res  = await fetch("/api/update_status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id: order.order_id, action: "save", status: newStatus }) });
    const data = await res.json();
    showToast(data.message || "Updated");
    fetchOrders();
  };

  const deleteOrder = async (orderId) => {
    if (!window.confirm("Delete this order?")) return;
    await fetch("/api/update_status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id: orderId, action: "delete" }) });
    showToast("Deleted", "error");
    fetchOrders();
  };

  const deleteRange = async (e) => {
    e.preventDefault();
    const res  = await fetch("/api/delete_range", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ start: parseInt(deleteStart), end: parseInt(deleteEnd) }) });
    const data = await res.json();
    if (data.success) { showToast("Range deleted"); setShowDeleteModal(false); setDeleteStart(""); setDeleteEnd(""); fetchOrders(); }
    else showToast(data.error || "Invalid range", "error");
  };

  const countByStatus = (s) => orders.filter((o) => o.status === s).length;
  const revenue = orders.reduce((sum, o) => sum + (o.cost || 0), 0);
  const ratedOrders = orders.filter((o) => o.rating);
  const avgRating = ratedOrders.length ? (ratedOrders.reduce((s, o) => s + o.rating, 0) / ratedOrders.length).toFixed(1) : "—";

  const filteredOrders = searchQuery.trim()
    ? orders.filter((o) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          String(o.queue_number) === q ||
          o.name?.toLowerCase().includes(q) ||
          (o.items || []).some((i) => i.toLowerCase().includes(q))
        );
      })
    : orders;

  const tabs = [
    { id: "orders",   label: "📋 Orders" },
    { id: "chart",    label: "📊 Revenue" },
    { id: "shop",     label: "🏪 Shop Info" },
    { id: "menu",     label: "🍽 Menu" },
  ];

  return (
    <div style={{
      minHeight: "100vh",
      backgroundImage: "url('https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1920&q=80')",
      backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed",
    }}>
      <div style={{ position: "fixed", inset: 0, background: "rgba(5,5,20,0.82)", zIndex: 0 }} />

      {/* Toast */}
      {toast && (
        <div style={{ position: "fixed", top: "24px", right: "24px", zIndex: 9999, background: toast.type === "success" ? "rgba(76,175,80,0.95)" : "rgba(244,67,54,0.95)", color: "white", padding: "14px 22px", borderRadius: "12px", boxShadow: "0 8px 32px rgba(0,0,0,0.4)", fontWeight: "600", fontSize: "14px", backdropFilter: "blur(10px)" }}>
          {toast.type === "success" ? "✓" : "✕"} {toast.msg}
        </div>
      )}

      {/* Delete Modal */}
      {showDeleteModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", padding: "30px", width: "340px" }}>
            <h3 style={{ color: "white", marginBottom: "20px" }}>Delete Order Range</h3>
            <form onSubmit={deleteRange}>
              <div style={{ display: "flex", gap: "12px", marginBottom: "20px" }}>
                {[["From #", deleteStart, setDeleteStart], ["To #", deleteEnd, setDeleteEnd]].map(([lbl, val, set]) => (
                  <div key={lbl} style={{ flex: 1 }}>
                    <label style={labelSt}>{lbl}</label>
                    <input type="number" min="1" value={val} onChange={(e) => set(e.target.value)} required style={modalInput} />
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: "10px" }}>
                <button type="button" onClick={() => setShowDeleteModal(false)} style={{ flex: 1, padding: "10px", background: "rgba(255,255,255,0.08)", color: "white", border: "1px solid rgba(255,255,255,0.15)", borderRadius: "8px", cursor: "pointer" }}>Cancel</button>
                <button type="submit" style={{ flex: 1, padding: "10px", background: "linear-gradient(135deg,#f44336,#c62828)", color: "white", border: "none", borderRadius: "8px", cursor: "pointer", fontWeight: "bold" }}>Delete</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div style={{ position: "relative", zIndex: 1 }}>
        {/* Nav */}
        <nav style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 32px", background: "rgba(255,255,255,0.04)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ width: "38px", height: "38px", borderRadius: "12px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>🏪</div>
            <div>
              <div style={{ color: "white", fontWeight: "700", fontSize: "16px" }}>{shop?.name || "My Shop"}</div>
              <div style={{ color: "#888", fontSize: "11px" }}>Shop Owner Dashboard</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={() => setShowDeleteModal(true)} style={navBtn("#f44336")}>🗑 Delete Range</button>
            <button onClick={() => { window.location.href = "/api/download_excel"; }} style={navBtn("#6c63ff")}>📥 Export</button>
            <button onClick={onLogout} style={navBtn("rgba(255,255,255,0.1)")}>← Logout</button>
          </div>
        </nav>

        {/* Tab bar */}
        <div style={{ display: "flex", gap: "4px", padding: "16px 32px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
              padding: "10px 20px", borderRadius: "10px 10px 0 0", border: "none", cursor: "pointer", fontSize: "13px", fontWeight: "600",
              background: activeTab === t.id ? "rgba(255,255,255,0.08)" : "transparent",
              color: activeTab === t.id ? "white" : "#666",
              borderBottom: activeTab === t.id ? "2px solid #ff6347" : "2px solid transparent",
            }}>{t.label}</button>
          ))}
        </div>

        <div style={{ padding: "28px 32px" }}>

          {/* ── ORDERS TAB ── */}
          {activeTab === "orders" && (
            <>
              {noShop ? (
                /* No shop created yet */
                <div style={{ ...glassCard, textAlign: "center", padding: "60px 30px" }}>
                  <div style={{ fontSize: "56px", marginBottom: "16px" }}>🏪</div>
                  <h2 style={{ color: "white", fontSize: "22px", fontWeight: "700", marginBottom: "10px" }}>Set up your shop first</h2>
                  <p style={{ color: "#888", fontSize: "14px", marginBottom: "24px" }}>
                    You need to create your shop profile before you can receive orders.
                  </p>
                  <button onClick={() => setActiveTab("shop")} style={{
                    padding: "12px 32px", borderRadius: "12px", fontSize: "15px", fontWeight: "700",
                    background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white",
                    border: "none", cursor: "pointer", boxShadow: "0 6px 20px rgba(255,99,71,0.4)",
                  }}>
                    → Create My Shop
                  </button>
                </div>
              ) : (
                <>
              {/* Stats */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: "14px", marginBottom: "24px" }}>
                {[
                  { label: "Total", value: total,                     icon: "📋", color: "#6c63ff" },
                  { label: "Pending",   value: countByStatus("Pending"),   icon: "⏳", color: "#2196f3" },
                  { label: "Preparing", value: countByStatus("Preparing"), icon: "👨‍🍳", color: "#ff9800" },
                  { label: "Ready",     value: countByStatus("Ready"),     icon: "✅", color: "#4caf50" },
                  { label: "Revenue",   value: `₹${revenue.toFixed(0)}`,   icon: "💰", color: "#ff6347" },
                  { label: "Avg Rating", value: avgRating === "—" ? "—" : `${avgRating}★`, icon: "⭐", color: "#ffd700" },
                ].map((s) => (
                  <div key={s.label} style={{ background: "rgba(255,255,255,0.05)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "14px", padding: "18px", display: "flex", alignItems: "center", gap: "14px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "12px", background: s.color + "22", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>{s.icon}</div>
                    <div>
                      <div style={{ color: "#666", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px" }}>{s.label}</div>
                      <div style={{ color: "white", fontSize: "22px", fontWeight: "700" }}>{s.value}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Table */}
              <div style={{ background: "rgba(255,255,255,0.04)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "20px", overflow: "hidden" }}>
                {/* Search bar */}
                <div style={{ padding: "16px 20px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", gap: "10px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="🔍  Search by queue #, name or item..."
                    style={{ flex: 1, padding: "9px 14px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.07)", color: "white", fontSize: "13px", outline: "none" }}
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery("")} style={{ padding: "8px 14px", borderRadius: "8px", background: "rgba(255,255,255,0.08)", color: "#aaa", border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer", fontSize: "12px" }}>
                      Clear
                    </button>
                  )}
                  <span style={{ color: "#555", fontSize: "12px", whiteSpace: "nowrap" }}>
                    {searchQuery ? `${filteredOrders.length} result${filteredOrders.length !== 1 ? "s" : ""}` : `${total} total`}
                  </span>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: "rgba(255,255,255,0.03)" }}>
                        {["Queue#","Customer","Phone","Items","Cost","Status","Rating","Time","Actions"].map((h) => (
                          <th key={h} style={{ padding: "14px 16px", textAlign: "left", color: "#ff6347", fontSize: "11px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.8px", borderBottom: "1px solid rgba(255,255,255,0.05)", whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.length === 0 ? (
                        <tr><td colSpan={9} style={{ textAlign: "center", padding: "50px", color: "#555" }}>
                          <div style={{ fontSize: "36px" }}>📭</div>
                          {searchQuery ? `No orders matching "${searchQuery}"` : "No orders yet"}
                        </td></tr>
                      ) : filteredOrders.map((order, idx) => {
                        const sc = STATUS_COLORS[order.status] || STATUS_COLORS.Pending;
                        return (
                          <tr key={order.order_id} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", opacity: order.status === "Cancelled" ? 0.4 : 1, pointerEvents: order.status === "Cancelled" ? "none" : "auto" }}
                            onMouseEnter={(e) => { if (order.status !== "Cancelled") e.currentTarget.style.background = "rgba(255,255,255,0.03)"; }}
                            onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                            <td style={td}><span style={{ color: "#ff6347", fontWeight: "700", fontSize: "13px" }}>#{order.queue_number || (page-1)*7+idx+1}</span></td>
                            <td style={td}>
                              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: "700", fontSize: "13px" }}>{order.name?.[0]}</div>
                                <span style={{ color: order.status === "Cancelled" ? "#f44336" : "white", fontWeight: "600", fontSize: "13px" }}>{order.name}</span>
                              </div>
                            </td>
                            <td style={td}><span style={{ color: "#888", fontSize: "13px" }}>{order.phone || "—"}</span></td>
                            <td style={td}><span style={{ color: "#ccc", fontSize: "13px" }}>{(order.items||[]).join(", ")}</span></td>
                            <td style={td}><span style={{ color: "#a5d6a7", fontWeight: "600" }}>₹{order.cost}</span></td>
                            <td style={td}>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "4px 10px", borderRadius: "20px", fontSize: "12px", fontWeight: "600", background: sc.bg, color: sc.text }}>
                                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: sc.dot }} />{order.status}
                              </span>
                            </td>
                            <td style={td}><span style={{ color: "#555", fontSize: "11px" }}>{order.timestamp || "—"}</span></td>
                            <td style={td}>
                              {order.rating
                                ? <span style={{ color: "#ffd700" }}>{"★".repeat(order.rating)}</span>
                                : <span style={{ color: "#555" }}>—</span>}
                            </td>
                            <td style={td}>
                              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                                <select value={pendingStatus[order.order_id] ?? order.status} onChange={(e) => setPendingStatus((p) => ({ ...p, [order.order_id]: e.target.value }))}
                                  style={{ padding: "5px 8px", borderRadius: "7px", fontSize: "12px", background: "rgba(255,255,255,0.07)", color: "white", border: "1px solid rgba(255,255,255,0.12)", outline: "none" }}>
                                  {STATUS_OPTIONS.map((s) => <option key={s} value={s} style={{ background: "#1a1a2e" }}>{s}</option>)}
                                </select>
                                <button onClick={() => saveStatus(order)} style={{ padding: "5px 12px", borderRadius: "7px", fontSize: "12px", fontWeight: "600", background: "linear-gradient(135deg,#4caf50,#388e3c)", color: "white", border: "none", cursor: "pointer" }}>Save</button>
                                <button onClick={() => deleteOrder(order.order_id)} style={{ padding: "5px 9px", borderRadius: "7px", fontSize: "12px", background: "rgba(244,67,54,0.15)", color: "#ef9a9a", border: "1px solid rgba(244,67,54,0.3)", cursor: "pointer" }}>✕</button>
                                <button onClick={() => printReceipt(order)} style={{ padding: "5px 9px", borderRadius: "7px", fontSize: "12px", background: "rgba(108,99,255,0.15)", color: "#b39ddb", border: "1px solid rgba(108,99,255,0.3)", cursor: "pointer" }}>🖨</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {/* Pagination */}
                <div style={{ padding: "14px 20px", borderTop: "1px solid rgba(255,255,255,0.06)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ color: "#555", fontSize: "13px" }}>Page {page} of {totalPages}</span>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button onClick={() => setPage((p) => Math.max(1,p-1))} disabled={page===1} style={{ ...pageBtn, opacity: page===1?0.3:1 }}>← Prev</button>
                    {Array.from({length:totalPages},(_,i)=>i+1).map((p)=>(
                      <button key={p} onClick={()=>setPage(p)} style={{ ...pageBtn, background: p===page?"linear-gradient(135deg,#ff6347,#ff9800)":"rgba(255,255,255,0.06)", color: p===page?"white":"#888", fontWeight: p===page?"700":"400" }}>{p}</button>
                    ))}
                    <button onClick={() => setPage((p) => Math.min(totalPages,p+1))} disabled={page===totalPages} style={{ ...pageBtn, opacity: page===totalPages?0.3:1 }}>Next →</button>
                  </div>
                </div>
              </div>
                </>
              )}
            </>
          )}

          {/* ── REVENUE CHART TAB ── */}
          {activeTab === "chart" && (
            <div style={{ maxWidth: "800px" }}>
              <div style={glassCard}>
                <h3 style={{ color: "white", marginBottom: "20px", fontSize: "16px" }}>Last 7 Days Revenue</h3>
                {chartData.length === 0 ? (
                  <div style={{ textAlign: "center", color: "#555", padding: "40px" }}>No data yet</div>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="date" tick={{ fill: "#666", fontSize: 11 }} tickFormatter={(d) => d.slice(5)} />
                      <YAxis tick={{ fill: "#666", fontSize: 11 }} />
                      <Tooltip contentStyle={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white" }} formatter={(v) => [`₹${v}`, "Revenue"]} />
                      <Bar dataKey="revenue" fill="url(#grad)" radius={[6,6,0,0]} />
                      <defs>
                        <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ff6347" />
                          <stop offset="100%" stopColor="#ff9800" />
                        </linearGradient>
                      </defs>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div style={glassCard}>
                <h3 style={{ color: "white", marginBottom: "16px", fontSize: "16px" }}>Last 7 Days Orders</h3>
                {chartData.length > 0 && (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="date" tick={{ fill: "#666", fontSize: 11 }} tickFormatter={(d) => d.slice(5)} />
                      <YAxis tick={{ fill: "#666", fontSize: 11 }} allowDecimals={false} />
                      <Tooltip contentStyle={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white" }} formatter={(v) => [v, "Orders"]} />
                      <Bar dataKey="orders" fill="#6c63ff" radius={[6,6,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          )}

          {/* ── SHOP INFO TAB ── */}
          {activeTab === "shop" && (
            <div style={{ maxWidth: "600px" }}>
              <div style={glassCard}>
                <h3 style={{ color: "white", marginBottom: "20px", fontSize: "18px" }}>Shop Details</h3>
                <form onSubmit={saveShop}>
                  {[
                    ["Shop Name", "name", "text", "e.g. Spice Garden"],
                    ["Description", "description", "text", "Short description of your shop"],
                  ].map(([lbl, key, type, ph]) => (
                    <div key={key}>
                      <label style={labelSt}>{lbl}</label>
                      <input type={type} value={shopForm[key]} onChange={(e) => setShopForm((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={ph} style={inputSt} />
                    </div>
                  ))}
                  <ComboInput
                    label="Category"
                    value={shopForm.category}
                    onChange={(v) => setShopForm((p) => ({ ...p, category: v }))}
                    options={["South Indian","North Indian","Fast Food","Chinese","Biryani","Bakery","Juice & Beverages","Seafood","Vegan","Multi-Cuisine"]}
                  />
                  <ImageInput
                    label="Cover Image"
                    value={shopForm.image}
                    onChange={(url) => setShopForm((p) => ({ ...p, image: url }))}
                  />
                  <button type="submit" style={submitBtn}>Save Shop Info</button>
                </form>
              </div>

              {/* Opening Hours */}
              <div style={glassCard}>
                <h3 style={{ color: "white", marginBottom: "18px", fontSize: "16px" }}>⏰ Opening Hours</h3>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
                  <label style={{ color: "#aaa", fontSize: "13px" }}>Enable opening hours</label>
                  <div onClick={() => setHours((h) => ({ ...h, enabled: !h.enabled }))} style={{ width: "44px", height: "24px", borderRadius: "12px", background: hours.enabled ? "linear-gradient(135deg,#ff6347,#ff9800)" : "rgba(255,255,255,0.1)", cursor: "pointer", position: "relative", transition: "background 0.2s" }}>
                    <div style={{ position: "absolute", top: "3px", left: hours.enabled ? "23px" : "3px", width: "18px", height: "18px", borderRadius: "50%", background: "white", transition: "left 0.2s" }} />
                  </div>
                </div>
                {hours.enabled && (
                  <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                    {[["Open", "open"], ["Close", "close"]].map(([lbl, key]) => (
                      <div key={key} style={{ flex: 1, minWidth: "120px" }}>
                        <label style={labelSt}>{lbl} Time</label>
                        <input type="time" value={hours[key]} onChange={(e) => setHours((h) => ({ ...h, [key]: e.target.value }))} style={{ ...inputSt, colorScheme: "dark" }} />
                      </div>
                    ))}
                  </div>
                )}
                <button onClick={saveHours} style={{ ...submitBtn, marginTop: "16px" }}>Save Hours</button>
              </div>
            </div>
          )}

          {/* ── MENU TAB ── */}
          {activeTab === "menu" && (
            <div style={{ maxWidth: "700px" }}>
              {/* Add item form */}
              <div style={glassCard}>
                <h3 style={{ color: "white", marginBottom: "18px", fontSize: "16px" }}>Add Menu Item</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  {[["Item Name","name","text"],["Price (₹)","price","number"]].map(([lbl,key,type])=>(
                    <div key={key}>
                      <label style={labelSt}>{lbl}</label>
                      <input type={type} value={newItem[key]} onChange={(e)=>setNewItem((p)=>({...p,[key]:e.target.value}))} placeholder={lbl} style={inputSt} />
                    </div>
                  ))}
                  <div style={{ gridColumn: "1/-1" }}>
                    <ImageInput
                      label="Item Image"
                      value={newItem.image}
                      onChange={(url) => setNewItem((p) => ({ ...p, image: url }))}
                    />
                  </div>
                  <div>
                    <ComboInput
                      label="Category"
                      value={newItem.category}
                      onChange={(v) => setNewItem((p) => ({ ...p, category: v }))}
                      options={["Breakfast","Lunch","Dinner","Fast Food","Snacks","Beverages","Desserts","Main Course","Starters","Specials","Biryani","Soups","Salads","Breads","Rice"]}
                    />
                  </div>
                  <div>
                    <label style={labelSt}>Complexity (1-3)</label>
                    <select value={newItem.complexity} onChange={(e)=>setNewItem((p)=>({...p,complexity:e.target.value}))} style={{...inputSt,cursor:"pointer"}}>
                      <option value={1} style={{background:"#1a1a2e"}}>1 — Simple</option>
                      <option value={2} style={{background:"#1a1a2e"}}>2 — Medium</option>
                      <option value={3} style={{background:"#1a1a2e"}}>3 — Complex</option>
                    </select>
                  </div>
                </div>
                <button onClick={addItem} style={{ ...submitBtn, marginTop: "16px" }}>+ Add Item</button>
              </div>

              {/* Current menu */}
              {menu.length > 0 && (
                <div style={glassCard}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                    <h3 style={{ color: "white", fontSize: "16px", margin: 0 }}>Menu Items ({menu.length})</h3>
                    <button onClick={saveMenu} style={{ padding: "8px 20px", borderRadius: "8px", background: "linear-gradient(135deg,#4caf50,#388e3c)", color: "white", border: "none", cursor: "pointer", fontWeight: "600", fontSize: "13px" }}>💾 Save Menu</button>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {menu.map((item, idx) => (
                      <div key={idx} style={{ display: "flex", alignItems: "center", gap: "14px", background: "rgba(255,255,255,0.04)", borderRadius: "12px", padding: "12px 16px", border: "1px solid rgba(255,255,255,0.06)" }}>
                        {item.image && <img src={item.image} alt={item.name} style={{ width: "48px", height: "48px", borderRadius: "8px", objectFit: "cover" }} onError={(e)=>e.target.style.display="none"} />}
                        <div style={{ flex: 1 }}>
                          <div style={{ color: "white", fontWeight: "600", fontSize: "14px" }}>{item.name}</div>
                          <div style={{ color: "#888", fontSize: "12px" }}>₹{item.price} · {item.category || "Uncategorised"} · Complexity: {item.complexity}</div>
                        </div>
                        {/* availability toggle */}
                        <div onClick={() => toggleAvailability(item.name, item.available !== false)} style={{ width: "40px", height: "22px", borderRadius: "11px", background: item.available !== false ? "linear-gradient(135deg,#4caf50,#388e3c)" : "rgba(244,67,54,0.4)", cursor: "pointer", position: "relative", transition: "background 0.2s", flexShrink: 0 }}>
                          <div style={{ position: "absolute", top: "3px", left: item.available !== false ? "21px" : "3px", width: "16px", height: "16px", borderRadius: "50%", background: "white", transition: "left 0.2s" }} />
                        </div>                        <button onClick={() => removeItem(idx)} style={{ padding: "5px 10px", borderRadius: "7px", background: "rgba(244,67,54,0.15)", color: "#ef9a9a", border: "1px solid rgba(244,67,54,0.3)", cursor: "pointer", fontSize: "12px" }}>Remove</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

const td        = { padding: "13px 16px", verticalAlign: "middle" };
const labelSt   = { display: "block", color: "#888", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "6px", marginTop: "14px" };
const inputSt   = { width: "100%", padding: "11px 14px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.07)", color: "white", fontSize: "14px", outline: "none", boxSizing: "border-box" };
const submitBtn = { width: "100%", padding: "12px", marginTop: "8px", borderRadius: "10px", border: "none", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", fontWeight: "700", fontSize: "14px", cursor: "pointer" };
const glassCard = { background: "rgba(255,255,255,0.05)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "20px", padding: "24px", marginBottom: "20px" };
const navBtn    = (bg) => ({ padding: "8px 16px", borderRadius: "10px", fontSize: "13px", fontWeight: "600", background: bg, color: "white", border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" });
const pageBtn   = { padding: "6px 12px", borderRadius: "8px", fontSize: "13px", background: "rgba(255,255,255,0.06)", color: "#888", border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" };
const modalInput = { width: "100%", padding: "10px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.07)", color: "white", border: "1px solid rgba(255,255,255,0.12)", outline: "none", fontSize: "14px", boxSizing: "border-box" };
