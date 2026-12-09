
const client = new Appwrite.Client()
    .setEndpoint("https://fra.cloud.appwrite.io/v1")
    .setProject("6b1830d10027f40a664a");

const account = new Appwrite.Account(client);
const tablesDB = new Appwrite.TablesDB(client);

const ID = Appwrite.ID;
const Query = Appwrite.Query;
const Permission = Appwrite.Permission;
const Role = Appwrite.Role;

const DB = "6b1833ed0030a6d97ed1";
const PROFILES = "profiles";
const CONTACTS = "contacts";
const MESSAGES = "6b18351e001913351b20";

const $ = id => document.getElementById(id);

let currentUser = null;
let currentContact = null;
let isLogin = false;
let messageTimer = null;
let loadingMessages = false;

function showMessage(id, text, success = false) {
    const element = $(id);
    element.textContent = text;
    element.style.color = success ? "#65d68b" : "#ff7777";
}

function showScreen(screen) {
    $("authScreen").hidden = screen !== "auth";
    $("mainScreen").hidden = screen !== "main";
}

function setAuthMode(login) {
    isLogin = login;

    $("authNameWrap").hidden = login;
    $("authSubmit").textContent = login ? "ورود" : "ثبت‌نام";
    $("authSwitch").textContent = login
        ? "حساب ندارم؛ ثبت‌نام"
        : "حساب دارم؛ ورود";

    showMessage("authMessage", "");
}

$("authSwitch").onclick = () => {
    setAuthMode(!isLogin);
};

$("authSubmit").onclick = async () => {
    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
        showMessage("authMessage", "ایمیل و رمز عبور را وارد کن.");
        return;
    }

    const button = $("authSubmit");
    button.disabled = true;

    try {
        if (isLogin) {
            await account.createEmailPasswordSession({
                email,
                password
            });
            await startApp();
        } else {
            const displayName = $("displayName").value.trim();
            const username = $("username").value.trim().toLowerCase();

            if (!displayName || !username) {
                throw new Error("نام نمایشی و نام کاربری را وارد کن.");
            }

            if (!/^[a-z0-9_]{3,30}$/.test(username)) {
                throw new Error(
                    "نام کاربری باید ۳ تا ۳۰ حرف انگلیسی، عدد یا _ باشد."
                );
            }

            await account.create({
                userId: ID.unique(),
                email,
                password,
                name: displayName
            });

            await account.createEmailPasswordSession({
                email,
                password
            });

            const user = await account.get();

            await tablesDB.createRow({
                databaseId: DB,
                tableId: PROFILES,
                rowId: ID.unique(),
                data: {
                    userId: user.$id,
                    username,
                    displayName
                },
                permissions: [
                    Permission.read(Role.users()),
                    Permission.update(Role.user(user.$id)),
                    Permission.delete(Role.user(user.$id))
                ]
            });

            await startApp();
        }
    } catch (error) {
        showMessage("authMessage", error.message || "خطایی رخ داد.");
    } finally {
        button.disabled = false;
    }
};

async function startApp() {
    currentUser = await account.get();

    $("currentUser").textContent = currentUser.name;

    showScreen("main");

    await loadContacts();
}

async function loadContacts() {
    const result = await tablesDB.listRows({
        databaseId: DB,
        tableId: CONTACTS,
        queries: [
            Query.equal("ownerId", currentUser.$id),
            Query.limit(100)
        ]
    });

    const container = $("contactsList");
    container.replaceChildren();

    result.rows.forEach(contact => {
        const button = document.createElement("button");

        button.className = "contact";
        button.textContent = contact.contactName || "مخاطب";

        if (
            currentContact &&
            currentContact.contactId === contact.contactId
        ) {
            button.classList.add("active");
        }

        button.onclick = () => selectContact(contact);

        container.appendChild(button);
    });
}

