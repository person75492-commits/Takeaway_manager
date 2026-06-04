from flask import Flask, request, session, jsonify, send_file
import pandas as pd
import uuid
import json
import os
import joblib
import re
from datetime import datetime

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    from twilio.rest import Client as TwilioClient
except ImportError:
    TwilioClient = None

app = Flask(__name__, static_folder="frontend/build", static_url_path="/")
app.secret_key = os.environ.get("SECRET_KEY", "your_secret_key")

TWILIO_SID    = os.environ.get("TWILIO_SID", "")
TWILIO_AUTH   = os.environ.get("TWILIO_AUTH", "")
TWILIO_NUMBER = os.environ.get("TWILIO_NUMBER", "")

twilio_client = TwilioClient(TWILIO_SID, TWILIO_AUTH) if (TwilioClient and TWILIO_SID and TWILIO_AUTH) else None
print(f"[SMS] Twilio ready: {twilio_client is not None}")

ORDERS_FILE = "orders.json"
SHOPS_FILE  = "shops.json"
USERS_FILE  = "users.json"

COMPLEXITY_MAP = {"Fries": 1, "Salad": 1, "Burger": 2, "Pasta": 2, "Pizza": 3}

SPELLING_MAP = {
    "soru": "sooru", "sooru": "sooru", "sapdu": "sapadu", "sapadu": "sapadu",
    "saapadu": "sapadu", "sapda": "sapadu", "foodd": "food", "foood": "food",
    "fod": "food", "menue": "menu", "menyu": "menu", "piza": "pizza",
    "berger": "burger", "pastaa": "pasta", "frise": "fries", "salat": "salad",
}

try:
    model = joblib.load("prep_time_model.pkl")
except Exception:
    model = None

# ── file helpers ──────────────────────────────────────────────────────────────

def load_json(path):
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return []

def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=4, ensure_ascii=False)

def load_orders(): return load_json(ORDERS_FILE)
def save_orders(o): save_json(ORDERS_FILE, o)
def load_shops():  return load_json(SHOPS_FILE)
def save_shops(s): save_json(SHOPS_FILE, s)
def load_users():  return load_json(USERS_FILE)
def save_users(u): save_json(USERS_FILE, u)

def init_defaults():
    """Seed default superadmin and customer accounts if users.json is empty."""
    users = load_users()
    if not any(u["username"] == "superadmin" for u in users):
        users.append({"username": "superadmin", "password": "super123", "role": "superadmin"})
    if not any(u["username"] == "customer" for u in users):
        users.append({"username": "customer", "password": "cust123", "role": "customer"})
    save_users(users)

init_defaults()

# ── messaging ─────────────────────────────────────────────────────────────────

def send_message(to_number, message):
    if not twilio_client or not to_number:
        return
    if not to_number.startswith("+"):
        to_number = "+91" + to_number.strip()
    for prefix, label in [("", "SMS"), (f"whatsapp:{TWILIO_NUMBER}", "WhatsApp")]:
        try:
            frm = prefix if prefix else TWILIO_NUMBER
            to  = f"whatsapp:{to_number}" if label == "WhatsApp" else to_number
            twilio_client.messages.create(body=message, from_=frm, to=to)
            print(f"[{label}] Sent to {to_number}")
        except Exception as e:
            print(f"[{label}] Failed: {e}")

# ── ML helpers ────────────────────────────────────────────────────────────────

def predict_prep_time(num_items, queue_len, complexity):
    if model:
        X = pd.DataFrame([[num_items, queue_len, complexity]],
                         columns=["number_of_items", "queue_length", "complexity_level"])
        return round(float(model.predict(X)[0]), 2)
    return 10

def normalize_input(text):
    return " ".join(SPELLING_MAP.get(w, w) for w in text.split())

def detect_language(text):
    if re.search(r"[\u0B80-\u0BFF]", text):
        return "tamil"
    if any(w in text for w in ["sooru", "sapadu", "enna", "iruka"]):
        return "tanglish"
    return "english"

# ── auth ──────────────────────────────────────────────────────────────────────

@app.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = data.get("username", "").strip().lower()
    password = data.get("password", "").strip()
    users = load_users()
    user = next((u for u in users if u["username"] == username and u["password"] == password), None)
    if user:
        if user.get("suspended"):
            return jsonify({"success": False, "message": "Account suspended. Contact admin."}), 403
        session["username"] = username
        session["role"] = user["role"]
        session["display_name"] = user.get("name", "")
        session["phone"] = user.get("phone", "")
        # attach shop_id for shop owners
        shops = load_shops()
        shop = next((s for s in shops if s.get("owner") == username), None)
        if shop:
            session["shop_id"] = shop["shop_id"]
        return jsonify({"success": True, "role": user["role"], "name": user.get("name",""), "phone": user.get("phone","")})
    return jsonify({"success": False, "message": "Invalid credentials"}), 401

