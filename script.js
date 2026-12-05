
/* ==========================================
   TO-BUY v0.3
   FIREBASE AUTH + REALTIME FIRESTORE
   PROFILE FIXED
========================================== */


/* 1. FIREBASE IMPORTS */

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


/* 2. FIREBASE CONFIG */

const firebaseConfig = {
  apiKey: "AIzaSyB2ZrBZktvkvwUPKAbTh2O95PqXu97WNqc",
  authDomain: "to-buy-fe432.firebaseapp.com",
  projectId: "to-buy-fe432",
  storageBucket: "to-buy-fe432.firebasestorage.app",
  messagingSenderId: "817909321648",
  appId: "1:817909321648:web:0ff0d7d874bc46c9a01075"
};


/* 3. INITIALIZE */

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});


/* 4. HTML ELEMENTS */

const $ = id => document.getElementById(id);

const loginView = $("loginView");
const appView = $("appView");

const googleSignIn = $("googleSignIn");
const authMessage = $("authMessage");

const profileButton = $("profileButton");
const profileMenu = $("profileMenu");

const profileAvatar = $("profileAvatar");
const profileFallback = $("profileFallback");

const dashboardPhoto = $("dashboardPhoto");
const dashboardName = $("dashboardName");
const dashboardEmail = $("dashboardEmail");

const signOutBtn = $("signOutBtn");

const themeToggle = $("themeToggle");

const addForm = $("addForm");
const itemInput = $("itemInput");
const addButton = addForm.querySelector("button");

const itemsList = $("itemsList");
const countLabel = $("countLabel");
const syncStatus = $("syncStatus");


/* 5. APPLICATION STATE */

let currentUser = null;
let items = [];

let unsubscribeItems = null;

let syncReady = false;
let migrationChecked = false;

let isSigningIn = false;
let isSigningOut = false;

let renderedItemIds = new Set();
let renderedItemStates = new Map();
let hasRenderedItems = false;


/* 6. THEME SYSTEM */

const THEME_KEY = "to-buy-theme-v1";

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;

  localStorage.setItem(THEME_KEY, theme);

  themeToggle.textContent =
    theme === "dark" ? "☀" : "☾";

  const meta = document.querySelector(
    'meta[name="theme-color"]'
  );

  if (meta) {
    meta.content =
      theme === "dark" ? "#111512" : "#f5f7f5";
  }
}

setTheme(
  localStorage.getItem(THEME_KEY) ||
  (
    window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light"
  )
);

themeToggle.addEventListener("click", () => {
  const current =
    document.documentElement.dataset.theme;

  setTheme(current === "dark" ? "light" : "dark");
});


/* 7. PROFILE MENU */

function openProfile() {
  const isOpen = !profileMenu.classList.contains("hidden");

  if (isOpen) {
    closeProfile();
  } else {
    profileMenu.classList.remove("hidden");
    profileButton.setAttribute("aria-expanded", "true");
  }
}

function closeProfile() {
  profileMenu.classList.add("hidden");
  profileButton.setAttribute("aria-expanded", "false");
}

profileButton.addEventListener("click", event => {
  event.stopPropagation();
  openProfile();
});

document.addEventListener("click", event => {
  if (
    !profileMenu.contains(event.target) &&
    !profileButton.contains(event.target)
  ) {
    closeProfile();
  }
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeProfile();
});


/* 8. PROFILE IMAGE FALLBACK */

function showProfileFallback(name = "User") {
  profileAvatar.removeAttribute("src");
  profileAvatar.style.display = "none";

  profileFallback.textContent =
    (name.charAt(0) || "U").toUpperCase();

  profileFallback.style.display = "block";
}

profileAvatar.addEventListener("error", () => {
  showProfileFallback(
    dashboardName.textContent || "User"
  );
});

dashboardPhoto.addEventListener("error", () => {
  dashboardPhoto.style.display = "none";
});


/* 9. UPDATE GOOGLE PROFILE */

function updateProfile(user) {

  /*
    Google account details can be obtained
    from Firebase user and providerData.
  */

  const googleAccount = user.providerData?.find(
    provider => provider.providerId === "google.com"
  );

  const name =
    user.displayName ||
    googleAccount?.displayName ||
    user.email?.split("@")[0] ||
    "User";

  const email =
    user.email ||
    googleAccount?.email ||
    "";

  const photo =
    user.photoURL ||
    googleAccount?.photoURL ||
    "";

  /* DASHBOARD NAME AND EMAIL */

  dashboardName.textContent = name;
  dashboardEmail.textContent = email;

  /* HEADER PROFILE PHOTO */

  if (photo) {
    profileAvatar.src = photo;
    profileAvatar.style.display = "block";
    profileFallback.style.display = "none";

    dashboardPhoto.src = photo;
    dashboardPhoto.style.display = "block";

  } else {
    showProfileFallback(name);
    dashboardPhoto.removeAttribute("src");
    dashboardPhoto.style.display = "none";
  }

  console.log("Google profile loaded:", {
    name,
    email,
    photo
  });
}


