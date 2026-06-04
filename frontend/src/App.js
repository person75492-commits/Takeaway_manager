import React, { useState, useEffect } from "react";
import Login from "./components/Login";
import ShopOwner from "./components/ShopOwner";
import Customer from "./components/Customer";
import SuperAdmin from "./components/SuperAdmin";
import Landing from "./components/Landing";
import "./App.css";

// pages: "landing" | "login" | "shop_owner" | "customer"
function getInitialPage() {
  return localStorage.getItem("page") || "landing";
}

export default function App() {
  const [page, setPage]         = useState(getInitialPage);
  const [profile, setProfile]   = useState({ name: "", phone: "" });
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // verify server session is still alive
    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.role) {
          const p = d.role === "shop_owner" ? "shop_owner" : d.role === "superadmin" ? "superadmin" : "customer";
          setPage(p);
          setProfile({ name: d.name || "", phone: d.phone || "" });
          localStorage.setItem("page", p);
        } else {
          const current = localStorage.getItem("page");
          if (["shop_owner","customer","superadmin"].includes(current)) {
            setPage("login");
            localStorage.setItem("page", "login");
          }
        }
      })
      .catch(() => {
        // server unreachable — keep current page as-is
      })
      .finally(() => setChecking(false));
  }, []);

  const navigate = (p) => {
    setPage(p);
    localStorage.setItem("page", p);
  };

  const handleLogin = (role, name, phone) => {
    const p = role === "shop_owner" ? "shop_owner" : role === "superadmin" ? "superadmin" : "customer";
    setProfile({ name: name || "", phone: phone || "" });
    navigate(p);
  };

  const handleLogout = async () => {
    await fetch("/logout", { method: "POST" });
    setProfile({ name: "", phone: "" });
    navigate("login");
  };

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", background: "#05051a", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "#ff6347", fontSize: "32px" }}>🍽</div>
      </div>
    );
  }

  if (page === "landing")    return <Landing onEnter={() => navigate("login")} />;
  if (page === "login")      return <Login onLogin={handleLogin} />;
  if (page === "shop_owner") return <ShopOwner onLogout={handleLogout} />;
  if (page === "superadmin") return <SuperAdmin onLogout={handleLogout} />;
  return <Customer onLogout={handleLogout} profile={profile} />;
}