@app.route("/api/register_shop_owner", methods=["POST"])
def register_shop_owner():
    data = request.get_json(silent=True) or {}
    username = data.get("username", "").strip().lower()
    password = data.get("password", "").strip()
    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400
    users = load_users()
    if any(u["username"] == username for u in users):
        return jsonify({"error": "Username already taken"}), 400
    users.append({"username": username, "password": password, "role": "shop_owner"})
    save_users(users)
    return jsonify({"success": True})

@app.route("/api/register_customer", methods=["POST"])
def register_customer():
    data = request.get_json(silent=True) or {}
    username = data.get("username", "").strip().lower()
    password = data.get("password", "").strip()
    name     = data.get("name", "").strip()
    phone    = data.get("phone", "").strip()
    if not username or not password:
        return jsonify({"error": "Username and password required"}), 400
    users = load_users()
    if any(u["username"] == username for u in users):
        return jsonify({"error": "Username already taken"}), 400
    users.append({"username": username, "password": password, "role": "customer", "name": name, "phone": phone})
    save_users(users)
    return jsonify({"success": True})

@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"success": True})

@app.route("/api/me")
def me():
    role = session.get("role")
    if role:
        return jsonify({"role": role, "name": session.get("display_name",""), "phone": session.get("phone","")})
    return jsonify({"role": None})

# ── shop management (shop owner) ──────────────────────────────────────────────

def require_shop_owner():
    if session.get("role") != "shop_owner":
        return jsonify({"error": "Unauthorized"}), 403
    return None

@app.route("/api/upload_image", methods=["POST"])
def upload_image():
    if session.get("role") not in ["shop_owner", "superadmin"]:
        return jsonify({"error": "Unauthorized"}), 403
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400
    # allow common image types
    allowed = {"png", "jpg", "jpeg", "gif", "webp"}
    ext = file.filename.rsplit(".", 1)[-1].lower()
    if ext not in allowed:
        return jsonify({"error": "File type not allowed"}), 400
    upload_dir = os.path.join("static", "uploads")
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"{uuid.uuid4()}.{ext}"
    file.save(os.path.join(upload_dir, filename))
    return jsonify({"success": True, "url": f"/static/uploads/{filename}"})

@app.route("/api/my_shop", methods=["GET"])
def get_my_shop():
    err = require_shop_owner()
    if err: return err
    shops = load_shops()
    shop = next((s for s in shops if s.get("owner") == session["username"]), None)
    return jsonify({"shop": shop})

@app.route("/api/my_shop", methods=["POST"])
def save_my_shop():
    err = require_shop_owner()
    if err: return err
    data = request.get_json(silent=True) or {}
    shops = load_shops()
    existing = next((s for s in shops if s.get("owner") == session["username"]), None)
    if existing:
        existing["name"]        = data.get("name", existing["name"])
        existing["description"] = data.get("description", existing.get("description", ""))
        existing["image"]       = data.get("image", existing.get("image", ""))
        existing["category"]    = data.get("category", existing.get("category", ""))
    else:
        shop_id = str(uuid.uuid4())
        shops.append({
            "shop_id":     shop_id,
            "owner":       session["username"],
            "name":        data.get("name", "My Shop"),
            "description": data.get("description", ""),
            "image":       data.get("image", ""),
            "category":    data.get("category", ""),
            "menu":        [],
        })
        session["shop_id"] = shop_id
    save_shops(shops)
    return jsonify({"success": True})

@app.route("/api/my_shop/menu", methods=["POST"])
def update_menu():
    err = require_shop_owner()
    if err: return err
    data = request.get_json(silent=True) or {}
    items = data.get("menu", [])   # [{name, price, image, complexity}]
    shops = load_shops()
    shop = next((s for s in shops if s.get("owner") == session["username"]), None)
    if not shop:
        return jsonify({"error": "Create your shop first"}), 400
    shop["menu"] = items
    save_shops(shops)
    return jsonify({"success": True})

