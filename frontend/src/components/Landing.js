import React, { useState, useEffect } from "react";

const SLIDES = [
  {
    image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1920&q=80",
    title: "Fresh Food,",
    highlight: "Delivered Fast",
    sub: "Order from your favourite local shops in one place",
  },
  {
    image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1920&q=80",
    title: "Multiple Shops,",
    highlight: "One Platform",
    sub: "Browse menus, track orders, get notified instantly",
  },
  {
    image: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1920&q=80",
    title: "Own a Shop?",
    highlight: "Join Us Today",
    sub: "Set up your shop, add your menu and start receiving orders",
  },
];

export default function Landing({ onEnter }) {
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 4000);
    return () => clearInterval(id);
  }, []);

  const current = SLIDES[slide];

  return (
    <div style={{ minHeight: "100vh", position: "relative", overflow: "hidden" }}>

      {/* Background slides */}
      {SLIDES.map((s, i) => (
        <div key={i} style={{
          position: "fixed", inset: 0,
          backgroundImage: `url('${s.image}')`,
          backgroundSize: "cover", backgroundPosition: "center",
          opacity: i === slide ? 1 : 0,
          transition: "opacity 1.2s ease",
          zIndex: 0,
        }} />
      ))}

      {/* Dark overlay */}
      <div style={{ position: "fixed", inset: 0, background: "rgba(5,5,20,0.72)", zIndex: 1 }} />

      {/* Content */}
      <div style={{ position: "relative", zIndex: 2, minHeight: "100vh", display: "flex", flexDirection: "column" }}>

        {/* Nav */}
        <nav style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "24px 48px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ width: "38px", height: "38px", borderRadius: "12px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px" }}>🍽</div>
            <span style={{ color: "white", fontWeight: "800", fontSize: "18px", letterSpacing: "0.3px" }}>Takeaway</span>
          </div>
          <button onClick={onEnter} style={{
            padding: "10px 28px", borderRadius: "25px", fontSize: "14px", fontWeight: "700",
            background: "rgba(255,255,255,0.12)", color: "white",
            border: "1px solid rgba(255,255,255,0.25)", cursor: "pointer",
            backdropFilter: "blur(8px)",
          }}>Login →</button>
        </nav>

        {/* Hero */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 24px" }}>
          <div style={{ marginBottom: "16px" }}>
            {SLIDES.map((_, i) => (
              <span key={i} onClick={() => setSlide(i)} style={{
                display: "inline-block", width: i === slide ? "24px" : "8px", height: "8px",
                borderRadius: "4px", margin: "0 4px",
                background: i === slide ? "#ff6347" : "rgba(255,255,255,0.3)",
                transition: "all 0.4s", cursor: "pointer",
              }} />
            ))}
          </div>

          <h1 style={{ color: "white", fontSize: "clamp(36px,6vw,72px)", fontWeight: "900", margin: "0 0 8px", lineHeight: 1.1, letterSpacing: "-1px" }}>
            {current.title}
          </h1>
          <h1 style={{ fontSize: "clamp(36px,6vw,72px)", fontWeight: "900", margin: "0 0 20px", lineHeight: 1.1, letterSpacing: "-1px", background: "linear-gradient(135deg,#ff6347,#ff9800)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            {current.highlight}
          </h1>
          <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "clamp(14px,2vw,20px)", maxWidth: "520px", lineHeight: 1.6, marginBottom: "48px" }}>
            {current.sub}
          </p>

          {/* CTA buttons */}
          <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", justifyContent: "center" }}>
            <button onClick={onEnter} style={{
              padding: "16px 40px", borderRadius: "50px", fontSize: "16px", fontWeight: "700",
              background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white",
              border: "none", cursor: "pointer",
              boxShadow: "0 8px 32px rgba(255,99,71,0.5)",
              transition: "transform 0.2s",
            }}
              onMouseEnter={(e) => e.currentTarget.style.transform = "scale(1.05)"}
              onMouseLeave={(e) => e.currentTarget.style.transform = "scale(1)"}
            >
              🛒 Order Now
            </button>
            <button onClick={onEnter} style={{
              padding: "16px 40px", borderRadius: "50px", fontSize: "16px", fontWeight: "700",
              background: "rgba(255,255,255,0.1)", color: "white",
              border: "1px solid rgba(255,255,255,0.25)", cursor: "pointer",
              backdropFilter: "blur(8px)",
              transition: "transform 0.2s",
            }}
              onMouseEnter={(e) => e.currentTarget.style.transform = "scale(1.05)"}
              onMouseLeave={(e) => e.currentTarget.style.transform = "scale(1)"}
            >
              🏪 Register Your Shop
            </button>
          </div>
        </div>

        {/* Feature strip */}
        <div style={{ display: "flex", justifyContent: "center", gap: "40px", padding: "32px 48px", flexWrap: "wrap", borderTop: "1px solid rgba(255,255,255,0.06)", background: "rgba(0,0,0,0.3)", backdropFilter: "blur(10px)" }}>
          {[
            { icon: "⚡", label: "Real-time Queue" },
            { icon: "📱", label: "SMS & WhatsApp Alerts" },
            { icon: "🏪", label: "Multiple Shops" },
            { icon: "🤖", label: "AI Chatbot" },
            { icon: "📊", label: "Order Analytics" },
          ].map((f) => (
            <div key={f.label} style={{ display: "flex", alignItems: "center", gap: "8px", color: "rgba(255,255,255,0.5)", fontSize: "13px", fontWeight: "500" }}>
              <span style={{ fontSize: "18px" }}>{f.icon}</span> {f.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
