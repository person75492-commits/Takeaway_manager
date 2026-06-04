import React, { useState } from "react";

const TABS = [
  { id: "login",            label: "Login" },
  { id: "register_customer", label: "Sign Up" },
  { id: "register_shop",    label: "Register Shop" },
];

export default function Login({ onLogin }) {
  const [tab, setTab]           = useState("login");
  const [form, setForm]         = useState({ username: "", password: "", confirm: "", name: "", phone: "" });
  const [error, setError]       = useState("");
  const [success, setSuccess]   = useState("");
  const [loading, setLoading]   = useState(false);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const reset = () => setForm({ username: "", password: "", confirm: "", name: "", phone: "" });

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const res  = await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: form.username, password: form.password }),
      });
      const data = await res.json();
      if (data.success) onLogin(data.role, data.name, data.phone);
      else setError(data.message || "Invalid credentials");
    } catch { setError("Server not reachable"); }
    finally { setLoading(false); }
  };

  const handleRegister = async (e, endpoint) => {
    e.preventDefault();
    setError(""); setSuccess("");
    if (form.password !== form.confirm) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      const body = endpoint === "/api/register_customer"
        ? { username: form.username, password: form.password, name: form.name, phone: form.phone }
        : { username: form.username, password: form.password };
      const res  = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess("Account created! You can now log in.");
        setTab("login"); reset();
      } else setError(data.error || "Registration failed");
    } catch { setError("Server not reachable"); }
    finally { setLoading(false); }
  };

  return (
    <div style={{
      minHeight: "100vh",
      backgroundImage: "url('https://images.unsplash.com/photo-1600891964599-f61ba0e24092?auto=format&fit=crop&w=1920&q=80')",
      backgroundSize: "cover", backgroundPosition: "center",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{ position: "fixed", inset: 0, background: "rgba(5,5,20,0.78)" }} />
      <div style={{
        position: "relative", zIndex: 1,
        background: "rgba(255,255,255,0.07)", backdropFilter: "blur(20px)",
        border: "1px solid rgba(255,255,255,0.12)", borderRadius: "20px",
        padding: "36px 32px", width: "380px",
        boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
      }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "24px" }}>
          <div style={{ width: "52px", height: "52px", borderRadius: "16px", background: "linear-gradient(135deg,#ff6347,#ff9800)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "26px", margin: "0 auto 12px" }}>🍽</div>
          <h2 style={{ color: "white", margin: 0, fontSize: "22px", fontWeight: "800" }}>Takeaway Platform</h2>
          <p style={{ color: "#888", fontSize: "13px", marginTop: "4px" }}>Multi-shop ordering system</p>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", background: "rgba(255,255,255,0.06)", borderRadius: "10px", padding: "4px", marginBottom: "24px" }}>
          {TABS.map((t) => (
            <button key={t.id} onClick={() => { setTab(t.id); setError(""); setSuccess(""); reset(); }} style={{
              flex: 1, padding: "8px 4px", borderRadius: "8px", border: "none", cursor: "pointer", fontSize: "12px", fontWeight: "600",
              background: tab === t.id ? "linear-gradient(135deg,#ff6347,#ff9800)" : "transparent",
              color: tab === t.id ? "white" : "#888",
            }}>{t.label}</button>
          ))}
        </div>

        {error   && <div style={alertStyle("#f44336")}>{error}</div>}
        {success && <div style={alertStyle("#4caf50")}>{success}</div>}

        {/* LOGIN */}
        {tab === "login" && (
          <form onSubmit={handleLogin}>
            <label style={labelSt}>Username</label>
            <input value={form.username} onChange={(e) => set("username", e.target.value)} required placeholder="Enter username" style={inputSt} />
            <label style={labelSt}>Password</label>
            <input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} required placeholder="Enter password" style={inputSt} />
            <button type="submit" disabled={loading} style={submitBtn}>{loading ? "Logging in..." : "Log In"}</button>
          </form>
        )}

        {/* CUSTOMER SIGN UP */}
        {tab === "register_customer" && (
          <form onSubmit={(e) => handleRegister(e, "/api/register_customer")}>
            <label style={labelSt}>Full Name</label>
            <input value={form.name} onChange={(e) => set("name", e.target.value)} required placeholder="Your full name" style={inputSt} />
            <label style={labelSt}>Phone Number</label>
            <input value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="e.g. 9876543210" style={inputSt} />
            <label style={labelSt}>Username</label>
            <input value={form.username} onChange={(e) => set("username", e.target.value)} required placeholder="Choose a username" style={inputSt} />
            <label style={labelSt}>Password</label>
            <input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} required placeholder="Choose a password" style={inputSt} />
            <label style={labelSt}>Confirm Password</label>
            <input type="password" value={form.confirm} onChange={(e) => set("confirm", e.target.value)} required placeholder="Repeat password" style={inputSt} />
            <button type="submit" disabled={loading} style={submitBtn}>{loading ? "Creating..." : "Create Account"}</button>
          </form>
        )}

        {/* SHOP OWNER REGISTER */}
        {tab === "register_shop" && (
          <form onSubmit={(e) => handleRegister(e, "/api/register_shop_owner")}>
            <label style={labelSt}>Shop Owner Username</label>
            <input value={form.username} onChange={(e) => set("username", e.target.value)} required placeholder="Choose a username" style={inputSt} />
            <label style={labelSt}>Password</label>
            <input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} required placeholder="Choose a password" style={inputSt} />
            <label style={labelSt}>Confirm Password</label>
            <input type="password" value={form.confirm} onChange={(e) => set("confirm", e.target.value)} required placeholder="Repeat password" style={inputSt} />
            <button type="submit" disabled={loading} style={submitBtn}>{loading ? "Registering..." : "Create Shop Account"}</button>
          </form>
        )}
      </div>
    </div>
  );
}

const labelSt   = { display: "block", color: "#888", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: "6px", marginTop: "14px" };
const inputSt   = { width: "100%", padding: "11px 14px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.07)", color: "white", fontSize: "14px", outline: "none", boxSizing: "border-box" };
const submitBtn = { width: "100%", padding: "13px", marginTop: "20px", borderRadius: "12px", border: "none", background: "linear-gradient(135deg,#ff6347,#ff9800)", color: "white", fontWeight: "700", fontSize: "15px", cursor: "pointer", boxShadow: "0 6px 20px rgba(255,99,71,0.4)" };
const alertStyle = (color) => ({ background: `${color}22`, border: `1px solid ${color}55`, color: color === "#f44336" ? "#ef9a9a" : "#a5d6a7", padding: "10px 14px", borderRadius: "8px", fontSize: "13px", marginBottom: "12px" });