@app.route("/api/my_orders")
def my_orders():
    err = require_shop_owner()
    if err: return err

    # resolve shop_id from session or look it up
    shop_id = session.get("shop_id")
    if not shop_id:
        shops = load_shops()
        shop  = next((s for s in shops if s.get("owner") == session["username"]), None)
        if not shop:
            # owner hasn't created a shop yet — return empty
            return jsonify({"orders": [], "total": 0, "page": 1, "total_pages": 1, "no_shop": True})
        shop_id = shop["shop_id"]
        session["shop_id"] = shop_id

    page     = int(request.args.get("page", 1))
    per_page = 7
    # strictly filter by this shop's id only
    orders   = [o for o in load_orders() if o.get("shop_id") == shop_id]
    start    = (page - 1) * per_page
    return jsonify({
        "orders":      orders[start:start + per_page],
        "total":       len(orders),
        "page":        page,
        "total_pages": max(1, (len(orders) + per_page - 1) // per_page),
        "no_shop":     False,
    })

@app.route("/api/update_status", methods=["POST"])
def update_status():
    if session.get("role") not in ["shop_owner", "superadmin"]:
        return jsonify({"error": "Unauthorized"}), 403
    data     = request.get_json(silent=True) or {}
    order_id = data.get("order_id")
    action   = data.get("action")
    new_status = data.get("status")
    if not order_id:
        return jsonify({"error": "order_id required"}), 400
    orders = load_orders()
    for order in orders:
        if order.get("order_id") == order_id:
            if action == "delete":
                orders.remove(order)
                save_orders(orders)
                return jsonify({"success": True, "message": "Order deleted"})
            elif action == "save" and new_status:
                old_status = order.get("status")
                order["status"] = new_status
                save_orders(orders)
                phone = order.get("phone", "")
                shop_name = order.get("shop_name", "")
                if phone and old_status != new_status:
                    msgs = {
                        "Ready":     f"Hi {order['name']}, your order at {shop_name} is READY! Please collect it.",
                        "Cancelled": f"Hi {order['name']}, your order at {shop_name} has been cancelled.",
                        "Preparing": f"Hi {order['name']}, your order at {shop_name} is being prepared.",
                    }
                    if new_status in msgs:
                        send_message(phone, msgs[new_status])
                return jsonify({"success": True, "message": f"Status updated to {new_status}"})
    return jsonify({"error": "Order not found"}), 404

@app.route("/api/delete_range", methods=["POST"])
def delete_range():
    if session.get("role") not in ["shop_owner", "superadmin"]:
        return jsonify({"error": "Unauthorized"}), 403
    data = request.get_json(silent=True) or {}
    shop_id = session.get("shop_id")
    try:
        start = int(data.get("start", 0)) - 1
        end   = int(data.get("end", 0)) - 1
        all_orders   = load_orders()
        shop_orders  = [o for o in all_orders if o.get("shop_id") == shop_id]
        other_orders = [o for o in all_orders if o.get("shop_id") != shop_id]
        if 0 <= start <= end < len(shop_orders):
            del shop_orders[start:end + 1]
            save_orders(other_orders + shop_orders)
            return jsonify({"success": True})
        return jsonify({"error": "Invalid range"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route("/api/download_excel")
def download_excel():
    if session.get("role") not in ["shop_owner", "superadmin"]:
        return jsonify({"error": "Unauthorized"}), 403
    shop_id = session.get("shop_id")
    orders  = [o for o in load_orders() if o.get("shop_id") == shop_id]
    if orders:
        pd.DataFrame(orders).to_excel("orders.xlsx", index=False)
    file_path = os.path.join(os.getcwd(), "orders.xlsx")
    if not os.path.exists(file_path):
        return jsonify({"error": "No orders yet"}), 404
    return send_file(file_path, as_attachment=True)

# ── customer ──────────────────────────────────────────────────────────────────

@app.route("/api/shops")
def api_shops():
    shops  = load_shops()
    orders = load_orders()
    result = []
    for s in shops:
        shop_orders = [o for o in orders if o.get("shop_id") == s["shop_id"] and o.get("status") != "Cancelled"]
        rated       = [o for o in shop_orders if o.get("rating")]
        avg_rating  = round(sum(o["rating"] for o in rated) / len(rated), 1) if rated else None
        result.append({
            "shop_id":     s["shop_id"],
            "name":        s["name"],
            "description": s.get("description", ""),
            "image":       s.get("image", ""),
            "category":    s.get("category", ""),
            "menu_count":  len(s.get("menu", [])),
            "is_open":     is_shop_open(s),
            "hours":       s.get("hours", {}),
            "avg_rating":  avg_rating,
            "rating_count": len(rated),
        })
    return jsonify({"shops": result})

@app.route("/api/shops/<shop_id>")
def api_shop_detail(shop_id):
    shops = load_shops()
    shop  = next((s for s in shops if s["shop_id"] == shop_id), None)
    if not shop:
        return jsonify({"error": "Shop not found"}), 404

    # calculate bestsellers for this shop
    orders     = load_orders()
    item_count = {}
    for order in orders:
        if order.get("shop_id") == shop_id and order.get("status") != "Cancelled":
            for item in order.get("items", []):
                item_count[item] = item_count.get(item, 0) + 1

    # top 3 items are bestsellers (minimum 1 order)
    bestsellers = []
    if item_count:
        sorted_items = sorted(item_count.items(), key=lambda x: x[1], reverse=True)
        top_count    = sorted_items[0][1]
        # mark items with at least 50% of top item's count, max 3
        bestsellers  = [item for item, count in sorted_items[:3] if count >= max(1, top_count * 0.5)]

    return jsonify({
        "shop_id":     shop["shop_id"],
        "name":        shop["name"],
        "description": shop.get("description", ""),
        "image":       shop.get("image", ""),
        "category":    shop.get("category", ""),
        "menu":        shop.get("menu", []),
        "bestsellers": bestsellers,
    })

@app.route("/api/place_order", methods=["POST"])
def place_order():
    data     = request.get_json(silent=True) or {}
    name     = data.get("name", "").strip().upper()
    items    = data.get("items", [])   # list of item names
    phone    = data.get("phone", "").strip()
    shop_id  = data.get("shop_id", "")

    if not name:   return jsonify({"error": "Name is required"}), 400
    if not items:  return jsonify({"error": "Select at least one item"}), 400
    if not shop_id: return jsonify({"error": "Shop not selected"}), 400

    shops = load_shops()
    shop  = next((s for s in shops if s["shop_id"] == shop_id), None)
    if not shop:
        return jsonify({"error": "Shop not found"}), 404

    menu_map = {item["name"]: item for item in shop.get("menu", [])}
    total_cost = round(sum(menu_map.get(i, {}).get("price", 0) for i in items), 2)
    complexity = max((menu_map.get(i, {}).get("complexity", 1) for i in items), default=1)

    all_orders   = load_orders()
    shop_orders  = [o for o in all_orders if o.get("shop_id") == shop_id]
    active_orders = [o for o in shop_orders if o.get("status") in ["Pending", "Preparing"]]
    queue_number  = len(active_orders) + 1

    base_prep     = predict_prep_time(len(items), queue_number, complexity)
    waiting_time  = sum(int(o.get("prep_time", 0)) for o in active_orders)
    effective_prep = waiting_time + int(base_prep)

    order_id  = str(uuid.uuid4())
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    all_orders.append({
        "order_id":          order_id,
        "shop_id":           shop_id,
        "shop_name":         shop["name"],
        "name":              name,
        "phone":             phone,
        "items":             items,
        "status":            "Pending",
        "prep_time":         base_prep,
        "effective_prep_time": effective_prep,
        "timestamp":         timestamp,
        "cost":              total_cost,
        "queue_number":      queue_number,
    })
    save_orders(all_orders)

    if phone:
        send_message(phone,
            f"Hi {name}, your order at {shop['name']} is confirmed!\n"
            f"Queue No: {queue_number}, Est. Time: {effective_prep} mins, Total: Rs.{total_cost}"
        )

    session["order_id"] = order_id
    session["name"]     = name

    return jsonify({
        "success":      True,
        "order_id":     order_id,
        "queue_number": queue_number,
        "prep_time":    effective_prep,
        "cost":         total_cost,
        "shop_name":    shop["name"],
    })

@app.route("/api/cancel_order", methods=["POST"])
def cancel_order():
    data     = request.get_json(silent=True) or {}
    order_id = data.get("order_id")
    if not order_id:
        return jsonify({"error": "order_id required"}), 400
    orders = load_orders()
    for order in orders:
        if order.get("order_id") == order_id:
            if order.get("status") == "Ready":
                return jsonify({"error": "Order is already ready, cannot cancel"}), 400
            if order.get("status") == "Cancelled":
                return jsonify({"error": "Order already cancelled"}), 400
            order["status"] = "Cancelled"
            save_orders(orders)
            phone = order.get("phone", "")
            if phone:
                send_message(phone, f"Hi {order['name']}, your order at {order.get('shop_name','')} has been cancelled.")
            return jsonify({"success": True})
    return jsonify({"error": "Order not found"}), 404
    order_id = session.get("order_id")
    if not order_id:
        return jsonify({"error": "No active order"}), 400
    orders  = load_orders()
    current = next((o for o in orders if o.get("order_id") == order_id), None)
    if not current:
        return jsonify({"error": "Order not found"}), 404
    if current.get("status") in ["Ready", "Completed", "Cancelled"]:
        return jsonify({"status": current["status"], "position": 0, "remaining_time": 0})
    shop_pending = [o for o in orders
                    if o.get("shop_id") == current.get("shop_id")
                    and o.get("status") not in ["Ready", "Completed", "Cancelled"]]
    try:
        position = shop_pending.index(current) + 1
    except ValueError:
        position = 1
    remaining = min((position - 1) * 7 + current.get("prep_time", 10), 60)
    return jsonify({"status": current["status"], "position": position, "remaining_time": remaining})

@app.route("/api/order_status", methods=["POST"])
def order_status():
    data    = request.get_json(silent=True) or {}
    query   = data.get("query", "").strip()
    shop_id = data.get("shop_id", "")
    orders  = load_orders()

    # if shop_id provided, search that shop first, then fall back to all orders
    shop_orders  = [o for o in orders if o.get("shop_id") == shop_id] if shop_id else []
    other_orders = [o for o in orders if o.get("shop_id") != shop_id] if shop_id else orders
    search_list  = shop_orders + other_orders  # shop-specific results take priority

    matches = []
    for order in search_list:
        if query.isdigit():
            match = str(order.get("queue_number", "")) == query
        else:
            match = order.get("name", "").strip().upper() == query.upper()
        if match:
            matches.append({
                "order_id":     order["order_id"],
                "name":         order["name"],
                "status":       order.get("status", "Unknown"),
                "queue_number": order.get("queue_number"),
                "items":        order.get("items", []),
                "cost":         order.get("cost", 0),
                "prep_time":    order.get("effective_prep_time", order.get("prep_time", "N/A")),
                "shop_name":    order.get("shop_name", ""),
                "timestamp":    order.get("timestamp", ""),
                "rating":       order.get("rating"),
            })

    if not matches:
        return jsonify({"found": False})
    if len(matches) == 1:
        return jsonify({"found": True, "multiple": False, **matches[0]})
    # multiple matches — return all so customer can pick
    return jsonify({"found": True, "multiple": True, "matches": matches})

# ── chatbot ───────────────────────────────────────────────────────────────────

def fuzzy_match(query, target):
    """Simple fuzzy match: check what % of query chars appear in target in order."""
    query  = query.lower().strip()
    target = target.lower().strip()
    if not query:
        return 0
    # exact / contains
    if query in target or target in query:
        return 1.0
    # character overlap ratio
    matches = 0
    t = list(target)
    for ch in query:
        if ch in t:
            matches += 1
            t.remove(ch)
    return matches / max(len(query), len(target))

def find_shop_from_text(text, shops):
    """Return best matching shop from user text, or None if score too low."""
    best_shop  = None
    best_score = 0
    for shop in shops:
        score = fuzzy_match(text, shop["name"])
        if score > best_score:
            best_score = score
            best_shop  = shop
    return best_shop if best_score >= 0.4 else None

def find_item_from_text(text, menu):
    """Return best matching menu item from user text."""
    best_item  = None
    best_score = 0
    for item in menu:
        score = fuzzy_match(text, item["name"])
        if score > best_score:
            best_score = score
            best_item  = item
    return best_item if best_score >= 0.4 else None

@app.route("/api/chatbot", methods=["POST"])
def chatbot():
    raw        = request.get_json(silent=True) or {}
    user_input = normalize_input(raw.get("message", "").strip().lower())
    shop_id    = raw.get("shop_id", "")
    orders     = load_orders()
    shops      = load_shops()

    # resolve current shop
    shop = next((s for s in shops if s["shop_id"] == shop_id), None)
    menu = shop.get("menu", []) if shop else []

    # ── detect if user is asking about a different shop by name ──
    mentioned_shop = find_shop_from_text(user_input, shops)
    if mentioned_shop and (not shop or mentioned_shop["shop_id"] != shop_id):
        shop    = mentioned_shop
        shop_id = shop["shop_id"]
        menu    = shop.get("menu", [])

    # ── greeting ──
    if any(w in user_input for w in ["hi", "hello", "vanakkam", "hey"]):
        name = shop["name"] if shop else "us"
        return jsonify({"reply": f"👋 Hello! Welcome to {name}.\nYou can ask me:\n• menu\n• queue status\n• cancel <your name>\n• price of <item>"})

    # ── menu ──
    menu_keywords = ["menu", "food", "item", "eat", "hungry", "available", "what", "show", "list",
                     "sooru", "sapadu", "saapadu", "enna", "iruka"]
    if any(kw in user_input for kw in menu_keywords):
        if shop and menu:
            menu_text = "\n".join(f"• {i['name']} — ₹{i['price']}" for i in menu)
            return jsonify({"reply": f"🍽 Menu at {shop['name']}:\n{menu_text}"})
        elif shop:
            return jsonify({"reply": f"{shop['name']} hasn't added menu items yet."})
        return jsonify({"reply": "Please select a shop first to see the menu."})

    # ── price of specific item ──
    if any(w in user_input for w in ["price", "cost", "how much", "rate", "vilai"]):
        if menu:
            matched = find_item_from_text(user_input, menu)
            if matched:
                return jsonify({"reply": f"💰 {matched['name']} costs ₹{matched['price']} at {shop['name']}."})
            return jsonify({"reply": f"I couldn't find that item. Type 'menu' to see all items at {shop['name']}."})
        return jsonify({"reply": "Please select a shop first."})

    # ── queue / wait time ──
    if any(w in user_input for w in ["queue", "wait", "position", "how long", "time", "neram"]):
        active = [o for o in orders if o.get("shop_id") == shop_id
                  and o["status"] not in ["Ready", "Cancelled"]]
        if not active:
            return jsonify({"reply": f"✅ No waiting at {shop['name'] if shop else 'this shop'} right now!"})
        est = len(active) * 7
        return jsonify({"reply": f"⏳ There are {len(active)} orders ahead.\nEstimated wait: ~{est} mins."})

    # ── order status by name ──
    if any(w in user_input for w in ["status", "my order", "order status", "ready", "en order"]):
        # try to extract a name from the message
        words = user_input.split()
        for order in reversed(load_orders()):
            if order.get("shop_id") == shop_id:
                for word in words:
                    if len(word) > 2 and fuzzy_match(word, order["name"]) >= 0.6:
                        return jsonify({"reply": f"📦 Order for {order['name']}:\nStatus: {order['status']}\nItems: {', '.join(order.get('items',[]))}\nQueue #{order.get('queue_number')}"})
        return jsonify({"reply": "Tell me your name and I'll check your order status."})

    # ── cancel ──
    if "cancel" in user_input:
        target = user_input.replace("cancel", "").strip()
        if not target:
            return jsonify({"reply": "Please tell me your name or queue number to cancel.\nExample: cancel John"})
        active = [o for o in orders if o.get("shop_id") == shop_id
                  and o["status"] not in ["Ready", "Cancelled"]]
        for i, order in enumerate(active):
            if fuzzy_match(target, order["name"]) >= 0.6 or str(i + 1) == target:
                if order["status"] == "Ready":
                    return jsonify({"reply": "❌ Order is already ready, cannot cancel."})
                order["status"] = "Cancelled"
                save_orders(orders)
                return jsonify({"reply": f"✅ Order cancelled for {order['name']}."})
        return jsonify({"reply": f"No active order found matching '{target}'."})

    # ── shop info ──
    if any(w in user_input for w in ["shop", "about", "where", "location", "open", "timing"]):
        if shop:
            return jsonify({"reply": f"🏪 {shop['name']}\n{shop.get('description','')}\nCategory: {shop.get('category','')}"})

    # ── item availability ──
    if menu:
        matched = find_item_from_text(user_input, menu)
        if matched:
            return jsonify({"reply": f"✅ Yes, {matched['name']} is available at {shop['name']} for ₹{matched['price']}!"})

    # ── fallback ──
    suggestions = "• menu — see all items\n• price of <item>\n• queue — wait time\n• cancel <name>\n• status"
    return jsonify({"reply": f"🤔 I didn't quite get that.\nHere's what I can help with:\n{suggestions}"})

# ── React SPA ─────────────────────────────────────────────────────────────────

# ── ratings ───────────────────────────────────────────────────────────────────

@app.route("/api/rate_order", methods=["POST"])
def rate_order():
    data     = request.get_json(silent=True) or {}
    order_id = data.get("order_id")
    rating   = data.get("rating")   # 1-5
    review   = data.get("review", "").strip()
    if not order_id or not rating:
        return jsonify({"error": "order_id and rating required"}), 400
    try:
        rating = int(rating)
        if not 1 <= rating <= 5:
            raise ValueError
    except ValueError:
        return jsonify({"error": "Rating must be 1-5"}), 400
    orders = load_orders()
    for order in orders:
        if order.get("order_id") == order_id:
            if order.get("status") not in ["Ready", "Completed"]:
                return jsonify({"error": "Can only rate completed orders"}), 400
            order["rating"] = rating
            order["review"] = review
            save_orders(orders)
            return jsonify({"success": True})
    return jsonify({"error": "Order not found"}), 404

# ── order history (customer) ──────────────────────────────────────────────────

@app.route("/api/my_order_history")
def my_order_history():
    username = session.get("username")
    if not username:
        return jsonify({"error": "Not logged in"}), 401
    # match by username stored in session
    orders = load_orders()
    # find orders by the logged-in customer's name (stored as display_name in session)
    display_name = session.get("display_name", "").upper()
    history = [o for o in orders if o.get("name", "").upper() == display_name]
    history.sort(key=lambda o: o.get("timestamp", ""), reverse=True)
    return jsonify({"history": history})

# ── superadmin ────────────────────────────────────────────────────────────────

def require_superadmin():
    if session.get("role") != "superadmin":
        return jsonify({"error": "Unauthorized"}), 403
    return None

@app.route("/api/admin/stats")
def admin_stats():
    err = require_superadmin()
    if err: return err
    shops  = load_shops()
    orders = load_orders()
    users  = load_users()
    total_revenue = sum(o.get("cost", 0) for o in orders if o.get("status") != "Cancelled")
    return jsonify({
        "total_shops":    len(shops),
        "total_orders":   len(orders),
        "total_customers": len([u for u in users if u["role"] == "customer"]),
        "total_owners":   len([u for u in users if u["role"] == "shop_owner"]),
        "total_revenue":  round(total_revenue, 2),
        "pending_orders": len([o for o in orders if o.get("status") == "Pending"]),
    })

@app.route("/api/admin/shops")
def admin_shops():
    err = require_superadmin()
    if err: return err
    shops  = load_shops()
    orders = load_orders()
    users  = load_users()
    result = []
    for shop in shops:
        shop_orders  = [o for o in orders if o.get("shop_id") == shop["shop_id"]]
        revenue      = sum(o.get("cost", 0) for o in shop_orders if o.get("status") != "Cancelled")
        owner_user   = next((u for u in users if u["username"] == shop.get("owner")), {})
        result.append({
            "shop_id":     shop["shop_id"],
            "name":        shop["name"],
            "owner":       shop.get("owner"),
            "category":    shop.get("category", ""),
            "menu_count":  len(shop.get("menu", [])),
            "order_count": len(shop_orders),
            "revenue":     round(revenue, 2),
            "suspended":   owner_user.get("suspended", False),
        })
    return jsonify({"shops": result})

@app.route("/api/admin/all_orders")
def admin_all_orders():
    err = require_superadmin()
    if err: return err
    page     = int(request.args.get("page", 1))
    per_page = 10
    orders   = list(reversed(load_orders()))
    start    = (page - 1) * per_page
    return jsonify({
        "orders":      orders[start:start + per_page],
        "total":       len(orders),
        "total_pages": max(1, (len(orders) + per_page - 1) // per_page),
    })

@app.route("/api/admin/delete_shop", methods=["POST"])
def admin_delete_shop():
    err = require_superadmin()
    if err: return err
    data    = request.get_json(silent=True) or {}
    shop_id = data.get("shop_id")
    shops   = load_shops()
    shops   = [s for s in shops if s["shop_id"] != shop_id]
    save_shops(shops)
    # also remove orders for this shop
    orders = [o for o in load_orders() if o.get("shop_id") != shop_id]
    save_orders(orders)
    return jsonify({"success": True})

@app.route("/api/admin/suspend_owner", methods=["POST"])
def admin_suspend_owner():
    err = require_superadmin()
    if err: return err
    data     = request.get_json(silent=True) or {}
    username = data.get("username")
    suspend  = data.get("suspend", True)
    users    = load_users()
    for user in users:
        if user["username"] == username:
            user["suspended"] = suspend
            break
    save_users(users)
    return jsonify({"success": True})

# ── React SPA ─────────────────────────────────────────────────────────────────

# ── opening hours & availability ──────────────────────────────────────────────

@app.route("/api/my_shop/hours", methods=["POST"])
def save_hours():
    err = require_shop_owner()
    if err: return err
    data  = request.get_json(silent=True) or {}
    shops = load_shops()
    shop  = next((s for s in shops if s.get("owner") == session["username"]), None)
    if not shop: return jsonify({"error": "Shop not found"}), 404
    shop["hours"] = data.get("hours", {})   # {"open": "09:00", "close": "22:00", "enabled": true}
    save_shops(shops)
    return jsonify({"success": True})

@app.route("/api/my_shop/availability", methods=["POST"])
def save_availability():
    err = require_shop_owner()
    if err: return err
    data  = request.get_json(silent=True) or {}
    shops = load_shops()
    shop  = next((s for s in shops if s.get("owner") == session["username"]), None)
    if not shop: return jsonify({"error": "Shop not found"}), 404
    # data = {"item_name": true/false, ...}
    avail = data.get("availability", {})
    for item in shop.get("menu", []):
        if item["name"] in avail:
            item["available"] = avail[item["name"]]
    save_shops(shops)
    return jsonify({"success": True})

def is_shop_open(shop):
    hours = shop.get("hours", {})
    if not hours.get("enabled", False):
        return True   # no hours set = always open
    try:
        now   = datetime.now().strftime("%H:%M")
        return hours.get("open","00:00") <= now <= hours.get("close","23:59")
    except Exception:
        return True

# ── favourites ────────────────────────────────────────────────────────────────

@app.route("/api/favourites", methods=["GET"])
def get_favourites():
    username = session.get("username")
    if not username: return jsonify({"favourites": []})
    users = load_users()
    user  = next((u for u in users if u["username"] == username), {})
    return jsonify({"favourites": user.get("favourites", [])})

@app.route("/api/favourites", methods=["POST"])
def toggle_favourite():
    username = session.get("username")
    if not username: return jsonify({"error": "Not logged in"}), 401
    data      = request.get_json(silent=True) or {}
    shop_id   = data.get("shop_id")
    item_name = data.get("item_name")
    key       = f"{shop_id}::{item_name}"
    users     = load_users()
    user      = next((u for u in users if u["username"] == username), None)
    if not user: return jsonify({"error": "User not found"}), 404
    favs = user.get("favourites", [])
    if key in favs:
        favs.remove(key)
        action = "removed"
    else:
        favs.append(key)
        action = "added"
    user["favourites"] = favs
    save_users(users)
    return jsonify({"success": True, "action": action, "favourites": favs})

# ── revenue chart ─────────────────────────────────────────────────────────────

@app.route("/api/my_revenue_chart")
def revenue_chart():
    err = require_shop_owner()
    if err: return err
    shop_id = session.get("shop_id")
    if not shop_id:
        shops = load_shops()
        shop  = next((s for s in shops if s.get("owner") == session["username"]), None)
        if shop: shop_id = shop["shop_id"]
    orders = [o for o in load_orders()
              if o.get("shop_id") == shop_id and o.get("status") != "Cancelled"]
    # last 7 days
    from datetime import timedelta
    today  = datetime.now().date()
    days   = [(today - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(6, -1, -1)]
    daily  = {d: {"revenue": 0, "orders": 0} for d in days}
    for order in orders:
        ts = order.get("timestamp", "")[:10]
        if ts in daily:
            daily[ts]["revenue"] += order.get("cost", 0)
            daily[ts]["orders"]  += 1
    return jsonify({"chart": [{"date": d, **daily[d]} for d in days]})

# ── reorder ───────────────────────────────────────────────────────────────────

@app.route("/api/last_order")
def last_order():
    username = session.get("username")
    if not username: return jsonify({"order": None})
    display_name = session.get("display_name", "").upper()
    orders = [o for o in load_orders()
              if o.get("name", "").upper() == display_name
              and o.get("status") not in ["Cancelled"]]
    if not orders: return jsonify({"order": None})
    orders.sort(key=lambda o: o.get("timestamp", ""), reverse=True)
    last = orders[0]
    return jsonify({"order": {
        "shop_id":   last.get("shop_id"),
        "shop_name": last.get("shop_name"),
        "items":     last.get("items", []),
    }})

# ── shop open status (public) ─────────────────────────────────────────────────

@app.route("/api/shops/<shop_id>/status")
def shop_open_status(shop_id):
    shops = load_shops()
    shop  = next((s for s in shops if s["shop_id"] == shop_id), None)
    if not shop: return jsonify({"open": True})
    return jsonify({"open": is_shop_open(shop), "hours": shop.get("hours", {})})

# ── React SPA (real) ──────────────────────────────────────────────────────────

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_react(path):
    build_dir = app.static_folder
    file_path = os.path.join(build_dir, path)
    if path and os.path.exists(file_path):
        return send_file(file_path)
    index_path = os.path.join(build_dir, "index.html")
    if os.path.exists(index_path):
        return send_file(index_path)
    return jsonify({"error": "Run: cd frontend && npm run build"}), 404

if __name__ == "__main__":
    app.run(debug=True)