/* 10. AUTH MESSAGE */

function showAuthMessage(message, isError = false) {
  authMessage.textContent = message;
  authMessage.classList.toggle("error", isError);
}


/* 11. GOOGLE SIGN-IN */

googleSignIn.addEventListener("click", async () => {

  if (isSigningIn) return;

  isSigningIn = true;
  googleSignIn.disabled = true;

  googleSignIn.querySelector("span").textContent =
    "Connecting...";

  showAuthMessage("Opening Google sign-in...");

  try {
    await signInWithPopup(auth, googleProvider);

    showAuthMessage("Successfully signed in.");

  } catch (error) {
    console.error("Sign-in error:", error);

    let message = "Unable to sign in. Please try again.";

    switch (error.code) {
      case "auth/popup-closed-by-user":
        message = "Sign-in cancelled.";
        break;

      case "auth/popup-blocked":
        message = "Allow popups and try again.";
        break;

      case "auth/unauthorized-domain":
        message = "Website domain is not authorized.";
        break;

      case "auth/network-request-failed":
        message = "Check your internet connection.";
        break;

      case "auth/operation-not-allowed":
        message = "Enable Google Sign-In in Firebase.";
        break;

      default:
        message = error.message || message;
    }

    showAuthMessage(message, true);

  } finally {
    isSigningIn = false;
    googleSignIn.disabled = false;

    googleSignIn.querySelector("span").textContent =
      "Continue with Google";
  }
});


/* 12. FIRESTORE COLLECTION */

function getItemsCollection(uid) {
  return collection(db, "users", uid, "items");
}


/* 13. OLD DATA MIGRATION */

async function migrateOldItems(uid, snapshot) {

  if (migrationChecked) return false;

  migrationChecked = true;

  const migrationKey = `to-buy-migrated-${uid}`;
  const oldStorageKey = `to-buy-items-${uid}`;

  if (localStorage.getItem(migrationKey)) {
    return false;
  }

  try {

    if (!snapshot.empty) {
      localStorage.setItem(migrationKey, "true");
      return false;
    }

    let oldItems = [];

    try {
      oldItems = JSON.parse(
        localStorage.getItem(oldStorageKey) || "[]"
      );
    } catch {
      oldItems = [];
    }

    if (!Array.isArray(oldItems)) {
      oldItems = [];
    }

    const validItems = oldItems
      .filter(item =>
        item &&
        typeof item.name === "string" &&
        item.name.trim().length > 0
      )
      .slice(0, 500);

    if (validItems.length === 0) {
      localStorage.setItem(migrationKey, "true");
      return false;
    }

    const batch = writeBatch(db);
    const itemsCollection = getItemsCollection(uid);

    validItems.forEach(item => {
      const newDoc = doc(itemsCollection);

      batch.set(newDoc, {
        name: item.name.trim().slice(0, 100),
        done: Boolean(item.done),
        createdAt: Number(item.createdAt) || Date.now()
      });
    });

    await batch.commit();

    localStorage.setItem(migrationKey, "true");

    console.log("Old items successfully migrated.");

    return true;

  } catch (error) {
    migrationChecked = false;
    throw error;
  }
}


/* 14. REALTIME FIRESTORE SYNC */

function startRealtimeSync(uid) {

  if (unsubscribeItems) {
    unsubscribeItems();
    unsubscribeItems = null;
  }

  migrationChecked = false;
  syncReady = false;

  addButton.disabled = true;
  itemsList.innerHTML = "";

  syncStatus.textContent = "Connecting to cloud...";
  syncStatus.classList.remove("error");

  const itemsQuery = query(
    getItemsCollection(uid),
    orderBy("createdAt", "desc")
  );

  unsubscribeItems = onSnapshot(
    itemsQuery,

    async snapshot => {

      if (snapshot.metadata.fromCache) {
        syncStatus.textContent = "Loading saved items...";
        return;
      }

      try {
        const imported = await migrateOldItems(uid, snapshot);

        if (imported) return;

      } catch (error) {
        console.error("Migration error:", error);

        syncReady = false;
        addButton.disabled = true;

        syncStatus.textContent =
          "Migration failed. Check your connection.";

        syncStatus.classList.add("error");
        return;
      }

      if (!currentUser || currentUser.uid !== uid) return;

      items = snapshot.docs.map(document => ({
        id: document.id,
        ...document.data()
      }));

      syncReady = true;
      addButton.disabled = false;

      renderItems();

      syncStatus.textContent =
        snapshot.metadata.hasPendingWrites
          ? "Syncing changes..."
          : "☁ All changes synced";

      syncStatus.classList.remove("error");
    },

    error => {
      console.error("Firestore sync error:", error);

      syncReady = false;
      addButton.disabled = true;

      syncStatus.textContent =
        "Cloud sync failed. Please refresh.";

      syncStatus.classList.add("error");
    }
  );
}


