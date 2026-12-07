import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth } from "./firebase.js";
import { getUserProfile } from "./firebase-data.js";

const portalType = document.body.dataset.portalLogin === "admin" ? "admin" : "organizer";
const form = document.getElementById("portal-login-form");
const errorEl = document.getElementById("portal-login-error");
let pending = false;

const USERNAME_ALIASES = {
  admin: "admin@gatherly.app",
  organizer: "organizer@gatherly.app"
};

function resolveEmail(rawUsername) {
  const cleaned = String(rawUsername || "").trim().toLowerCase();
  if (USERNAME_ALIASES[cleaned]) return USERNAME_ALIASES[cleaned];
  if (cleaned.includes("@")) return cleaned;
  return `${cleaned}@gatherly.app`;
}

function showError(err) {
  const messages = {
    "auth/invalid-credential": "Invalid username or password.",
    "auth/user-not-found": "Account not found. Check your username or email.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment before trying again.",
    "auth/network-request-failed": "Network error. Check your connection and try again."
  };
  errorEl.textContent = messages[err?.code] || err?.message || "Could not sign in.";
  errorEl.classList.remove("hidden");
}

form?.addEventListener("submit", async event => {
  event.preventDefault();
  if (pending) return;
  pending = true;
  errorEl.classList.add("hidden");

  const data = new FormData(form);
  const email = resolveEmail(data.get("username"));
  const password = String(data.get("password") || "");
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalMarkup = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.textContent = "Verifying...";

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const profile = await getUserProfile(credential.user.uid);
    const role = profile?.role || "user";

    if (portalType === "admin" && role !== "admin") {
      await signOut(auth);
      throw new Error("This account does not have Admin access.");
    }
    if (portalType === "organizer" && !["organizer", "admin"].includes(role)) {
      await signOut(auth);
      throw new Error("This account does not have Event Organizer access.");
    }

    sessionStorage.setItem("gatherly_session_auth", "1");
    sessionStorage.setItem("gatherly_preferred_portal", portalType);
    window.location.replace("index.html");
  } catch (error) {
    showError(error);
  } finally {
    pending = false;
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalMarkup;
  }
});

const passwordIcons = {
  visible: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  hidden: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><path d="m3 3 18 18"/></svg>'
};
document.querySelectorAll(".password-visibility").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.getAttribute("aria-controls"));
    const shouldShow = input.type === "password";
    input.type = shouldShow ? "text" : "password";
    button.innerHTML = shouldShow ? passwordIcons.visible : passwordIcons.hidden;
    button.setAttribute("aria-label", `${shouldShow ? "Hide" : "Show"} password`);
    button.setAttribute("aria-pressed", String(shouldShow));
  });
});