$("addContactForm").onsubmit = async event => {
    event.preventDefault();

    const username = $("newContactUsername")
        .value.trim().toLowerCase();

    if (!username) {
        showMessage("addContactMessage", "اول نام کاربری دوستت را وارد کن.");
        return;
    }

    try {
        const result = await tablesDB.listRows({
            databaseId: DB,
            tableId: PROFILES,
            queries: [
                Query.equal("username", username),
                Query.limit(1)
            ]
        });

        if (result.rows.length === 0) {
            throw new Error("این نام کاربری پیدا نشد.");
        }

        const profile = result.rows[0];

        if (profile.userId === currentUser.$id) {
            throw new Error("نمی‌توانی خودت را اضافه کنی.");
        }

        const existing = await tablesDB.listRows({
            databaseId: DB,
            tableId: CONTACTS,
            queries: [
                Query.equal("ownerId", currentUser.$id),
                Query.equal("contactId", profile.userId),
                Query.limit(1)
            ]
        });

        if (existing.rows.length > 0) {
            throw new Error("این مخاطب قبلاً اضافه شده است.");
        }

        await tablesDB.createRow({
            databaseId: DB,
            tableId: CONTACTS,
            rowId: ID.unique(),
            data: {
                ownerId: currentUser.$id,
                contactId: profile.userId,
                contactName: profile.displayName
            },
            permissions: [
                Permission.read(Role.user(currentUser.$id)),
                Permission.update(Role.user(currentUser.$id)),
                Permission.delete(Role.user(currentUser.$id))
            ]
        });

        $("newContactUsername").value = "";

        showMessage(
            "addContactMessage",
            "مخاطب اضافه شد.",
            true
        );

        await loadContacts();

    } catch (error) {
        showMessage(
            "addContactMessage",
            error.message || "افزودن مخاطب ناموفق بود."
        );
    }
};

async function selectContact(contact) {
    currentContact = contact;

    $("chatTitle").textContent = contact.contactName;
    $("chatSubtitle").textContent = "گفت‌وگوی خصوصی";

    $("messageInput").disabled = false;
    $("sendButton").disabled = false;

    await loadContacts();
    await loadMessages();

    if (messageTimer) clearInterval(messageTimer);

    messageTimer = setInterval(loadMessages, 3000);
}

function addMessage(message) {
    const box = $("messages");

    const item = document.createElement("div");

    item.className =
        "message " +
        (message.senderId === currentUser.$id ? "mine" : "other");

    const content = document.createElement("p");
    content.textContent = message.text;

    const time = document.createElement("small");
    time.textContent = new Date(
        message.$createdAt
    ).toLocaleString("fa-IR");

    item.append(content, time);
    box.appendChild(item);
}

async function loadMessages() {
    if (!currentContact || loadingMessages) return;

    loadingMessages = true;

    try {
        const first = await tablesDB.listRows({
            databaseId: DB,
            tableId: MESSAGES,
            queries: [
                Query.equal("senderId", currentUser.$id),
                Query.equal("receiverId", currentContact.contactId),
                Query.limit(100)
            ]
        });

        const second = await tablesDB.listRows({
            databaseId: DB,
            tableId: MESSAGES,
            queries: [
                Query.equal("senderId", currentContact.contactId),
                Query.equal("receiverId", currentUser.$id),
                Query.limit(100)
            ]
        });

        const all = [...first.rows, ...second.rows];

        all.sort((a, b) =>
            new Date(a.$createdAt) - new Date(b.$createdAt)
        );

        const box = $("messages");
        box.replaceChildren();

        all.forEach(addMessage);

        box.scrollTop = box.scrollHeight;

    } catch (error) {
        console.error("Message loading error:", error);
    } finally {
        loadingMessages = false;
    }
}

$("sendForm").onsubmit = async event => {
    event.preventDefault();

    if (!currentContact) return;

    const text = $("messageInput").value.trim();

    if (!text) return;

    $("sendButton").disabled = true;

    try {
        await tablesDB.createRow({
            databaseId: DB,
            tableId: MESSAGES,
            rowId: ID.unique(),
            data: {
                senderId: currentUser.$id,
                receiverId: currentContact.contactId,
                text,
                createdAt: new Date().toISOString()
            },
            permissions: [
                Permission.read(Role.user(currentUser.$id)),
                Permission.read(Role.user(currentContact.contactId)),
                Permission.update(Role.user(currentUser.$id)),
                Permission.delete(Role.user(currentUser.$id))
            ]
        });

        $("messageInput").value = "";

        await loadMessages();

    } catch (error) {
        alert("ارسال پیام ناموفق بود: " + error.message);
    } finally {
        $("sendButton").disabled = false;
    }
};

$("logoutBtn").onclick = async () => {
    try {
        if (messageTimer) clearInterval(messageTimer);

        await account.deleteSession({
            sessionId: "current"
        });

        currentUser = null;
        currentContact = null;

        showScreen("auth");
        setAuthMode(true);

    } catch (error) {
        alert("خروج ناموفق بود: " + error.message);
    }
};

async function initialize() {
    try {
        await startApp();
    } catch {
        showScreen("auth");
        setAuthMode(false);
    }
}

initialize();