/* 15. AUTHENTICATION STATE */

onAuthStateChanged(auth, user => {

  if (unsubscribeItems) {
    unsubscribeItems();
    unsubscribeItems = null;
  }

  currentUser = user;

  items = [];
  renderedItemIds = new Set();
renderedItemStates = new Map();
hasRenderedItems = false;
  syncReady = false;
  migrationChecked = false;

  addButton.disabled = true;

  closeProfile();

  if (user) {

    loginView.classList.add("hidden");
    appView.classList.remove("hidden");

    updateProfile(user);

    startRealtimeSync(user.uid);

  } else {

    loginView.classList.remove("hidden");
    appView.classList.add("hidden");

    itemsList.innerHTML = "";
    countLabel.textContent = "0 items";
    syncStatus.textContent = "";

    showAuthMessage(
      "Your list is private to your account."
    );
  }
});


/* 16. ADD ITEM */

addForm.addEventListener("submit", async event => {

  event.preventDefault();

  if (!currentUser || !syncReady) return;

  const name = itemInput.value.trim();

  if (!name) return;

  if (name.length > 100) {
    alert("Item name must be 100 characters or less.");
    return;
  }

  const uid = currentUser.uid;

  itemInput.disabled = true;
  addButton.disabled = true;

  try {
    await addDoc(
      getItemsCollection(uid),
      {
        name,
        done: false,
        createdAt: Date.now()
      }
    );

    itemInput.value = "";
    itemInput.focus();

  } catch (error) {
    console.error("Add item error:", error);
    alert("Unable to add item. Please retry.");

  } finally {
    itemInput.disabled = false;
    addButton.disabled = !syncReady;
  }
});


/* 17. UPDATE ITEM STATUS */

async function toggleItem(item, checked) {

  if (!currentUser || !syncReady) return;

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid, "items", item.id),
      { done: checked }
    );

  } catch (error) {
    console.error("Update item error:", error);
    alert("Unable to update item. Please retry.");
  }
}


/* 18. DELETE ITEM */

async function removeItem(id, uid) {

  if (!currentUser || !syncReady) return;
  if (currentUser.uid !== uid) return;

  try {
    await deleteDoc(
      doc(db, "users", uid, "items", id)
    );

  } catch (error) {
    console.error("Delete item error:", error);
    alert("Unable to delete item. Please retry.");
  }
}


/* 19. RENDER ITEMS */


function renderItems() {
    const previousIds = renderedItemIds;
    const previousStates = renderedItemStates;

    const currentIds = new Set(items.map(item => item.id));
    const currentStates = new Map(
        items.map(item => [item.id, item.done])
    );

    const hasNewItem = hasRenderedItems &&
        items.some(item => !previousIds.has(item.id));

    itemsList.innerHTML = "";

    const completed = items.filter(item => item.done).length;

    countLabel.textContent =
        `${completed} of ${items.length} completed`;

    if (items.length === 0) {
        const empty = document.createElement("div");

        empty.className = "empty-state";
        empty.textContent =
            "Your list is empty. Add your first item above.";

        itemsList.appendChild(empty);

        renderedItemIds = currentIds;
        renderedItemStates = currentStates;
        hasRenderedItems = true;

        return;
    }

    items.forEach(item => {
        const isNew = hasRenderedItems &&
            !previousIds.has(item.id);

        const statusChanged = hasRenderedItems &&
            previousStates.has(item.id) &&
            previousStates.get(item.id) !== item.done;

        const wrapper = document.createElement("article");

        wrapper.className =
            `item ${item.done ? "done" : "pending"}`;

        if (isNew) {
            wrapper.classList.add("is-new");
        } else if (hasNewItem) {
            wrapper.classList.add("is-shifting");
        }

        wrapper.dataset.id = item.id;

        // DELETE BACKGROUND
        const deleteBg = document.createElement("div");

        deleteBg.className = "delete-bg";

        deleteBg.innerHTML = `
            <span class="delete-left">🗑</span>
            <span class="delete-right">🗑</span>
        `;

        // CARD
        const card = document.createElement("div");

        card.className = "item-card";

        if (statusChanged) {
            card.classList.add(
                item.done
                    ? "status-change-to-done"
                    : "status-change-to-pending"
            );
        }

        // CHECKBOX
        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.className = "check";
        checkbox.checked = item.done;
        checkbox.disabled = !syncReady;

        checkbox.setAttribute(
            "aria-label",
            `Mark ${item.name} as purchased`
        );

        checkbox.addEventListener("change", () => {
            toggleItem(item, checkbox.checked);
        });

        // ITEM NAME
        const name = document.createElement("div");

        name.className = "item-name";
        name.textContent = item.name;

        card.append(checkbox, name);
        wrapper.append(deleteBg, card);

        itemsList.appendChild(wrapper);

        attachSwipe(
            card,
            deleteBg,
            item.id,
            currentUser.uid
        );
    });

    renderedItemIds = currentIds;
    renderedItemStates = currentStates;
    hasRenderedItems = true;
}


