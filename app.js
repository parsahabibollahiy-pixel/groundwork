
const $ = id => document.getElementById(id);

let peer = null;
let connection = null;
let myName = "دوست";

function status(text) {
    $("status").textContent = text;
}

function error(text) {
    $("error").textContent = text;
}

function newCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function addMessage(name, text, mine = false) {
    const box = $("messages");

    const message = document.createElement("div");
    message.className = mine ? "mine" : "other";

    const title = document.createElement("b");
    title.textContent = name;

    const content = document.createElement("p");
    content.textContent = text;

    message.append(title, content);
    box.appendChild(message);
    box.scrollTop = box.scrollHeight;
}

function connect(conn) {
    connection = conn;

    conn.on("open", () => {
        $("setup").hidden = true;
        $("chat").hidden = false;
        status("متصل");
        conn.send({ type: "name", name: myName });
    });

    conn.on("data", data => {
        if (data.type === "name") {
            $("partner").textContent = "متصل به " + data.name;
        }

        if (data.type === "message") {
            addMessage(data.name, data.text);
        }
    });

    conn.on("close", () => {
        status("قطع اتصال");
    });
}

$("create").onclick = () => {
    error("");
    myName = $("nickname").value.trim() || "میزبان";

    const code = newCode();

    peer = new Peer("groundwork-" + code.toLowerCase());

    peer.on("open", () => {
        $("hostArea").hidden = false;
        $("roomCode").textContent = code;
        status("منتظر دوستت");
    });

    peer.on("connection", connect);

    peer.on("error", () => {
        error("ساخت اتاق ناموفق بود. دوباره امتحان کن.");
    });
};

$("copy").onclick = () => {
    navigator.clipboard.writeText($("roomCode").textContent);
};

$("join").onclick = () => {
    error("");

    myName = $("nickname").value.trim() || "مهمان";

    const code = $("joinCode").value.trim().toLowerCase();

    if (code.length !== 6) {
        error("کد باید ۶ حرف یا عدد باشد.");
        return;
    }

    peer = new Peer();

    peer.on("open", () => {
        const conn = peer.connect("groundwork-" + code);
        connect(conn);
    });

    peer.on("error", () => {
        error("اتصال برقرار نشد. کد را بررسی کن.");
    });
};

$("sendForm").onsubmit = event => {
    event.preventDefault();

    const text = $("message").value.trim();

    if (!text || !connection || !connection.open) return;

    connection.send({
        type: "message",
        name: myName,
        text: text
    });

    addMessage("من", text, true);
    $("message").value = "";
};

$("close").onclick = () => {
    if (connection) connection.close();
    if (peer) peer.destroy();

    location.reload();
};
