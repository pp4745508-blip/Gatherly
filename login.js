
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "./firebase.js";
import { registerWithEmail } from "./firebase-data.js";

const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const loginError = document.getElementById("login-error");
const signupError = document.getElementById("signup-error");
let loginInProgress = false;

function showError(element, error) {
  console.error(error);
  const messages = {
    "auth/email-already-in-use": "An account already uses this email. Try signing in instead.",
    "auth/weak-password": "Choose a stronger password with at least 8 characters.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/too-many-requests": "Too many sign-in attempts. Firebase has temporarily blocked sign-in. Wait before trying again.",
    "auth/unauthorized-domain": "This site address is not authorized in Firebase Authentication. Add 127.0.0.1 under Authentication > Settings > Authorized domains.",
    "auth/operation-not-allowed": "Email/password sign-in is disabled in Firebase Authentication. Enable the Email/Password provider in Firebase Console.",
    "auth/network-request-failed": "Could not reach Firebase Authentication. Check your internet connection and try again."
  };
  element.textContent = messages[error.code] || error.message || "Something went wrong. Please try again.";
  element.classList.remove("hidden");
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (loginInProgress) return;
  loginInProgress = true;
  loginError.classList.add("hidden");
  const data = new FormData(loginForm);
  const submitButton = loginForm.querySelector('button[type="submit"]');
  const submitButtonMarkup = submitButton.innerHTML;
  submitButton.disabled = true;
  submitButton.textContent = "Signing in...";

  try {
    await signInWithEmailAndPassword(auth, String(data.get("email")).trim(), String(data.get("password")));
    sessionStorage.setItem("gatherly_session_auth", "1");
    sessionStorage.removeItem("gatherly_preferred_portal");
    window.location.replace("index.html");
  } catch (error) {
    showError(loginError, error);
  } finally {
    loginInProgress = false;
    submitButton.disabled = false;
    submitButton.innerHTML = submitButtonMarkup;
  }
});

signupForm.addEventListener("submit", async event => {
  event.preventDefault();
  signupError.classList.add("hidden");
  const data = new FormData(signupForm);
  const name = String(data.get("name")).trim();
  if (!name) {
    showError(signupError, new Error("Please enter your name."));
    return;
  }

  try {
    await registerWithEmail(
      String(data.get("email")).trim(),
      String(data.get("password")),
      name
    );
    sessionStorage.setItem("gatherly_session_auth", "1");
    sessionStorage.setItem("gatherly_preferred_portal", "user");
    window.location.replace("index.html");
  } catch (error) {
    showError(signupError, error);
  }
});

document.getElementById("show-signup").addEventListener("click", () => {
  loginForm.classList.add("hidden");
  signupForm.classList.remove("hidden");
  document.getElementById("login-heading").textContent = "Create your account.";
});
document.getElementById("show-login").addEventListener("click", () => {
  signupForm.classList.add("hidden");
  loginForm.classList.remove("hidden");
  document.getElementById("login-heading").textContent = "Sign in to get started.";
  document.getElementById("login-intro").textContent = "Sign in or create an account to find your next event.";
  signupError.classList.add("hidden");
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