/* 20. SWIPE TO DELETE */


function attachSwipe(card, deleteBg, id, uid) {
    let startX = 0;
    let startY = 0;
    let currentX = 0;

    let isDragging = false;
    let isHorizontal = false;

    const leftIcon = deleteBg.querySelector(".delete-left");
    const rightIcon = deleteBg.querySelector(".delete-right");

    const wrapper = card.parentElement;

    card.style.touchAction = "pan-y";

    card.addEventListener("pointerdown", e => {
        if (e.pointerType === "mouse" && e.button !== 0) return;

        // Checkbox interaction ko swipe se alag rakho
        if (e.target.closest("input, button")) return;

        startX = e.clientX;
        startY = e.clientY;

        currentX = 0;
        isDragging = true;
        isHorizontal = false;

        card.style.transition = "none";

        if (card.setPointerCapture) {
            card.setPointerCapture(e.pointerId);
        }
    });

    card.addEventListener("pointermove", e => {
        if (!isDragging) return;

        const diffX = e.clientX - startX;
        const diffY = e.clientY - startY;

        // Vertical scrolling ko allow karo
        if (!isHorizontal) {
            if (Math.abs(diffY) > Math.abs(diffX) + 5) {
                isDragging = false;
                return;
            }

            if (Math.abs(diffX) > 8) {
                isHorizontal = true;
            }
        }

        if (!isHorizontal) return;

        e.preventDefault();

        currentX = diffX;

        const cardWidth = wrapper.getBoundingClientRect().width;
        const progress = Math.min(
            Math.abs(currentX) / cardWidth,
            1
        );

        // 3D tilt
        const tilt = Math.min(progress * 22, 22);

        const direction = Math.sign(currentX);

        card.style.transform = `
            translate3d(${currentX}px, 0, 0)
            rotateY(${-direction * tilt}deg)
        `;

        // Pivot changes with swipe direction
        card.style.transformOrigin =
            currentX > 0 ? "left center" : "right center";

        // Dustbin reveal
        deleteBg.style.opacity = Math.min(progress * 1.8, 1);

        leftIcon.classList.toggle("delete-active", currentX > 0);
        rightIcon.classList.toggle("delete-active", currentX < 0);
    });

    card.addEventListener("pointerup", () => {
        if (!isDragging) return;

        isDragging = false;

        const cardWidth = wrapper.getBoundingClientRect().width;
        const threshold = cardWidth * 0.75;

        card.style.transition =
            "transform .25s cubic-bezier(.2,.8,.2,1)";

        if (
            isHorizontal &&
            Math.abs(currentX) >= threshold
        ) {
            const direction = Math.sign(currentX);

            card.style.transform = `
                translate3d(${direction * window.innerWidth}px, 0, 0)
                rotateY(${-direction * 28}deg)
            `;

            deleteBg.style.opacity = "1";

            setTimeout(() => {
                removeItem(id, uid);
            }, 250);

        } else {
            card.style.transform =
                "translate3d(0,0,0) rotateY(0deg)";

            card.style.transformOrigin = "center center";
            deleteBg.style.opacity = "0";

            leftIcon.classList.remove("delete-active");
            rightIcon.classList.remove("delete-active");
        }

        currentX = 0;
        isHorizontal = false;
    });

    card.addEventListener("pointercancel", () => {
        isDragging = false;
        isHorizontal = false;
        currentX = 0;

        card.style.transition =
            "transform .25s ease";

        card.style.transform =
            "translate3d(0,0,0) rotateY(0deg)";

        deleteBg.style.opacity = "0";

        leftIcon.classList.remove("delete-active");
        rightIcon.classList.remove("delete-active");
    });
}



/* 21. SIGN OUT */

signOutBtn.addEventListener("click", async () => {

  if (isSigningOut) return;

  isSigningOut = true;
  signOutBtn.disabled = true;

  signOutBtn.innerHTML =
    "<span>↪</span> Signing out...";

  try {
    await signOut(auth);

  } catch (error) {
    console.error("Sign-out error:", error);
    alert("Unable to sign out. Please retry.");

  } finally {
    isSigningOut = false;
    signOutBtn.disabled = false;

    signOutBtn.innerHTML =
      "<span>↪</span> Sign out";
  }
});


/* ==========================================
   END OF TO-BUY v0.3
========================================== */
