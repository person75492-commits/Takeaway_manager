import React, { useState, useEffect, useRef } from "react";

const STATUS_COLORS = {
  Pending:   { bg: "rgba(33,150,243,0.2)",  text: "#64b5f6", dot: "#2196f3" },
  Preparing: { bg: "rgba(255,152,0,0.2)",   text: "#ffb74d", dot: "#ff9800" },
  Ready:     { bg: "rgba(76,175,80,0.2)",   text: "#81c784", dot: "#4caf50" },
  Cancelled: { bg: "rgba(244,67,54,0.2)",   text: "#e57373", dot: "#f44336" },
};

export default function Customer({ onLogout, profile }) {
  const [view, setView]               = useState("shops"); // shops | order | confirmation | track
  const [shops, setShops]             = useState([]);
  const [selectedShop, setSelectedShop] = useState(null);
  const [menu, setMenu]               = useState([]);
  const [bestsellers, setBestsellers] = useState([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [selected, setSelected]       = useState([]);
  const [name, setName]               = useState(profile?.name || "");
  const [phone, setPhone]             = useState(profile?.phone || "");
  const [orderResult, setOrderResult] = useState(null);
  const [queueStatus, setQueueStatus] = useState(null);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [favourites, setFavourites]   = useState([]);
  const [lastOrder, setLastOrder]     = useState(null);
  const [statusSearch, setStatusSearch] = useState("");
  const [statusResult, setStatusResult] = useState(null);
  const [chatOpen, setChatOpen]       = useState(false);
  const [chatMessages, setChatMessages] = useState([{ from: "bot", text: "👋 Hi! Select a shop to see the menu." }]);
  const [chatInput, setChatInput]     = useState("");
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");
  const chatEndRef = useRef(null);

  useEffect(() => {
    fetch("/api/shops").then((r) => r.json()).then((d) => setShops(d.shops || []));
    fetch("/api/favourites").then((r) => r.json()).then((d) => setFavourites(d.favourites || []));
    fetch("/api/last_order").then((r) => r.json()).then((d) => setLastOrder(d.order));
  }, []);

  useEffect(() => {
    if (!orderResult) return;
    const poll = () => fetch("/api/queue_status").then((r) => r.json()).then(setQueueStatus);
    poll();
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, [orderResult]);

  // countdown timer removed

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  const selectShop = async (shop) => {
    setSelectedShop(shop);
    const res = await fetch(`/api/shops/${shop.shop_id}`);
    const data = await res.json();
    setMenu(data.menu || []);
    setBestsellers(data.bestsellers || []);
    setActiveCategory("All");
    setView("order");
  };

  const toggleItem = (item) =>
    setSelected((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );

  const placeOrder = async (e) => {
    e.preventDefault();
    setError("");
    if (!selected.length) { setError("Select at least one item"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/place_order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, items: selected, shop_id: selectedShop.shop_id }),
      });
      const data = await res.json();
      if (data.success) { setOrderResult(data); setView("confirmation"); }
      else setError(data.error || "Failed");
    } catch { setError("Server error"); }
    finally { setLoading(false); }
  };

  const checkStatus = async (e) => {
    e.preventDefault();
    const res = await fetch("/api/order_status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: statusSearch, shop_id: selectedShop?.shop_id || "" }),
    });
    const data = await res.json();
    // if multiple matches, store them; otherwise store single result
    if (data.multiple) {
      setStatusResult({ found: true, multiple: true, matches: data.matches });
    } else {
      setStatusResult(data);
    }
  };

  const toggleFavourite = async (shopId, itemName) => {
    const res  = await fetch("/api/favourites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shop_id: shopId, item_name: itemName }) });
    const data = await res.json();
    if (data.success) setFavourites(data.favourites);
  };

  const isFav = (shopId, itemName) => favourites.includes(`${shopId}::${itemName}`);

  const doReorder = async () => {
    if (!lastOrder) return;
    const res  = await fetch(`/api/shops/${lastOrder.shop_id}`);
    const data = await res.json();
    setSelectedShop({ shop_id: lastOrder.shop_id, name: lastOrder.shop_name });
    setMenu(data.menu || []);
    setBestsellers(data.bestsellers || []);
    setSelected(lastOrder.items.filter((i) => data.menu.some((m) => m.name === i)));
    setActiveCategory("All");
    setView("order");
  };

  const submitRating = async (orderId, rating, review) => {
    const res  = await fetch("/api/rate_order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, rating, review }),
    });
    const data = await res.json();
    if (data.success) setRatingSubmitted(true);
  };

  const cancelOrder = async (orderId, source) => {
    if (!window.confirm("Are you sure you want to cancel this order?")) return;
    const res  = await fetch("/api/cancel_order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId }),
    });
    const data = await res.json();
    if (data.success) {
      if (source === "current") {
        setQueueStatus((prev) => ({ ...prev, status: "Cancelled" }));
        setOrderResult((prev) => ({ ...prev, status: "Cancelled" }));
      }
      if (source === "search") {
        setStatusResult((prev) => ({ ...prev, status: "Cancelled" }));
      }
    } else {
      alert(data.error || "Could not cancel order");
    }
  };

  const sendChat = async () => {
    if (!chatInput.trim()) return;
    const msg = chatInput.trim();
    setChatMessages((p) => [...p, { from: "you", text: msg }]);
    setChatInput("");
    const res = await fetch("/api/chatbot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: msg, shop_id: selectedShop?.shop_id || "" }),
    });
    const data = await res.json();
    setChatMessages((p) => [...p, { from: "bot", text: data.reply }]);
  };

  const totalCost = selected.reduce((s, i) => {
    const item = menu.find((m) => m.name === i);
    return s + (item?.price || 0);
  }, 0);

  return (
    <div style={{
      minHeight: "100vh",
      backgroundImage: "url('https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1920&q=80')",
      backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed",
    }}>
      <div style={{ position: "fixed", inset: 0, background: "rgba(5,5,20,0.80)", zIndex: 0 }} />

      {/* NAV */}
      <nav style={{
        position: "relative", zIndex: 1,
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "18px 32px",
        background: "rgba(255,255,255,0.04)", backdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "38px", height: "38px", borderRadius: "12px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>
            🍽
          </div>
          <div>
            <div style={{ color: "white", fontWeight: "700", fontSize: "16px" }}>
              {selectedShop ? selectedShop.name : "Takeaway Platform"}
            </div>
            <div style={{ color: "#888", fontSize: "11px" }}>Order from multiple shops</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          {selectedShop && view !== "confirmation" && (
            <button onClick={() => { setView("shops"); setSelectedShop(null); setSelected([]); }} style={{
              padding: "8px 18px", borderRadius: "20px", fontSize: "13px", fontWeight: "600",
              background: "rgba(255,255,255,0.07)", color: "white",
              border: "1px solid rgba(255,255,255,0.12)", cursor: "pointer",
            }}>← Back to Shops</button>
          )}
          {/* Track — show on order page always, on other pages only after placing order */}
          {(selectedShop || orderResult) && (
            <button onClick={() => setView(view === "track" ? (selectedShop ? "order" : "confirmation") : "track")} style={{
              padding: "8px 20px", borderRadius: "20px", fontSize: "13px", fontWeight: "600",
              background: view === "track" ? "linear-gradient(135deg,#ff6347,#ff9800)" : "rgba(255,255,255,0.07)",
              color: "white", border: view === "track" ? "none" : "1px solid rgba(255,255,255,0.12)",
              cursor: "pointer", display: "flex", alignItems: "center", gap: "6px",
            }}>
              {orderResult
                ? <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#4caf50", display: "inline-block", boxShadow: "0 0 6px #4caf50" }} />
                : "🔍"}
              Track Order
            </button>
          )}
          <button onClick={onLogout} style={{
            padding: "8px 18px", borderRadius: "20px", fontSize: "13px",
            background: "rgba(255,255,255,0.07)", color: "#aaa",
            border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer",
          }}>Logout</button>
        </div>
      </nav>

      <div style={{ position: "relative", zIndex: 1, maxWidth: "900px", margin: "36px auto", padding: "0 20px 100px" }}>

        {/* ── SHOPS LIST ── */}
        {view === "shops" && (
          <>
            <div style={{ textAlign: "center", marginBottom: "32px" }}>
              <h1 style={{ color: "white", fontSize: "34px", fontWeight: "800", margin: 0 }}>Choose a Shop</h1>
              <p style={{ color: "#888", marginTop: "8px" }}>Pick your favourite and order fresh</p>
            </div>
            {shops.length === 0 ? (
              <div style={{ textAlign: "center", color: "#555", padding: "60px 0" }}>
                <div style={{ fontSize: "48px", marginBottom: "12px" }}>🏪</div>
                <p>No shops available yet. Check back soon!</p>
              </div>
            ) : (
              <>
                {/* Reorder banner */}
                {lastOrder && (
                  <div style={{ ...glassCard, display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", padding: "16px 20px" }}>
                    <div>
                      <div style={{ color: "#888", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>Last Order</div>
                      <div style={{ color: "white", fontWeight: "700" }}>{lastOrder.shop_name}</div>
                      <div style={{ color: "#888", fontSize: "12px" }}>{lastOrder.items.join(", ")}</div>
                    </div>
                    <button onClick={doReorder} style={{ padding: "10px 20px", borderRadius: "10px", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", border: "none", cursor: "pointer", fontWeight: "700", fontSize: "13px", whiteSpace: "nowrap" }}>
                      🔄 Reorder
                    </button>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: "20px" }}>
                  {shops.map((shop) => (
                    <div key={shop.shop_id} onClick={() => shop.is_open !== false && selectShop(shop)} style={{
                      borderRadius: "18px", overflow: "hidden",
                      cursor: shop.is_open !== false ? "pointer" : "not-allowed",
                      background: "rgba(255,255,255,0.06)", backdropFilter: "blur(14px)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
                      transition: "all 0.2s",
                      opacity: shop.is_open !== false ? 1 : 0.6,
                    }}
                      onMouseEnter={(e) => { if (shop.is_open !== false) { e.currentTarget.style.transform = "translateY(-4px)"; e.currentTarget.style.boxShadow = "0 16px 40px rgba(0,0,0,0.4)"; }}}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = "none"; e.currentTarget.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3)"; }}
                    >
                      <div style={{ height: "150px", overflow: "hidden", position: "relative" }}>
                        {shop.image ? (
                          <img src={shop.image} alt={shop.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.target.style.display = "none"; }} />
                        ) : (
                          <div style={{ width: "100%", height: "100%", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "48px" }}>🍽</div>
                        )}
                        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(0,0,0,0.6), transparent)" }} />
                        {/* Open/Closed badge */}
                        <div style={{ position: "absolute", top: "10px", right: "10px", padding: "4px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: "700", background: shop.is_open !== false ? "rgba(76,175,80,0.9)" : "rgba(244,67,54,0.9)", color: "white" }}>
                          {shop.is_open !== false ? "● Open" : "● Closed"}
                        </div>
                      </div>
                      <div style={{ padding: "16px 18px" }}>
                        <div style={{ color: "white", fontWeight: "700", fontSize: "16px", marginBottom: "4px" }}>{shop.name}</div>
                        {shop.category && (
                          <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: "20px", fontSize: "11px", background: "rgba(255,99,71,0.2)", color: "#ff9a80", marginBottom: "8px" }}>{shop.category}</span>
                        )}
                        <p style={{ color: "#888", fontSize: "13px", margin: "0 0 10px", lineHeight: "1.4" }}>{shop.description || "Fresh food made to order"}</p>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ color: "#666", fontSize: "12px" }}>{shop.menu_count} items</span>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            {shop.avg_rating && (
                              <span style={{ color: "#ffd700", fontSize: "12px", fontWeight: "600" }}>
                                {"★".repeat(Math.round(shop.avg_rating))}{"☆".repeat(5 - Math.round(shop.avg_rating))} {shop.avg_rating}
                              </span>
                            )}
                            <span style={{ color: shop.is_open !== false ? "#ff6347" : "#666", fontSize: "13px", fontWeight: "600" }}>
                              {shop.is_open !== false ? "Order now →" : "Currently closed"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* ── ORDER VIEW ── */}
        {view === "order" && selectedShop && (
          <>
            <div style={{ marginBottom: "28px" }}>
              <h1 style={{ color: "white", fontSize: "28px", fontWeight: "800", margin: "0 0 4px" }}>{selectedShop.name}</h1>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "6px" }}>
                <p style={{ color: "#888", margin: 0 }}>{selectedShop.description}</p>
                {selectedShop.avg_rating && (
                  <span style={{ color: "#ffd700", fontSize: "14px", fontWeight: "600", whiteSpace: "nowrap" }}>
                    {"★".repeat(Math.round(selectedShop.avg_rating))}{"☆".repeat(5 - Math.round(selectedShop.avg_rating))} {selectedShop.avg_rating} ({selectedShop.rating_count} ratings)
                  </span>
                )}
              </div>
            </div>

            {/* Name + Phone */}
            <div style={glassCard}>
              <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "200px" }}>
                  <label style={labelSt}>Your Name</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Enter your name" style={inputSt} />
                </div>
                <div style={{ flex: 1, minWidth: "200px" }}>
                  <label style={labelSt}>Phone Number</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Enter phone number" style={inputSt} />
                </div>
              </div>
            </div>

            {/* Menu */}
            <div style={{ marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                <h2 style={{ color: "white", fontSize: "18px", fontWeight: "700", margin: 0 }}>Menu</h2>
                {selected.length > 0 && (
                  <span style={{ color: "#ff9800", fontSize: "13px", fontWeight: "600" }}>
                    {selected.length} selected · ₹{totalCost.toFixed(2)}
                  </span>
                )}
              </div>

              {menu.length === 0 ? (
                <div style={{ textAlign: "center", color: "#555", padding: "40px 0" }}>
                  <div style={{ fontSize: "36px" }}>🍽</div>
                  <p>This shop hasn't added menu items yet.</p>
                </div>
              ) : (() => {
                // build category list
                const cats = ["All", ...Array.from(new Set(menu.map((i) => i.category || "Other")))];
                const filtered = activeCategory === "All" ? menu : menu.filter((i) => (i.category || "Other") === activeCategory);
                return (
                  <>
                    {/* Category tabs */}
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
                      {cats.map((cat) => (
                        <button key={cat} onClick={() => setActiveCategory(cat)} style={{
                          padding: "7px 16px", borderRadius: "20px", fontSize: "12px", fontWeight: "600",
                          border: "none", cursor: "pointer",
                          background: activeCategory === cat ? "linear-gradient(135deg,#ff6347,#ff9800)" : "rgba(255,255,255,0.08)",
                          color: activeCategory === cat ? "white" : "#888",
                          boxShadow: activeCategory === cat ? "0 4px 12px rgba(255,99,71,0.3)" : "none",
                        }}>{cat}</button>
                      ))}
                    </div>

                    {/* Items grid */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(155px,1fr))", gap: "14px" }}>
                      {filtered.map((item) => {
                        const sel = selected.includes(item.name);
                        return (
                          <div key={item.name} onClick={() => item.available !== false && toggleItem(item.name)} style={{
                            borderRadius: "16px", overflow: "hidden",
                            cursor: item.available !== false ? "pointer" : "not-allowed",
                            border: sel ? "2px solid #ff6347" : "2px solid rgba(255,255,255,0.08)",
                            boxShadow: sel ? "0 0 24px rgba(255,99,71,0.5)" : "0 4px 20px rgba(0,0,0,0.4)",
                            transform: sel ? "translateY(-4px)" : "none",
                            transition: "all 0.2s",
                            background: "rgba(255,255,255,0.05)", backdropFilter: "blur(10px)",
                            position: "relative",
                            opacity: item.available !== false ? 1 : 0.45,
                          }}>
                            <div style={{ position: "relative" }}>
                              {item.image ? (
                                <img src={item.image} alt={item.name} style={{ width: "100%", height: "120px", objectFit: "cover", display: "block" }} onError={(e) => e.target.style.display = "none"} />
                              ) : (
                                <div style={{ width: "100%", height: "120px", background: "linear-gradient(135deg,rgba(255,99,71,0.3),rgba(255,152,0,0.3))", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "36px" }}>🍽</div>
                              )}
                              {!sel && <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.2)" }} />}
                              {item.available === false && (
                                <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                  <span style={{ color: "#ef9a9a", fontWeight: "700", fontSize: "12px", background: "rgba(0,0,0,0.7)", padding: "4px 10px", borderRadius: "8px" }}>Out of Stock</span>
                                </div>
                              )}
                              {sel && (
                                <div style={{ position: "absolute", top: "8px", right: "8px", width: "26px", height: "26px", borderRadius: "50%", background: "#ff6347", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: "800", fontSize: "14px" }}>✓</div>
                              )}
                              {bestsellers.includes(item.name) && (
                                <div style={{ position: "absolute", top: "8px", left: "8px", background: "linear-gradient(135deg,#ff4d4d,#ff9800)", color: "white", fontSize: "9px", fontWeight: "800", padding: "3px 8px", borderRadius: "10px", boxShadow: "0 2px 6px rgba(0,0,0,0.4)" }}>🔥 BEST</div>
                              )}
                              {/* Favourite heart */}
                              <div onClick={(e) => { e.stopPropagation(); toggleFavourite(selectedShop.shop_id, item.name); }} style={{ position: "absolute", bottom: "8px", right: "8px", fontSize: "18px", cursor: "pointer", filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.5))" }}>
                                {isFav(selectedShop.shop_id, item.name) ? "❤️" : "🤍"}
                              </div>
                              {item.category && (
                                <div style={{ position: "absolute", bottom: "8px", left: "8px", background: "rgba(0,0,0,0.6)", color: "#ccc", fontSize: "9px", padding: "2px 7px", borderRadius: "8px", backdropFilter: "blur(4px)" }}>{item.category}</div>
                              )}
                            </div>
                            <div style={{ padding: "10px 12px", background: sel ? "rgba(255,99,71,0.2)" : "rgba(0,0,0,0.4)" }}>
                              <div style={{ color: "white", fontWeight: "700", fontSize: "14px" }}>{item.name}</div>
                              <div style={{ color: sel ? "#ffb399" : "#888", fontSize: "13px", marginTop: "2px" }}>₹{item.price}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>

            {error && (
              <div style={{ background: "rgba(244,67,54,0.15)", border: "1px solid rgba(244,67,54,0.3)", color: "#ef9a9a", padding: "12px 16px", borderRadius: "10px", marginBottom: "16px", fontSize: "14px" }}>
                ⚠ {error}
              </div>
            )}

            {selected.length > 0 && (
              <div style={{ ...glassCard, marginBottom: "16px" }}>
                <div style={{ color: "#aaa", fontSize: "12px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "12px" }}>Order Summary</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
                  {selected.map((itemName) => {
                    const item = menu.find((m) => m.name === itemName);
                    return (
                      <span key={itemName} style={{ padding: "5px 12px", borderRadius: "20px", fontSize: "13px", background: "rgba(255,99,71,0.15)", color: "#ff9a80", border: "1px solid rgba(255,99,71,0.25)" }}>
                        {itemName} · ₹{item?.price}
                      </span>
                    );
                  })}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "12px" }}>
                  <span style={{ color: "#888" }}>Total</span>
                  <span style={{ color: "white", fontSize: "22px", fontWeight: "700" }}>₹{totalCost.toFixed(2)}</span>
                </div>
              </div>
            )}

            <form onSubmit={placeOrder}>
              <button type="submit" disabled={loading || !name} style={{
                width: "100%", padding: "16px", borderRadius: "14px", fontSize: "16px", fontWeight: "700",
                background: loading || !name ? "rgba(255,255,255,0.1)" : "linear-gradient(135deg,#ff6347,#ff9800)",
                color: "white", border: "none", cursor: loading || !name ? "not-allowed" : "pointer",
                boxShadow: loading || !name ? "none" : "0 8px 24px rgba(255,99,71,0.4)",
              }}>
                {loading ? "Placing Order..." : "🛒 Place Order"}
              </button>
            </form>
          </>
        )}

        {/* ── CONFIRMATION ── */}
        {view === "confirmation" && orderResult && (
          <div style={{ textAlign: "center" }}>
            <div style={{ width: "80px", height: "80px", borderRadius: "50%", background: "linear-gradient(135deg,#4caf50,#388e3c)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "36px", margin: "0 auto 16px", boxShadow: "0 0 40px rgba(76,175,80,0.5)" }}>✓</div>
            <h2 style={{ color: "white", fontSize: "28px", fontWeight: "800", margin: "0 0 4px" }}>Order Confirmed!</h2>
            <p style={{ color: "#888", marginBottom: "24px" }}>at {orderResult.shop_name}</p>

            <div style={{ ...glassCard, marginBottom: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "20px", textAlign: "center" }}>
                {[
                  { label: "Queue No.", value: `#${orderResult.queue_number}`, color: "#ff6347" },
                  { label: "Est. Time",  value: `${orderResult.prep_time} min`, color: "#ff9800" },
                  { label: "Total",      value: `₹${orderResult.cost}`,        color: "#4caf50" },
                ].map((s) => (
                  <div key={s.label}>
                    <div style={{ color: "#666", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>{s.label}</div>
                    <div style={{ color: s.color, fontSize: "24px", fontWeight: "800" }}>{s.value}</div>
                  </div>
                ))}
              </div>
              {queueStatus?.status === "Ready" && (
                <div style={{ marginTop: "16px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "16px", textAlign: "center", color: "#4caf50", fontWeight: "700", fontSize: "18px" }}>
                  🎉 Your order is ready! Please collect it.
                </div>
              )}
            </div>

            {queueStatus && (
              <div style={{ ...glassCard, marginBottom: "16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ color: "#666", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>Live Status</div>
                    {(() => {
                      const sc = STATUS_COLORS[queueStatus.status] || STATUS_COLORS.Pending;
                      return (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 14px", borderRadius: "20px", background: sc.bg, color: sc.text, fontWeight: "700" }}>
                          <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: sc.dot }} />{queueStatus.status}
                        </span>
                      );
                    })()}
                  </div>
                  {queueStatus.position > 0 && (
                    <div style={{ textAlign: "right" }}>
                      <div style={{ color: "#666", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>Position</div>
                      <div style={{ color: "white", fontSize: "22px", fontWeight: "700" }}>#{queueStatus.position}</div>
                    </div>
                  )}
                  {queueStatus.remaining_time > 0 && (
                    <div style={{ textAlign: "right" }}>
                      <div style={{ color: "#666", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>Remaining</div>
                      <div style={{ color: "#ff9800", fontSize: "22px", fontWeight: "700" }}>~{Math.ceil(queueStatus.remaining_time)} min</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Rating after order is ready */}
            {queueStatus?.status === "Ready" && !ratingSubmitted && (
              <div style={{ ...glassCard, marginBottom: "16px", textAlign: "center" }}>
                <div style={{ color: "white", fontWeight: "700", fontSize: "16px", marginBottom: "6px" }}>How was your order? ⭐</div>
                <div style={{ color: "#888", fontSize: "12px", marginBottom: "14px" }}>Your rating helps other customers choose</div>
                <RatingWidget orderId={orderResult.order_id} onRate={(r, rv) => submitRating(orderResult.order_id, r, rv)} />
              </div>
            )}
            {ratingSubmitted && (
              <div style={{ ...glassCard, marginBottom: "16px", textAlign: "center", color: "#a5d6a7", fontWeight: "600" }}>
                ✓ Thanks for rating! Your feedback helps the shop improve.
              </div>
            )}

            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button onClick={() => { setOrderResult(null); setSelected([]); setName(""); setPhone(""); setView("order"); }} style={{ padding: "12px 24px", borderRadius: "12px", fontSize: "14px", fontWeight: "600", background: "rgba(255,255,255,0.08)", color: "white", border: "1px solid rgba(255,255,255,0.12)", cursor: "pointer" }}>
                + New Order
              </button>
              <button onClick={() => { setView("shops"); setSelectedShop(null); setSelected([]); }} style={{ padding: "12px 24px", borderRadius: "12px", fontSize: "14px", fontWeight: "600", background: "rgba(255,255,255,0.08)", color: "white", border: "1px solid rgba(255,255,255,0.12)", cursor: "pointer" }}>
                Browse Shops
              </button>
            </div>
          </div>
        )}

        {/* ── TRACK ── */}
        {view === "track" && (
          <>
            <div style={{ textAlign: "center", marginBottom: "32px" }}>
              <h1 style={{ color: "white", fontSize: "32px", fontWeight: "800", margin: 0 }}>Track Your Order</h1>
              <p style={{ color: "#888", marginTop: "8px" }}>Live status and order search</p>
            </div>

            {/* Auto-show current order if exists */}
            {orderResult && queueStatus && (
              <div style={{ ...glassCard, marginBottom: "20px" }}>
                <div style={{ color: "#666", fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "12px" }}>Your Current Order</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                  <div>
                    <div style={{ color: "white", fontWeight: "700", fontSize: "18px" }}>{orderResult.shop_name}</div>
                    <div style={{ color: "#666", fontSize: "12px", marginTop: "2px" }}>Queue #{orderResult.queue_number}</div>
                  </div>
                  {(() => {
                    const sc = STATUS_COLORS[queueStatus.status] || STATUS_COLORS.Pending;
                    return (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 18px", borderRadius: "20px", background: sc.bg, color: sc.text, fontWeight: "700", fontSize: "14px" }}>
                        <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: sc.dot, boxShadow: `0 0 6px ${sc.dot}` }} />
                        {queueStatus.status}
                      </span>
                    );
                  })()}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "16px" }}>
                  {[
                    { label: "Queue No.",  value: `#${orderResult.queue_number}`, color: "#ff6347" },
                    { label: "Position",   value: queueStatus.position > 0 ? `#${queueStatus.position}` : "—", color: "#2196f3" },
                    { label: "Est. Wait",  value: queueStatus.remaining_time > 0 ? `~${Math.ceil(queueStatus.remaining_time)} min` : "Ready!", color: "#ff9800" },
                  ].map((s) => (
                    <div key={s.label} style={{ background: "rgba(255,255,255,0.04)", borderRadius: "12px", padding: "14px", textAlign: "center" }}>
                      <div style={{ color: "#666", fontSize: "10px", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>{s.label}</div>
                      <div style={{ color: s.color, fontSize: "20px", fontWeight: "800" }}>{s.value}</div>
                    </div>
                  ))}
                </div>

                {/* Progress bar */}
                {(() => {
                  const steps = ["Pending", "Preparing", "Ready"];
                  const idx   = steps.indexOf(queueStatus.status);
                  return (
                    <div style={{ marginBottom: "16px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                        {steps.map((s, i) => (
                          <div key={s} style={{ textAlign: "center", flex: 1 }}>
                            <div style={{ width: "28px", height: "28px", borderRadius: "50%", margin: "0 auto 4px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px", fontWeight: "700",
                              background: i <= idx ? "linear-gradient(135deg,#ff6347,#ff9800)" : "rgba(255,255,255,0.08)",
                              color: i <= idx ? "white" : "#555",
                              boxShadow: i === idx ? "0 0 12px rgba(255,99,71,0.5)" : "none",
                            }}>{i < idx ? "✓" : i + 1}</div>
                            <div style={{ color: i <= idx ? "white" : "#555", fontSize: "11px", fontWeight: i === idx ? "700" : "400" }}>{s}</div>
                          </div>
                        ))}
                      </div>
                      <div style={{ height: "4px", background: "rgba(255,255,255,0.08)", borderRadius: "2px", position: "relative" }}>
                        <div style={{ height: "100%", borderRadius: "2px", background: "linear-gradient(135deg,#ff6347,#ff9800)", width: idx < 0 ? "0%" : `${(idx / (steps.length - 1)) * 100}%`, transition: "width 0.5s ease" }} />
                      </div>
                    </div>
                  );
                })()}

                <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "14px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px", color: "#888" }}>
                  <span>Total: <strong style={{ color: "white" }}>₹{orderResult.cost}</strong></span>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <span>Auto-refreshes every 5s</span>
                    {queueStatus.status !== "Cancelled" && queueStatus.status !== "Ready" && (
                      <button onClick={() => cancelOrder(orderResult.order_id, "current")} style={{
                        padding: "6px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: "600",
                        background: "rgba(244,67,54,0.15)", color: "#ef9a9a",
                        border: "1px solid rgba(244,67,54,0.3)", cursor: "pointer",
                      }}>✕ Cancel Order</button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Manual search - always visible */}
            <div style={glassCard}>
              <h3 style={{ color: "white", fontSize: "16px", marginBottom: "8px", fontWeight: "700" }}>Search Any Order</h3>
              <div style={{ color: "#666", fontSize: "12px", marginBottom: "14px" }}>Enter your name or queue number (searches across all shops)</div>
              <form onSubmit={checkStatus}>
                <div style={{ display: "flex", gap: "12px" }}>
                  <input value={statusSearch} onChange={(e) => setStatusSearch(e.target.value)} placeholder="Name or queue number" required style={{ ...inputSt, flex: 1 }} />
                  <button type="submit" style={{ padding: "12px 24px", borderRadius: "10px", fontWeight: "700", fontSize: "14px", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", border: "none", cursor: "pointer", whiteSpace: "nowrap" }}>Search</button>
                </div>
              </form>

              {statusResult && (
                <div style={{ marginTop: "16px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "16px" }}>
                  {statusResult.found ? (
                    statusResult.multiple ? (
                      /* Multiple matches — show a list to pick from */
                      <div>
                        <div style={{ color: "#ff9800", fontSize: "13px", marginBottom: "12px" }}>
                          Multiple orders found for "{statusSearch}". Select yours:
                        </div>
                        {statusResult.matches.map((m) => {
                          const sc = STATUS_COLORS[m.status] || STATUS_COLORS.Pending;
                          return (
                            <div key={m.order_id} onClick={() => setStatusResult({ found: true, multiple: false, ...m })}
                              style={{ background: "rgba(255,255,255,0.05)", borderRadius: "10px", padding: "12px 14px", marginBottom: "8px", cursor: "pointer", border: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", alignItems: "center" }}
                              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.09)"}
                              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.05)"}
                            >
                              <div>
                                <div style={{ color: "white", fontWeight: "600" }}>{m.shop_name} — Queue #{m.queue_number}</div>
                                <div style={{ color: "#888", fontSize: "12px" }}>{m.items.join(", ")} · ₹{m.cost} · {m.timestamp}</div>
                              </div>
                              <span style={{ padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: "600", background: sc.bg, color: sc.text }}>{m.status}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <React.Fragment>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: "800", fontSize: "16px" }}>{statusResult.name?.[0]}</div>
                          <div>
                            <div style={{ color: "white", fontWeight: "700" }}>{statusResult.name}</div>
                            <div style={{ color: "#666", fontSize: "12px" }}>Queue #{statusResult.queue_number} · {statusResult.shop_name}</div>
                          </div>
                        </div>
                        {(() => {
                          const sc = STATUS_COLORS[statusResult.status] || STATUS_COLORS.Pending;
                          return <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 14px", borderRadius: "20px", background: sc.bg, color: sc.text, fontWeight: "700" }}><span style={{ width: "6px", height: "6px", borderRadius: "50%", background: sc.dot }} />{statusResult.status}</span>;
                        })()}
                      </div>

                      {/* Progress steps */}
                      {(() => {
                        const steps = ["Pending", "Preparing", "Ready"];
                        const idx = statusResult.status === "Cancelled" ? -1 : steps.indexOf(statusResult.status);
                        return (
                          <div style={{ marginBottom: "16px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                              {steps.map((s, i) => (
                                <div key={s} style={{ textAlign: "center", flex: 1 }}>
                                  <div style={{
                                    width: "30px", height: "30px", borderRadius: "50%",
                                    margin: "0 auto 6px",
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                    fontSize: "13px", fontWeight: "700",
                                    background: statusResult.status === "Cancelled"
                                      ? "rgba(244,67,54,0.2)"
                                      : i <= idx ? "linear-gradient(135deg,#ff6347,#ff9800)" : "rgba(255,255,255,0.08)",
                                    color: statusResult.status === "Cancelled" ? "#ef9a9a" : i <= idx ? "white" : "#555",
                                    boxShadow: i === idx && statusResult.status !== "Cancelled" ? "0 0 14px rgba(255,99,71,0.5)" : "none",
                                  }}>
                                    {statusResult.status === "Cancelled" ? "✕" : i < idx ? "✓" : i + 1}
                                  </div>
                                  <div style={{ fontSize: "11px", fontWeight: i === idx ? "700" : "400", color: statusResult.status === "Cancelled" ? "#ef9a9a" : i <= idx ? "white" : "#555" }}>{s}</div>
                                </div>
                              ))}
                            </div>
                            <div style={{ height: "4px", background: "rgba(255,255,255,0.08)", borderRadius: "2px" }}>
                              <div style={{
                                height: "100%", borderRadius: "2px",
                                background: statusResult.status === "Cancelled" ? "rgba(244,67,54,0.5)" : "linear-gradient(135deg,#ff6347,#ff9800)",
                                width: statusResult.status === "Cancelled" ? "100%" : idx < 0 ? "0%" : `${(idx / (steps.length - 1)) * 100}%`,
                                transition: "width 0.5s ease",
                              }} />
                            </div>
                          </div>
                        );
                      })()}

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
                        {[
                          { label: "Items",     value: (statusResult.items || []).join(", ") },
                          { label: "Total",     value: `₹${statusResult.cost}` },
                          { label: "Est. Time", value: `${statusResult.prep_time} min` },
                        ].map((r) => (
                          <div key={r.label} style={{ background: "rgba(255,255,255,0.04)", borderRadius: "10px", padding: "10px" }}>
                            <div style={{ color: "#666", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "4px" }}>{r.label}</div>
                            <div style={{ color: "white", fontSize: "13px", fontWeight: "600" }}>{r.value}</div>
                          </div>
                        ))}
                      </div>

                      {/* Cancel button for search result */}
                      {statusResult.status !== "Cancelled" && statusResult.status !== "Ready" && (
                        <div style={{ marginTop: "14px", textAlign: "right" }}>
                          <button onClick={() => cancelOrder(statusResult.order_id, "search")} style={{
                            padding: "8px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: "600",
                            background: "rgba(244,67,54,0.15)", color: "#ef9a9a",
                            border: "1px solid rgba(244,67,54,0.3)", cursor: "pointer",
                          }}>✕ Cancel This Order</button>
                        </div>
                      )}

                      {/* Rating for Ready orders */}
                      {statusResult.status === "Ready" && !statusResult.rated && (
                        <div style={{ marginTop: "16px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "16px", textAlign: "center" }}>
                          <div style={{ color: "white", fontWeight: "700", marginBottom: "6px" }}>Rate this order ⭐</div>
                          <RatingWidget
                            orderId={statusResult.order_id}
                            onRate={async (r, rv) => {
                              const res  = await fetch("/api/rate_order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order_id: statusResult.order_id, rating: r, review: rv }) });
                              const data = await res.json();
                              if (data.success) setStatusResult((p) => ({ ...p, rated: true }));
                            }}
                          />
                        </div>
                      )}
                      {statusResult.rated && (
                        <div style={{ marginTop: "10px", textAlign: "center", color: "#a5d6a7", fontWeight: "600" }}>✓ Thanks for your rating!</div>
                      )}
                      </React.Fragment>
                    )
                  ) : (
                    <div style={{ textAlign: "center", padding: "16px 0", color: "#666" }}>
                      <div style={{ fontSize: "32px", marginBottom: "8px" }}>🔍</div>
                      No order found for "{statusSearch}"
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* CHATBOT */}
      <div style={{ position: "fixed", bottom: "24px", right: "24px", zIndex: 100 }}>
        {chatOpen && (
          <div style={{ width: "320px", borderRadius: "20px", overflow: "hidden", background: "rgba(15,15,30,0.95)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.1)", boxShadow: "0 20px 60px rgba(0,0,0,0.6)", marginBottom: "12px" }}>
            <div style={{ padding: "16px 18px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ color: "white", fontWeight: "700", fontSize: "14px" }}>🤖 Food Assistant</div>
                <div style={{ color: "rgba(255,255,255,0.7)", fontSize: "11px" }}>Ask me anything</div>
              </div>
              <button onClick={() => setChatOpen(false)} style={{ background: "rgba(255,255,255,0.2)", border: "none", color: "white", width: "26px", height: "26px", borderRadius: "50%", cursor: "pointer", fontSize: "14px" }}>✕</button>
            </div>
            <div style={{ height: "240px", overflowY: "auto", padding: "14px", display: "flex", flexDirection: "column", gap: "10px" }}>
              {chatMessages.map((m, i) => (
                <div key={i} style={{ display: "flex", justifyContent: m.from === "you" ? "flex-end" : "flex-start" }}>
                  <div style={{ maxWidth: "80%", padding: "9px 13px", borderRadius: m.from === "you" ? "14px 14px 4px 14px" : "14px 14px 14px 4px", background: m.from === "you" ? "linear-gradient(135deg,#ff6347,#ff9800)" : "rgba(255,255,255,0.08)", color: "white", fontSize: "13px", lineHeight: "1.5", whiteSpace: "pre-line" }}>{m.text}</div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <div style={{ display: "flex", borderTop: "1px solid rgba(255,255,255,0.06)", padding: "10px 12px", gap: "8px" }}>
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendChat()} placeholder="Type a message..." style={{ flex: 1, padding: "9px 12px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.06)", color: "white", fontSize: "13px", outline: "none" }} />
              <button onClick={sendChat} style={{ padding: "9px 14px", borderRadius: "10px", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", border: "none", cursor: "pointer", fontWeight: "700" }}>↑</button>
            </div>
          </div>
        )}
        <button onClick={() => setChatOpen((o) => !o)} style={{ width: "54px", height: "54px", borderRadius: "50%", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", border: "none", fontSize: "24px", cursor: "pointer", boxShadow: "0 8px 24px rgba(255,99,71,0.5)", display: "flex", alignItems: "center", justifyContent: "center", marginLeft: "auto" }}>💬</button>
      </div>
    </div>
  );
}

function RatingWidget({ orderId, onRate }) {
  const [hover, setHover]   = useState(0);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [done, setDone]     = useState(false);

  if (done) return <span style={{ color: "#ffd700", fontSize: "16px" }}>{"★".repeat(rating)}{"☆".repeat(5 - rating)} Rated!</span>;

  return (
    <div>
      <div style={{ display: "flex", gap: "4px", justifyContent: "center", marginBottom: "10px" }}>
        {[1,2,3,4,5].map((s) => (
          <span key={s} onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(0)} onClick={() => setRating(s)}
            style={{ fontSize: "28px", cursor: "pointer", color: s <= (hover || rating) ? "#ffd700" : "rgba(255,255,255,0.2)", transition: "color 0.1s" }}>★</span>
        ))}
      </div>
      {rating > 0 && (
        <>
          <input value={review} onChange={(e) => setReview(e.target.value)} placeholder="Leave a review (optional)" style={{ width: "100%", padding: "8px 12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.06)", color: "white", fontSize: "13px", outline: "none", boxSizing: "border-box", marginBottom: "10px" }} />
          <button onClick={() => { onRate(rating, review); setDone(true); }} style={{ padding: "8px 24px", borderRadius: "8px", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", border: "none", cursor: "pointer", fontWeight: "600", fontSize: "13px" }}>Submit Rating</button>
        </>
      )}
    </div>
  );
}

const glassCard = { background: "rgba(255,255,255,0.05)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "20px", padding: "24px", marginBottom: "20px", boxShadow: "0 8px 32px rgba(0,0,0,0.3)" };
const labelSt   = { display: "block", color: "#888", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "8px" };
const inputSt   = { width: "100%", padding: "12px 16px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.06)", color: "white", fontSize: "14px", outline: "none", boxSizing: "border-box" };
