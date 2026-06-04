import React, { useState, useEffect, useCallback } from "react";

const STATUS_COLORS = {
  Pending:   { bg: "rgba(33,150,243,0.2)",  text: "#64b5f6" },
  Preparing: { bg: "rgba(255,152,0,0.2)",   text: "#ffb74d" },
  Ready:     { bg: "rgba(76,175,80,0.2)",   text: "#81c784" },
  Cancelled: { bg: "rgba(244,67,54,0.2)",   text: "#e57373" },
};

export default function SuperAdmin({ onLogout }) {
  const [tab, setTab]       = useState("overview");
  const [stats, setStats]   = useState({});
  const [shops, setShops]   = useState([]);
  const [orders, setOrders] = useState([]);
  const [page, setPage]     = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal]   = useState(0);
  const [toast, setToast]   = useState(null);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    fetch("/api/admin/stats").then((r) => r.json()).then((d) => setStats(d));
    fetch("/api/admin/shops").then((r) => r.json()).then((d) => setShops(d.shops || []));
  }, []);

  const fetchOrders = useCallback(() => {
    fetch(`/api/admin/all_orders?page=${page}`)
      .then((r) => r.json())
      .then((d) => { setOrders(d.orders || []); setTotalPages(d.total_pages || 1); setTotal(d.total || 0); });
  }, [page]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const deleteShop = async (shopId, shopName) => {
    if (!window.confirm(`Delete shop "${shopName}" and all its orders?`)) return;
    const res  = await fetch("/api/admin/delete_shop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shop_id: shopId }) });
    const data = await res.json();
    if (data.success) { showToast("Shop deleted"); setShops((p) => p.filter((s) => s.shop_id !== shopId)); }
  };

  const toggleSuspend = async (username, suspended) => {
    const res  = await fetch("/api/admin/suspend_owner", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, suspend: !suspended }) });
    const data = await res.json();
    if (data.success) {
      showToast(!suspended ? "Owner suspended" : "Owner reinstated", !suspended ? "error" : "success");
      setShops((p) => p.map((s) => s.owner === username ? { ...s, suspended: !suspended } : s));
    }
  };

  const TABS = [
    { id: "overview", label: "📊 Overview" },
    { id: "shops",    label: "🏪 Shops" },
    { id: "orders",   label: "📋 All Orders" },
  ];

  return (
    <div style={{
      minHeight: "100vh",
      backgroundImage: "url('https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1920&q=80')",
      backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed",
    }}>
      <div style={{ position: "fixed", inset: 0, background: "rgba(5,5,20,0.88)", zIndex: 0 }} />

      {toast && (
        <div style={{ position: "fixed", top: "24px", right: "24px", zIndex: 9999, background: toast.type === "success" ? "rgba(76,175,80,0.95)" : "rgba(244,67,54,0.95)", color: "white", padding: "14px 22px", borderRadius: "12px", fontWeight: "600", fontSize: "14px", backdropFilter: "blur(10px)" }}>
          {toast.type === "success" ? "✓" : "✕"} {toast.msg}
        </div>
      )}

      <div style={{ position: "relative", zIndex: 1 }}>
        {/* Nav */}
        <nav style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 32px", background: "rgba(255,255,255,0.04)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ width: "38px", height: "38px", borderRadius: "12px", background: "linear-gradient(135deg,#6c63ff,#4a42cc)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>👑</div>
            <div>
              <div style={{ color: "white", fontWeight: "700", fontSize: "16px" }}>Super Admin</div>
              <div style={{ color: "#888", fontSize: "11px" }}>Platform Management</div>
            </div>
          </div>
          <button onClick={onLogout} style={{ padding: "8px 18px", borderRadius: "20px", fontSize: "13px", background: "rgba(255,255,255,0.07)", color: "#aaa", border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" }}>← Logout</button>
        </nav>

        {/* Tabs */}
        <div style={{ display: "flex", gap: "4px", padding: "16px 32px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ padding: "10px 20px", borderRadius: "10px 10px 0 0", border: "none", cursor: "pointer", fontSize: "13px", fontWeight: "600", background: tab === t.id ? "rgba(255,255,255,0.08)" : "transparent", color: tab === t.id ? "white" : "#666", borderBottom: tab === t.id ? "2px solid #6c63ff" : "2px solid transparent" }}>{t.label}</button>
          ))}
        </div>

        <div style={{ padding: "28px 32px" }}>

          {/* ── OVERVIEW ── */}
          {tab === "overview" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: "16px", marginBottom: "28px" }}>
                {[
                  { label: "Total Shops",     value: stats.total_shops,     icon: "🏪", color: "#ff6347" },
                  { label: "Total Orders",    value: stats.total_orders,    icon: "📋", color: "#6c63ff" },
                  { label: "Customers",       value: stats.total_customers, icon: "👤", color: "#2196f3" },
                  { label: "Shop Owners",     value: stats.total_owners,    icon: "👨‍🍳", color: "#ff9800" },
                  { label: "Platform Revenue",value: `₹${stats.total_revenue || 0}`, icon: "💰", color: "#4caf50" },
                  { label: "Pending Orders",  value: stats.pending_orders,  icon: "⏳", color: "#f44336" },
                ].map((s) => (
                  <div key={s.label} style={{ background: "rgba(255,255,255,0.05)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "20px", display: "flex", alignItems: "center", gap: "14px" }}>
                    <div style={{ width: "48px", height: "48px", borderRadius: "14px", background: s.color + "22", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "22px" }}>{s.icon}</div>
                    <div>
                      <div style={{ color: "#666", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px" }}>{s.label}</div>
                      <div style={{ color: "white", fontSize: "24px", fontWeight: "700" }}>{s.value ?? "—"}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Top shops by revenue */}
              <div style={glassCard}>
                <h3 style={{ color: "white", marginBottom: "16px", fontSize: "16px" }}>Top Shops by Revenue</h3>
                {[...shops].sort((a, b) => b.revenue - a.revenue).slice(0, 5).map((shop, i) => (
                  <div key={shop.shop_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div style={{ width: "28px", height: "28px", borderRadius: "8px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: "700", fontSize: "12px" }}>{i + 1}</div>
                      <div>
                        <div style={{ color: "white", fontWeight: "600", fontSize: "14px" }}>{shop.name}</div>
                        <div style={{ color: "#666", fontSize: "11px" }}>{shop.category} · {shop.order_count} orders</div>
                      </div>
                    </div>
                    <div style={{ color: "#a5d6a7", fontWeight: "700" }}>₹{shop.revenue}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── SHOPS ── */}
          {tab === "shops" && (
            <div style={glassCard}>
              <h3 style={{ color: "white", marginBottom: "20px", fontSize: "16px" }}>All Shops ({shops.length})</h3>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "rgba(255,255,255,0.03)" }}>
                      {["Shop","Owner","Category","Menu","Orders","Revenue","Status","Actions"].map((h) => (
                        <th key={h} style={{ padding: "12px 14px", textAlign: "left", color: "#6c63ff", fontSize: "11px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.8px", borderBottom: "1px solid rgba(255,255,255,0.05)", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shops.length === 0 ? (
                      <tr><td colSpan={8} style={{ textAlign: "center", padding: "40px", color: "#555" }}>No shops yet</td></tr>
                    ) : shops.map((shop) => (
                      <tr key={shop.shop_id} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", opacity: shop.suspended ? 0.5 : 1 }}
                        onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.03)"}
                        onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                        <td style={td}><span style={{ color: "white", fontWeight: "600" }}>{shop.name}</span></td>
                        <td style={td}><span style={{ color: "#888" }}>{shop.owner}</span></td>
                        <td style={td}><span style={{ color: "#ccc", fontSize: "12px" }}>{shop.category || "—"}</span></td>
                        <td style={td}><span style={{ color: "#ccc" }}>{shop.menu_count}</span></td>
                        <td style={td}><span style={{ color: "#ccc" }}>{shop.order_count}</span></td>
                        <td style={td}><span style={{ color: "#a5d6a7", fontWeight: "600" }}>₹{shop.revenue}</span></td>
                        <td style={td}>
                          <span style={{ padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: "600", background: shop.suspended ? "rgba(244,67,54,0.2)" : "rgba(76,175,80,0.2)", color: shop.suspended ? "#ef9a9a" : "#81c784" }}>
                            {shop.suspended ? "Suspended" : "Active"}
                          </span>
                        </td>
                        <td style={td}>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button onClick={() => toggleSuspend(shop.owner, shop.suspended)} style={{ padding: "5px 10px", borderRadius: "7px", fontSize: "11px", fontWeight: "600", background: shop.suspended ? "rgba(76,175,80,0.15)" : "rgba(255,152,0,0.15)", color: shop.suspended ? "#81c784" : "#ffb74d", border: `1px solid ${shop.suspended ? "rgba(76,175,80,0.3)" : "rgba(255,152,0,0.3)"}`, cursor: "pointer" }}>
                              {shop.suspended ? "Reinstate" : "Suspend"}
                            </button>
                            <button onClick={() => deleteShop(shop.shop_id, shop.name)} style={{ padding: "5px 10px", borderRadius: "7px", fontSize: "11px", background: "rgba(244,67,54,0.15)", color: "#ef9a9a", border: "1px solid rgba(244,67,54,0.3)", cursor: "pointer" }}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── ALL ORDERS ── */}
          {tab === "orders" && (
            <div style={glassCard}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <h3 style={{ color: "white", fontSize: "16px", margin: 0 }}>All Orders ({total})</h3>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "rgba(255,255,255,0.03)" }}>
                      {["#","Customer","Shop","Items","Cost","Status","Rating","Time"].map((h) => (
                        <th key={h} style={{ padding: "12px 14px", textAlign: "left", color: "#6c63ff", fontSize: "11px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.8px", borderBottom: "1px solid rgba(255,255,255,0.05)", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {orders.length === 0 ? (
                      <tr><td colSpan={8} style={{ textAlign: "center", padding: "40px", color: "#555" }}>No orders</td></tr>
                    ) : orders.map((order, idx) => {
                      const sc = STATUS_COLORS[order.status] || STATUS_COLORS.Pending;
                      return (
                        <tr key={order.order_id} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                          onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.03)"}
                          onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
                          <td style={td}><span style={{ color: "#555", fontSize: "12px" }}>{(page-1)*10+idx+1}</span></td>
                          <td style={td}><span style={{ color: "white", fontWeight: "600" }}>{order.name}</span></td>
                          <td style={td}><span style={{ color: "#888", fontSize: "12px" }}>{order.shop_name}</span></td>
                          <td style={td}><span style={{ color: "#ccc", fontSize: "12px" }}>{(order.items||[]).join(", ")}</span></td>
                          <td style={td}><span style={{ color: "#a5d6a7", fontWeight: "600" }}>₹{order.cost}</span></td>
                          <td style={td}><span style={{ padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: "600", background: sc.bg, color: sc.text }}>{order.status}</span></td>
                          <td style={td}>
                            {order.rating ? (
                              <span style={{ color: "#ffd700" }}>{"★".repeat(order.rating)}{"☆".repeat(5 - order.rating)}</span>
                            ) : <span style={{ color: "#555" }}>—</span>}
                          </td>
                          <td style={td}><span style={{ color: "#555", fontSize: "11px" }}>{order.timestamp}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {/* Pagination */}
              <div style={{ padding: "14px 0 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "#555", fontSize: "13px" }}>Page {page} of {totalPages}</span>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button onClick={() => setPage((p) => Math.max(1,p-1))} disabled={page===1} style={{ ...pageBtn, opacity: page===1?0.3:1 }}>← Prev</button>
                  {Array.from({length:totalPages},(_,i)=>i+1).map((p)=>(
                    <button key={p} onClick={()=>setPage(p)} style={{ ...pageBtn, background: p===page?"linear-gradient(135deg,#6c63ff,#4a42cc)":"rgba(255,255,255,0.06)", color: p===page?"white":"#888" }}>{p}</button>
                  ))}
                  <button onClick={() => setPage((p) => Math.min(totalPages,p+1))} disabled={page===totalPages} style={{ ...pageBtn, opacity: page===totalPages?0.3:1 }}>Next →</button>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

const td       = { padding: "12px 14px", verticalAlign: "middle" };
const glassCard = { background: "rgba(255,255,255,0.05)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "20px", padding: "24px", marginBottom: "20px" };
const pageBtn  = { padding: "6px 12px", borderRadius: "8px", fontSize: "13px", background: "rgba(255,255,255,0.06)", color: "#888", border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" };
