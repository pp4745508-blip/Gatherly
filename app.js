import { onAuthStateChanged, signOut } from "firebase/auth";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { auth } from "./firebase.js";
import {
  cancelEventInDatabase,
  cancelFreeRegistration,
  cancelRegistrationInDatabase,
  confirmRegistrationCheckIn,
  createRazorpayOrder,
  deleteEventInDatabase,
  fetchRegistrationForVerification,
  getUserProfile,
  listenToEvents,
  listenToRegistrations,
  listenToUsers,
  recommendEventsWithAi,
  registerForEvent,
  saveEvent,
  seedStarterEvents,
  setEventPrice,
  setSavedEvent,
  updateUserRole,
  uploadEventImage,
  verifyRazorpayPayment
} from "./firebase-data.js";
import { answerEventManagementQuestion, findMatchingEventsLocally } from "./chatbot.js";

let currentUser = null;
let currentProfile = null;
const coverColors = {
  Music: "#f6b7b1",
  "Food & Drink": "#ffd49b",
  "Arts & Culture": "#c8b9fc",
  Outdoors: "#bedc9c",
  Wellness: "#f3b7ce",
  Community: "#9bd5d2"
};
const coverIcons = {
  Music: "♫",
  "Food & Drink": "✳",
  "Arts & Culture": "✷",
  Outdoors: "☼",
  Wellness: "❋",
  Community: "♡"
};
const categories = ["All events", "Music", "Food & Drink", "Arts & Culture", "Outdoors", "Wellness", "Community"];
const initialEvents = [
  { id: "ev-1", title: "Golden Hour Sessions", category: "Music", date: daysFromNow(3), time: "18:30", venue: "The Rooftop, Mumbai", price: 399, description: "Spend a relaxed evening with live music and sunset views at The Rooftop in Mumbai. Sundown Studio is bringing people together for a night out; check with the host for set times, venue access, and any age restrictions before registering.", host: "Sundown Studio", attendees: 48, capacity: 120, image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=800" },
  { id: "ev-2", title: "The Sunday Supper Club", category: "Food & Drink", date: daysFromNow(5), time: "19:00", venue: "Little Fern, Hyderabad", price: 450, description: "Join Table for Many at Little Fern for a relaxed Sunday dinner and a chance to meet new people over good food. Please contact the organizer about the menu, dietary requirements, and what the ticket includes before you book.", host: "Table for Many", attendees: 26, capacity: 40, image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=800" },
  { id: "ev-3", title: "Prints & People", category: "Arts & Culture", date: daysFromNow(7), time: "14:00", venue: "Paper Moon Gallery, Ahmedabad", price: 299, description: "Spend an afternoon exploring printmaking with Made Here India at Paper Moon Gallery. Ask the organizer what materials are provided, whether you can take your work home, and if the session suits your experience level.", host: "Made Here India", attendees: 17, capacity: 30, image: "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800" },
  { id: "ev-4", title: "Parkside Picnic Club", category: "Outdoors", date: daysFromNow(9), time: "12:00", venue: "Sanjay Gandhi National Park, Mumbai", price: 0, description: "Bring a blanket and spend a little time outdoors with The Good Neighbors at Sanjay Gandhi National Park. Check current park entry rules, weather arrangements, and what to bring with the host before heading out.", host: "The Good Neighbors", attendees: 63, capacity: 100, image: "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=800" },
  { id: "ev-5", title: "Slow Sunday: Yoga & Coffee", category: "Wellness", date: daysFromNow(11), time: "09:30", venue: "Soft Space Studio, Bengaluru", price: 350, description: "Start the morning with a relaxed yoga session at Soft Space Studio, followed by time to enjoy a coffee. Ask Soft Space about the class level, mats, what the ticket includes, and accessibility so you know what to bring.", host: "Soft Space", attendees: 19, capacity: 24, image: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800" },
  { id: "ev-6", title: "Little Free Plant Swap", category: "Community", date: daysFromNow(14), time: "11:00", venue: "Adyar Community Garden, Chennai", price: 0, description: "Meet your neighbours at Adyar Community Garden and swap plant cuttings with Greenpoint Grows. Ask the host about swap guidelines, weather plans, and garden access; you are welcome to check in before bringing a plant.", host: "Greenpoint Grows", attendees: 31, capacity: 60, image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=800" },
  { id: "ev-7", title: "Indie Night at the Corner", category: "Music", date: daysFromNow(18), time: "20:00", venue: "Corner Room, Delhi", price: 499, description: "Three local bands and a dance floor with no rules.", host: "Corner Room Presents", attendees: 79, capacity: 150, image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?w=800" },
  { id: "ev-8", title: "Pasta from Scratch", category: "Food & Drink", date: daysFromNow(21), time: "17:30", venue: "Casa Lilla, Jaipur", price: 399, description: "Roll up your sleeves. We're making the good stuff.", host: "Casa Lilla", attendees: 12, capacity: 20, image: "https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=800" },
  { id: "ev-10", title: "Makers & Chai Meetup", category: "Community", date: daysFromNow(27), time: "16:00", venue: "The Reading Room, Pune", price: 199, description: "Meet local makers, swap ideas, and share a cup of chai.", host: "Makers Circle", attendees: 22, capacity: 50, image: "https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=800" },
  { id: "ev-11", title: "Monsoon Street Food Fest", category: "Food & Drink", date: daysFromNow(30), time: "17:00", venue: "Lakeside Grounds, Kochi", price: 399, description: "A relaxed evening of local favourites and live cooking.", host: "Good Food Collective", attendees: 54, capacity: 120, image: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800" },
  { id: "ev-12", title: "Move Together: Dance Social", category: "Wellness", date: daysFromNow(33), time: "18:00", venue: "Open Floor Studio, Chennai", price: 349, description: "An easygoing dance workshop for first-timers and regulars.", host: "Open Floor", attendees: 18, capacity: 45, image: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=800" },
  { id: "ev-13", title: "Mumbai Rooftop Open Mic", category: "Music", date: daysFromNow(36), time: "19:00", venue: "The Terrace Room, Mumbai", price: 199, description: "A relaxed night of local singers, spoken word, and new friends.", host: "City Notes", attendees: 12, capacity: 60, image: "https://images.pexels.com/photos/2747449/pexels-photo-2747449.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-14", title: "Bengaluru Board Game Social", category: "Community", date: daysFromNow(39), time: "16:00", venue: "Dice & Coffee, Bengaluru", price: 149, description: "Pick a game, grab a coffee, and meet your next favourite people.", host: "Tabletop Bengaluru", attendees: 9, capacity: 36, image: "https://images.pexels.com/photos/3194521/pexels-photo-3194521.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-15", title: "Varanasi Sunrise Heritage Walk", category: "Arts & Culture", date: daysFromNow(42), time: "06:00", venue: "Assi Ghat, Varanasi", price: 249, description: "Explore riverside lanes and local stories with a neighbourhood guide.", host: "Old City Walks", attendees: 14, capacity: 25, image: "/images/varanasi-heritage-walk-hero.jpg" },
  { id: "ev-16", title: "Goa Beach Cleanup & Brunch", category: "Outdoors", date: daysFromNow(45), time: "08:00", venue: "Miramar Beach, Panaji", price: 99, description: "Help care for the coast, then stay for a casual community brunch.", host: "Coast Kind", attendees: 22, capacity: 80, image: "https://images.pexels.com/photos/2662116/pexels-photo-2662116.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-17", title: "Jaipur Block Printing Workshop", category: "Arts & Culture", date: daysFromNow(48), time: "11:00", venue: "Pink City Print Studio, Jaipur", price: 399, description: "Try traditional block printing and make a small textile to take home.", host: "Rang Workshop", attendees: 11, capacity: 20, image: "https://images.pexels.com/photos/1526792/pexels-photo-1526792.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-18", title: "Lucknow Chaat & Stories Walk", category: "Food & Drink", date: daysFromNow(51), time: "17:00", venue: "Hazratganj, Lucknow", price: 449, description: "Taste local street-food favourites and hear the stories behind them.", host: "Nawab's Table", attendees: 16, capacity: 28, image: "https://images.pexels.com/photos/3184183/pexels-photo-3184183.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-19", title: "Ahmedabad Riverside Cycle Meetup", category: "Outdoors", date: daysFromNow(54), time: "06:30", venue: "Sabarmati Riverfront, Ahmedabad", price: 99, description: "An easy-paced group ride with a chai stop along the river.", host: "Pedal Amdavad", attendees: 18, capacity: 40, image: "https://images.pexels.com/photos/128202/pexels-photo-128202.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-20", title: "Kochi Sunset Yoga by the Water", category: "Wellness", date: daysFromNow(57), time: "17:30", venue: "Marine Drive, Kochi", price: 299, description: "Unwind with a beginner-friendly flow as the sun sets over the water.", host: "Open Sky Wellness", attendees: 13, capacity: 30, image: "https://images.pexels.com/photos/4056723/pexels-photo-4056723.jpeg?auto=compress&cs=tinysrgb&w=800" },
  { id: "ev-21", title: "Jazz on the Terrace", category: "Music", date: daysFromNow(60), time: "19:30", venue: "Skyline Terrace, Mumbai", price: 399, description: "Settle in for a live jazz trio, city views, and an easygoing evening. Check with the host for access and set times.", host: "Blue Note Collective", attendees: 0, capacity: 80, image: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=800" },
  { id: "ev-22", title: "Market-to-Table Cooking Class", category: "Food & Drink", date: daysFromNow(63), time: "11:00", venue: "The Community Kitchen, Bengaluru", price: 449, description: "Learn a seasonal recipe with a local cook and share the meal together. Ask the host about ingredients and dietary needs.", host: "Common Table", attendees: 0, capacity: 18, image: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=800" },
  { id: "ev-23", title: "The Saturday Sketchbook", category: "Arts & Culture", date: daysFromNow(66), time: "15:00", venue: "Studio Nine, Pune", price: 199, description: "A welcoming drawing session for all skill levels. Bring a sketchbook; basic materials are available at the venue.", host: "Studio Nine", attendees: 0, capacity: 24, image: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800" },
  { id: "ev-24", title: "Green Trail Morning Hike", category: "Outdoors", date: daysFromNow(69), time: "06:30", venue: "Nandi Hills Base Camp, Bengaluru", price: 149, description: "Take a guided, easy-paced morning walk and enjoy a breakfast stop after the trail. Confirm weather and transport details with the host.", host: "Trail Folks", attendees: 0, capacity: 35, image: "https://images.unsplash.com/photo-1551632811-561732d1e306?w=800" },
  { id: "ev-25", title: "Breathwork & Sound Bath", category: "Wellness", date: daysFromNow(72), time: "09:00", venue: "Still House Studio, Hyderabad", price: 349, description: "Make space for a calm morning with guided breathing and a restorative sound session. Ask the host what to bring and whether the session suits you.", host: "Still House", attendees: 0, capacity: 22, image: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800" },
  { id: "ev-26", title: "Neighbourhood Repair Café", category: "Community", date: daysFromNow(75), time: "10:00", venue: "Civic Works Hall, Chennai", price: 0, description: "Bring a small household item and meet local volunteers who can help you explore repair options. Check the host's list of accepted items first.", host: "Fix It Forward", attendees: 0, capacity: 40, image: "/images/neighbourhood-repair-cafe.jpg" },
  { id: "ev-27", title: "Indie Film & Conversation", category: "Arts & Culture", date: daysFromNow(78), time: "18:00", venue: "Cobalt Screen, Kolkata", price: 249, description: "Watch an independent short-film programme followed by a relaxed conversation with local filmmakers. Confirm the screening schedule with the venue.", host: "Cobalt Screen", attendees: 0, capacity: 55, image: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=800" },
  { id: "ev-28", title: "Chai, Clay & Conversation", category: "Community", date: daysFromNow(81), time: "16:00", venue: "Earth & Hands Studio, Jaipur", price: 399, description: "Try a beginner-friendly pottery activity, meet neighbours, and enjoy chai. Check with the organizer whether finished pieces can be collected later.", host: "Earth & Hands", attendees: 0, capacity: 20, image: "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=800" },
  { id: "ev-29", title: "Coastal Cycle & Coffee", category: "Outdoors", date: daysFromNow(84), time: "07:00", venue: "Promenade Cycle Point, Panaji", price: 99, description: "Join a relaxed group ride along the coast with a coffee stop along the way. Confirm bicycle availability, route length, and safety requirements with the host.", host: "Easy Miles Goa", attendees: 0, capacity: 30, image: "/images/coastal-cycle-coffee.jpg" },
  { id: "ev-30", title: "Sunday Brunch Social", category: "Food & Drink", date: daysFromNow(87), time: "10:30", venue: "Garden Room Café, Delhi", price: 399, description: "Share a relaxed brunch and meet people from the neighbourhood. Contact the café about the menu, dietary options, and what the ticket includes.", host: "Sunday People", attendees: 0, capacity: 32, image: "https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=800" }
];
const starterEventIds = new Set(initialEvents.map(event => event.id));
function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}
function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
let state = {
  events: [],
  registrations: [],
  registrationsLoaded: false,
  registrationsError: "",
  users: [],
  usersLoaded: false,
  usersError: "",
  savedIds: [],
  organizerIds: []
};
let activePortal = "user";
let activeView = activePortal === "admin" || activePortal === "organizer" ? activePortal : "discover";
let selectedCategory = "All events";
let sortNewestFirst = false;
let bookingEventId = null;
let detailsEventId = null;
let myCalendarEvents = [];
let myCalendarMonth = null;
let myCalendarSelectedDate = "";
let eventImagePreviewObjectUrl = "";
let adminRegistrationSearch = "";
let adminRegistrationStatus = "all";
let notificationBaselineReady = false;
let knownNotificationIds = new Set();
const pendingRegistrationCancellations = new Set();
const locallyCancelledRegistrationKeys = new Set();
let toastTimer;
let notificationRefreshTimer = null;
let eventImageAbortController = null;
const eventGrid = document.getElementById("event-grid");
const categoryList = document.getElementById("category-list");
const eventSearch = document.getElementById("event-search");
const portalMenu = document.getElementById("portal-menu");
const eventDialog = document.getElementById("event-dialog");
const bookingDialog = document.getElementById("booking-dialog");
const appSidebar = document.getElementById("app-sidebar");
const sidebarToggle = document.getElementById("sidebar-toggle");
const sidebarBackdrop = document.getElementById("sidebar-backdrop");
const notificationButton = document.getElementById("notification-button");
const notificationPanel = document.getElementById("notification-panel");
const notificationList = document.getElementById("notification-list");
const notificationCount = document.getElementById("notification-count");
const markNotificationsReadButton = document.getElementById("mark-notifications-read");
document.body.append(notificationPanel);
let readNotificationIds = new Set();
let readNotificationStorageKey = "";
let aiRecommendationsState = null;
let aiRequestPending = false;
const aiFinderForm = document.getElementById("ai-finder-form");
const aiFinderInput = document.getElementById("ai-finder-input");
const aiFinderSubmit = document.getElementById("ai-finder-submit");
const aiFinderStatus = document.getElementById("ai-finder-status");
const aiFinderResults = document.getElementById("ai-finder-results");
const aiFinderSummary = document.getElementById("ai-finder-summary");
const aiFinderGrid = document.getElementById("ai-finder-grid");
const aiFinderClear = document.getElementById("ai-finder-clear");
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function money(amount) {
  return Number(amount) === 0 ? "Free" : new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount));
}
function currencyAmount(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);
}
function eventDate(date) {
  const parsed = new Date(`${date}T12:00:00`);
  return {
    month: new Intl.DateTimeFormat("en-US", { month: "short" }).format(parsed),
    day: new Intl.DateTimeFormat("en-US", { day: "2-digit" }).format(parsed),
    full: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(parsed)
  };
}
function eventTime(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(2000, 0, 1, hours, minutes));
}
function eventStartTime(event) {
  return new Date(`${event.date}T${event.time || "00:00"}:00`).getTime();
}
function getEvent(eventId) {
  return state.events.find(event => event.id === eventId);
}
function getRegistration(eventId) {
  return state.registrations.find(registration => registration.eventId === eventId &&
    registration.attendeeUid === currentUser.uid && registration.status !== "cancelled");
}
function getSafeImage(image) {
  if (!image) return "";
  try {
    const url = new URL(image, window.location.href);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}
function getEventImage(event) {
  return getSafeImage(event.id === "ev-29" ? "/images/coastal-cycle-coffee.jpg" : event.image);
}
function renderCategories() {
  const customCategories = [...new Set(state.events.map(event => event.category)
    .filter(category => category && !categories.includes(category)))].sort((left, right) => left.localeCompare(right));
  const availableCategories = [...categories, ...customCategories];
  categoryList.innerHTML = availableCategories.map(category => `<button class="category-chip ${category === selectedCategory ? "selected" : ""}" type="button" data-category="${escapeHTML(category)}">${category === "All events" ? "✳ " : ""}${escapeHTML(category)}</button>`).join("");
}
function cardMarkup(event, allowCancellation = false, aiReason = "") {
  const date = eventDate(event.date);
  const registered = Boolean(getRegistration(event.id));
  const full = Number(event.attendees) >= Number(event.capacity);
  const saved = state.savedIds.includes(event.id);
  const image = getEventImage(event);
  const coverStyle = ` style="--cover:${coverColors[event.category] || "#c8b9fc"}"`;
  let actionText = "Find out more ↗";
  let actionClass = "";
  if (event.cancelled) { actionText = "Event cancelled"; actionClass = " cancelled"; }
  else if (registered) { actionText = "View event · Registered ↗"; actionClass = " registered"; }
  else if (full) { actionText = "View event · Full ↗"; actionClass = " full"; }
  return `<article class="event-card">
    <div class="event-cover${image ? " has-poster" : ""}"${coverStyle}>${image ? `<img class="event-cover-image" src="${escapeHTML(image)}" alt="${escapeHTML(event.title)}">` : `<div class="cover-art"><span class="cover-icon">${coverIcons[event.category] || "✳"}</span></div>`}
      <span class="cover-date"><b>${escapeHTML(date.month)}</b><strong>${escapeHTML(date.day)}</strong></span>
      <span class="cover-price">${escapeHTML(money(event.price))}</span>
      <button class="cover-saved ${saved ? "saved" : ""}" type="button" data-save="${escapeHTML(event.id)}" aria-label="${saved ? "Remove saved event" : "Save event"}">${saved ? "♥" : "♡"}</button>
    </div>
    <div class="event-info">${event.cancelled ? '<span class="status-tag status-cancelled">Event cancelled</span><br>' : ""}<span class="event-category">${escapeHTML(event.category)}</span><h3>${escapeHTML(event.title)}</h3>
      <p class="event-description">${escapeHTML(event.description)}</p>
      ${aiReason ? `<p class="ai-match-reason"><strong>Why it fits:</strong> ${escapeHTML(aiReason)}</p>` : ""}
      <div class="event-meta"><span>◷ ${escapeHTML(eventTime(event.time))} · ${escapeHTML(event.venue)}</span><span class="spots">${Math.max(0, event.capacity - event.attendees)} spots</span></div>
      <button class="card-action${actionClass}" type="button" data-details="${escapeHTML(event.id)}" ${event.cancelled ? "disabled" : ""}>${actionText}</button>
      ${allowCancellation && registered ? `<div class="my-event-actions"><button class="ticket-button" type="button" data-ticket="${escapeHTML(event.id)}">View ticket</button><button class="remind-button ${hasEventReminder(event.id) ? "is-set" : ""}" type="button" data-remind-event="${escapeHTML(event.id)}">${hasEventReminder(event.id) ? "✓ Reminder set" : "🔔 Remind me"}</button></div><button class="cancel-registration" type="button" data-cancel-registration="${escapeHTML(event.id)}">Cancel registration</button>` : ""}
    </div>
  </article>`;
}
function setAiFinderStatus(message = "", isError = false) {
  aiFinderStatus.textContent = message;
  aiFinderStatus.classList.toggle("hidden", !message);
  aiFinderStatus.classList.toggle("is-error", Boolean(message && isError));
}
function renderAiRecommendations() {
  if (!aiRecommendationsState) {
    aiFinderResults.classList.add("hidden");
    aiFinderGrid.innerHTML = "";
    aiFinderSummary.textContent = "";
    return;
  }
  const matchedCards = aiRecommendationsState.items
    .map(item => {
      const event = getEvent(item.eventId);
      if (!event || event.cancelled) return "";
      return cardMarkup(event, false, item.reason);
    })
    .filter(Boolean);
  aiFinderSummary.textContent = aiRecommendationsState.summary;
  aiFinderGrid.innerHTML = matchedCards.join("");
  aiFinderGrid.classList.toggle("hidden", matchedCards.length === 0);
  aiFinderResults.classList.remove("hidden");
}
async function runAiEventFinder(rawQuery) {
  const queryText = String(rawQuery || "").trim();
  if (queryText.length < 2) {
    setAiFinderStatus("Describe what you're looking for (at least 2 characters).", true);
    aiFinderInput.focus();
    return;
  }
  if (aiRequestPending) return;
  aiRequestPending = true;
  const originalSubmitMarkup = aiFinderSubmit.innerHTML;
  aiFinderSubmit.disabled = true;
  aiFinderSubmit.textContent = "Thinking...";
  setAiFinderStatus("Finding matching Gatherly events with Gemini...");
  try {
    let response;
    try {
      response = await recommendEventsWithAi(queryText);
    } catch (cloudError) {
      console.warn("Cloud AI finder unavailable, using local event matcher.", cloudError);
      response = findMatchingEventsLocally(queryText, state.events, localDate(new Date()));
    }
    aiRecommendationsState = {
      summary: response?.summary || "Here are your Gatherly AI picks.",
      items: Array.isArray(response?.recommendations) ? response.recommendations : []
    };
    setAiFinderStatus("");
    renderAiRecommendations();
  } catch (error) {
    console.error("Could not get AI event recommendations.", error);
    setAiFinderStatus(error?.message || "Could not reach Gatherly AI. Please try again.", true);
  } finally {
    aiRequestPending = false;
    aiFinderSubmit.disabled = false;
    aiFinderSubmit.innerHTML = originalSubmitMarkup;
  }
}
function renderEvents() {
  renderCategories();
  const query = eventSearch.value.trim().toLowerCase();
  const events = state.events.filter(event => {
    if (event.cancelled) return false;
    const categoryMatch = selectedCategory === "All events" || event.category === selectedCategory;
    const searchMatch = !query || [event.title, event.category, event.venue, event.description, event.host].some(value => value.toLowerCase().includes(query));
    return categoryMatch && searchMatch;
  }).sort((a, b) => sortNewestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));
  document.getElementById("results-count").textContent = `${events.length} ${events.length === 1 ? "event" : "events"}`;
  eventGrid.innerHTML = events.length ? events.map(event => cardMarkup(event)).join("") : '<div class="empty-cards"><b>No events found. Yet.</b>Try a different search or category.</div>';
}
function updateNavigation() {
  const portalCaptions = {
    user: "ATTENDEE PORTAL",
    organizer: "ORGANIZER PORTAL",
    admin: "ADMIN CONTROL ROOM"
  };
  const captionEl = document.getElementById("sidebar-caption");
  if (captionEl) captionEl.textContent = portalCaptions[activePortal] || "YOUR SPACE";

  const promoCard = document.getElementById("sidebar-portal-card");
  const promoTitle = document.getElementById("sidebar-card-title");
  const promoSub = document.getElementById("sidebar-card-subtitle");
  if (promoCard && promoTitle && promoSub) {
    promoCard.classList.toggle("is-status", activePortal === "admin");
    if (activePortal === "admin") {
      promoTitle.textContent = "System Status";
      promoSub.textContent = "● All Systems Online";
    } else if (activePortal === "organizer") {
      promoTitle.textContent = "Need Help?";
      promoSub.textContent = "View Organizer FAQs ↗";
    } else {
      promoTitle.textContent = "Ask Gatherly AI";
      promoSub.textContent = "Your event buddy!";
    }
  }

  document.querySelectorAll("[data-portal-nav]").forEach(group => {
    group.classList.toggle("hidden", group.dataset.portalNav !== activePortal);
  });

  document.querySelectorAll(".sidebar-nav [data-view]").forEach(link => {
    const isCurrentGroup = link.closest(`[data-portal-nav="${activePortal}"]`);
    if (!isCurrentGroup) return;
    if (link.dataset.scrollTarget) return;
    link.classList.toggle("active", link.dataset.view === activeView);
  });
  document.getElementById("nav-count").textContent = state.registrations.filter(registration =>
    registration.attendeeUid === currentUser.uid &&
    registration.status !== "cancelled" &&
    !locallyCancelledRegistrationKeys.has(`${registration.attendeeUid}:${registration.eventId}`)).length;
  document.getElementById("saved-count").textContent = state.savedIds.filter(eventId =>
    !getEvent(eventId)?.cancelled).length;
}
function portalAccessMessage(role) {
  if (role === "admin") {
    return currentProfile.role === "organizer"
      ? "Your account is an Event organizer. An Admin can grant Admin access in People & access; sign out and back in after the change."
      : "Your account is an Event attendee. Bootstrap the first Admin by setting users/{your-auth-uid}.role to admin in Firebase Console, then sign out and back in.";
  }
  return currentProfile.role === "user"
    ? "Your account is an Event attendee. An Admin must assign Event organizer access in People & access. If no Admin exists yet, bootstrap the first one in Firebase Console."
    : "Your account is not an Event organizer. An Admin can assign that role in People & access; sign out and back in after the change.";
}
function showView(view) {
  if (!["dashboard", "discover", "my-events", "saved-events", "help", "admin", "organizer"].includes(view)) return;
  if ((view === "admin" && currentProfile.role !== "admin") ||
      (view === "organizer" && !["admin", "organizer"].includes(currentProfile.role))) {
    showToast(portalAccessMessage(view === "admin" ? "admin" : "organizer"));
    return;
  }
  activeView = view;
  document.querySelectorAll("main .view").forEach(section => section.classList.toggle("active", section.id === `${view}-view`));
  updateNavigation();
  setSidebarOpen(false);
  portalMenu.classList.add("hidden");
  if (view === "dashboard") renderDashboard();
  if (view === "my-events") renderMyEvents();
  if (view === "saved-events") renderSavedEvents();
  if (view === "admin") renderAdmin();
  if (view === "organizer") renderOrganizer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function renderMyEvents() {
  const registrations = state.registrations.filter(registration =>
    registration.attendeeUid === currentUser.uid &&
    registration.status !== "cancelled" &&
    !locallyCancelledRegistrationKeys.has(`${registration.attendeeUid}:${registration.eventId}`));
  const events = registrations.map(registration => getEvent(registration.eventId))
    .filter(event => event && !event.cancelled)
    .sort((left, right) => eventStartTime(left) - eventStartTime(right));
  renderMyEventsCalendar(events);
  document.getElementById("my-events-grid").innerHTML = events.map(event => cardMarkup(event, true)).join("");
  document.getElementById("my-events-empty").classList.toggle("hidden", events.length > 0);
  document.getElementById("my-events-grid").classList.toggle("hidden", events.length === 0);
}
function renderMyEventsCalendar(events) {
  myCalendarEvents = events;
  const calendar = document.getElementById("my-events-calendar");
  if (!events.length) {
    calendar.classList.add("hidden");
    return;
  }
  calendar.classList.remove("hidden");
  if (!myCalendarMonth) {
    const today = localDate(new Date());
    const initialEvent = events.find(event => event.date >= today) || events[0];
    const initialDate = new Date(`${initialEvent.date}T12:00:00`);
    myCalendarMonth = new Date(initialDate.getFullYear(), initialDate.getMonth(), 1, 12);
    myCalendarSelectedDate = initialEvent.date;
  }

  const year = myCalendarMonth.getFullYear();
  const month = myCalendarMonth.getMonth();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthEvents = events.filter(event => event.date.startsWith(monthPrefix));
  document.getElementById("my-calendar-month").textContent =
    new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(myCalendarMonth);
  document.getElementById("my-calendar-summary").textContent =
    `${monthEvents.length} ${monthEvents.length === 1 ? "booking" : "bookings"} this month`;

  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7;
  const today = localDate(new Date());
  const calendarGrid = document.getElementById("my-calendar-grid");
  calendarGrid.innerHTML = Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(year, month, index - firstDayOffset + 1, 12);
    const dateKey = localDate(date);
    const dayEvents = events.filter(event => event.date === dateKey);
    const outsideMonth = date.getMonth() !== month;
    const classes = [
      "calendar-day",
      outsideMonth ? "outside-month" : "",
      dateKey === today ? "today" : "",
      dateKey === myCalendarSelectedDate ? "selected" : "",
      dayEvents.length ? "has-events" : ""
    ].filter(Boolean).join(" ");
    const eventLabel = dayEvents.length
      ? `, ${dayEvents.length} ${dayEvents.length === 1 ? "booking" : "bookings"}`
      : ", no bookings";
    return `<button class="${classes}" type="button" data-calendar-date="${dateKey}" aria-label="${escapeHTML(new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(date) + eventLabel)}" aria-pressed="${dateKey === myCalendarSelectedDate}">
      <span class="calendar-day-number">${date.getDate()}</span>
      ${dayEvents.length ? `<span class="calendar-day-marker" aria-hidden="true">${dayEvents.length}</span>` : ""}
    </button>`;
  }).join("");

  const selectedDate = new Date(`${myCalendarSelectedDate}T12:00:00`);
  document.getElementById("my-calendar-selected-date").textContent =
    new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(selectedDate);
  const selectedEvents = events.filter(event => event.date === myCalendarSelectedDate);
  document.getElementById("my-calendar-agenda").innerHTML = selectedEvents.length
    ? selectedEvents.map(event => `<article class="calendar-agenda-event">
        <div><strong>${escapeHTML(event.title)}</strong><span>${escapeHTML(eventTime(event.time || "00:00"))} · ${escapeHTML(event.venue)}</span></div>
        <span class="calendar-agenda-price">${escapeHTML(money(event.price))}</span>
        <div class="calendar-agenda-actions"><button class="ticket-button" type="button" data-ticket="${escapeHTML(event.id)}">View ticket</button></div>
      </article>`).join("")
    : '<p class="calendar-empty-day">No bookings for this date.</p>';
}
function shiftMyCalendarMonth(offset) {
  if (!myCalendarMonth) return;
  myCalendarMonth = new Date(myCalendarMonth.getFullYear(), myCalendarMonth.getMonth() + offset, 1, 12);
  const prefix = `${myCalendarMonth.getFullYear()}-${String(myCalendarMonth.getMonth() + 1).padStart(2, "0")}`;
  const firstEvent = myCalendarEvents.find(event => event.date.startsWith(prefix));
  myCalendarSelectedDate = firstEvent ? firstEvent.date : localDate(myCalendarMonth);
  renderMyEventsCalendar(myCalendarEvents);
}
const CHECKIN_STORAGE_KEY = "gatherly_checkins_v1";
function loadLocalCheckIns() {
  try {
    return JSON.parse(localStorage.getItem(CHECKIN_STORAGE_KEY) || "{}");
  } catch (_) {
    return {};
  }
}
function saveLocalCheckIn(regId, checkedIn) {
  try {
    const map = loadLocalCheckIns();
    if (checkedIn) map[regId] = true;
    else delete map[regId];
    localStorage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(map));
  } catch (_) {}
}
function getRegistrationId(registration) {
  return registration?.id || `${registration?.eventId}_${registration?.attendeeUid}`;
}
function getPassCode(registration) {
  if (registration?.ticketId) return registration.ticketId;
  const raw = getRegistrationId(registration);
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  const code = Math.abs(hash).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
  return `GTH-${code}`;
}
function isRegistrationCheckedIn(registration) {
  if (!registration) return false;
  if (typeof registration.checkedIn === "boolean") return registration.checkedIn;
  const localMap = loadLocalCheckIns();
  return Boolean(localMap[getRegistrationId(registration)]);
}
function formatCheckInTimestamp(ts) {
  if (!ts) return "—";
  const dateObj = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(dateObj.getTime())) return "—";
  return dateObj.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
async function toggleCheckIn(regId) {
  const reg = state.registrations.find(r => getRegistrationId(r) === regId);
  if (!reg || reg.status === "cancelled") return;
  if (isRegistrationCheckedIn(reg)) {
    showToast(`${reg.name || "Attendee"} is already checked in.`);
    return;
  }
  try {
    await confirmRegistrationCheckIn(regId, currentUser.uid);
    reg.checkedIn = true;
    reg.checkedInAt = new Date();
    reg.checkedInBy = currentUser.uid;
    saveLocalCheckIn(regId, true);
    renderOrganizer();
    renderAdmin();
    showToast(`${reg.name || "Attendee"} checked in!`);
  } catch (error) {
    showToast(error?.message || "Could not confirm check-in.");
  }
}

async function openTicket(eventId) {
  const event = getEvent(eventId);
  const registration = getRegistration(eventId);
  if (!event || !registration || registration.status !== "registered" || event.cancelled) {
    showToast("This ticket is no longer available.");
    return;
  }
  const passCode = getPassCode(registration);
  const checkedIn = isRegistrationCheckedIn(registration);
  document.getElementById("ticket-title").textContent = event.title;
  document.getElementById("ticket-holder").textContent = registration.name || currentUser.name;
  document.getElementById("ticket-date").textContent = `${eventDate(event.date).full} · ${eventTime(event.time || "00:00")}`;
  document.getElementById("ticket-venue").textContent = event.venue;
  document.getElementById("ticket-status").textContent = checkedIn ? "Checked in ✓" : "Booking confirmed";
  document.getElementById("ticket-price").textContent = Number(event.price) > 0 && Number(registration.paidAmount) > 0
    ? currencyAmount(Number(registration.paidAmount) / 100)
    : money(event.price);
  document.getElementById("ticket-payment-status").textContent = Number(event.price) === 0
    ? "No payment required"
    : registration.paymentId && Number(registration.paidAmount) > 0
      ? "Payment confirmed"
      : "Payment confirmation details unavailable";

  const passCodeEl = document.getElementById("ticket-pass-code");
  const checkinBadgeEl = document.getElementById("ticket-checkin-badge");
  const qrBoxEl = document.getElementById("ticket-qr-box");
  if (passCodeEl) passCodeEl.textContent = passCode;
  if (checkinBadgeEl) {
    checkinBadgeEl.textContent = checkedIn ? "✓ Checked in at entrance" : "Ready for entrance scan";
    checkinBadgeEl.classList.toggle("is-checked", checkedIn);
  }
  if (qrBoxEl) {
    const refToken = registration.qrToken || getRegistrationId(registration);
    const verificationUrl = `${window.location.origin}/?verify=1&eventId=${encodeURIComponent(event.id)}&ticket=${encodeURIComponent(passCode)}&ref=${encodeURIComponent(refToken)}`;
    try {
      qrBoxEl.innerHTML = await QRCode.toString(verificationUrl, {
        type: "svg",
        margin: 1,
        color: { dark: "#0f294a", light: "#ffffff" }
      });
    } catch (_) {
      qrBoxEl.textContent = passCode;
    }
  }
  document.getElementById("ticket-dialog").showModal();
}
function statMarkup(label, value, note) {
  return `<div class="stat-card"><span class="stat-label">${escapeHTML(label)}</span><strong class="stat-value">${escapeHTML(value)}</strong><span class="stat-note">${escapeHTML(note)}</span></div>`;
}
function dashboardEventMarkup(event) {
  const date = eventDate(event.date);
  const image = getEventImage(event);
  return `<article class="dashboard-event-row">
    <div class="dashboard-event-date"><span>${escapeHTML(date.month)}</span><strong>${escapeHTML(date.day)}</strong></div>
    <div class="dashboard-event-title">${image ? `<img class="dashboard-event-cover" src="${escapeHTML(image)}" alt="">` : ""}<div><strong>${escapeHTML(event.title)}</strong><small>${escapeHTML(event.venue)}</small></div></div>
    <div class="dashboard-event-meta"><span>${escapeHTML(eventTime(event.time || "00:00"))}</span><strong>${escapeHTML(money(event.price))}</strong></div>
    <button class="table-button dashboard-event-action" type="button" data-details="${escapeHTML(event.id)}">Details</button>
  </article>`;
}
function renderDashboard() {
  const registrations = state.registrations.filter(registration =>
    registration.attendeeUid === currentUser.uid &&
    registration.status !== "cancelled" &&
    !locallyCancelledRegistrationKeys.has(`${registration.attendeeUid}:${registration.eventId}`));
  const registeredEventIds = new Set(registrations.map(registration => registration.eventId));
  const today = localDate(new Date());
  const upcomingRegisteredEvents = registrations.map(registration => getEvent(registration.eventId))
    .filter(event => event && !event.cancelled && event.date >= today)
    .sort((left, right) => eventStartTime(left) - eventStartTime(right));
  const discoverableEvents = state.events
    .filter(event => !event.cancelled && !registeredEventIds.has(event.id) && event.date >= today)
    .sort((left, right) => eventStartTime(left) - eventStartTime(right));
  const savedCount = state.savedIds.filter(eventId => !getEvent(eventId)?.cancelled).length;
  document.getElementById("user-dashboard-stats").innerHTML = [
    statMarkup("My upcoming events", upcomingRegisteredEvents.length, upcomingRegisteredEvents.length === 1 ? "One event on your calendar" : "Registered events ahead"),
    statMarkup("My registrations", registrations.length, "Active event bookings"),
    statMarkup("Saved events", savedCount, "Events in your shortlist")
  ].join("");
  const upcomingGrid = document.getElementById("dashboard-upcoming");
  const visibleRegisteredEvents = upcomingRegisteredEvents.slice(0, 3);
  upcomingGrid.innerHTML = visibleRegisteredEvents.map(dashboardEventMarkup).join("");
  upcomingGrid.classList.toggle("hidden", visibleRegisteredEvents.length === 0);
  document.getElementById("dashboard-upcoming-empty").classList.toggle("hidden", visibleRegisteredEvents.length > 0);
  const discoverableGrid = document.getElementById("dashboard-discover-events");
  const visibleDiscoverableEvents = discoverableEvents.slice(0, 3);
  discoverableGrid.innerHTML = visibleDiscoverableEvents.map(dashboardEventMarkup).join("");
  document.getElementById("dashboard-discover-events-panel").classList.toggle("hidden", visibleDiscoverableEvents.length === 0);
}
function renderSavedEvents() {
  const savedEvents = state.events.filter(event => state.savedIds.includes(event.id) && !event.cancelled)
    .sort((left, right) => left.date.localeCompare(right.date));
  document.getElementById("saved-events-grid").innerHTML = savedEvents.map(event => cardMarkup(event)).join("");
  document.getElementById("saved-events-grid").classList.toggle("hidden", savedEvents.length === 0);
  document.getElementById("saved-events-empty").classList.toggle("hidden", savedEvents.length > 0);
}
function adminRegistrationMarkup(registration) {
  const event = getEvent(registration.eventId);
  const date = event?.date ? eventDate(event.date) : null;
  const isCancelled = registration.status === "cancelled" || Boolean(event?.cancelled);
  const status = registration.status === "cancelled"
    ? '<span class="status-tag status-cancelled">Cancelled</span>'
    : event?.cancelled
      ? '<span class="status-tag status-cancelled">Event cancelled</span>'
      : '<span class="status-tag">Registered</span>';
  const checkedIn = isRegistrationCheckedIn(registration);
  const regId = getRegistrationId(registration);
  const checkInCell = isCancelled
    ? '<span class="table-secondary">—</span>'
    : `<button class="checkin-btn ${checkedIn ? "is-checked" : ""}" type="button" data-checkin-reg="${escapeHTML(regId)}">${checkedIn ? "✓ Checked in" : "Check in"}</button>`;
  return `<tr><td><span class="table-primary">${escapeHTML(registration.name || "Gatherly attendee")}</span><span class="table-secondary">${escapeHTML(registration.email || "")}</span></td><td><span class="table-primary">${escapeHTML(event?.title || registration.eventTitle || "Event unavailable")}</span><span class="table-secondary">${escapeHTML(event?.host || "Event listing unavailable")}</span></td><td>${escapeHTML(date?.full || "—")}</td><td>${escapeHTML(event ? money(event.price) : "—")}</td><td>${status}</td><td>${checkInCell}</td></tr>`;
}
function eventManagementActionsMarkup(event) {
  if (event.cancelled) {
    return `<div class="table-actions"><span class="status-tag status-cancelled">Cancelled</span><button class="cancel-event-button" type="button" data-delete-event="${escapeHTML(event.id)}"><span>Remove</span></button></div>`;
  }
  return `<div class="table-actions">
    <button class="table-button" type="button" data-edit="${escapeHTML(event.id)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m10.8 2.2 3 3-8.5 8.5-3.5.7.7-3.5z"/><path d="m9.8 3.2 3 3"/></svg><span>Edit</span></button>
    <button class="cancel-event-button" type="button" data-cancel-event="${escapeHTML(event.id)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10v9H3zM5 2v3M11 2v3M3 7h10"/><path d="m6 9 4 3m0-3-4 3"/></svg><span>Cancel</span></button>
    <button class="cancel-event-button" type="button" data-delete-event="${escapeHTML(event.id)}"><span>Delete</span></button>
  </div>`;
}
function eventTicketValueMarkup(event) {
  if (state.registrationsError) {
    return '<span class="table-secondary">Booking data unavailable</span>';
  }
  if (!state.registrationsLoaded) {
    return '<span class="table-secondary">Loading bookings…</span>';
  }
  if (event.cancelled) {
    return '<span class="table-primary ticket-value-amount">₹0</span><span class="table-secondary">Event cancelled</span>';
  }
  const activeRegistrations = state.registrations.filter(registration =>
    registration.eventId === event.id && registration.status === "registered").length;
  const total = activeRegistrations * Number(event.price || 0);
  return `<span class="table-primary ticket-value-amount">${escapeHTML(currencyAmount(total))}</span><span class="table-secondary">${activeRegistrations} active ${activeRegistrations === 1 ? "registration" : "registrations"}</span>`;
}
function renderAdminUsers() {
  const table = document.getElementById("admin-users");
  if (!state.usersLoaded) {
    table.innerHTML = '<tr><td colspan="3">Loading account access…</td></tr>';
    return;
  }
  if (state.usersError) {
    table.innerHTML = `<tr><td colspan="3">${escapeHTML(state.usersError)}</td></tr>`;
    return;
  }
  if (!state.users.length) {
    table.innerHTML = '<tr><td colspan="3">No Gatherly accounts found.</td></tr>';
    return;
  }
  table.innerHTML = state.users.map(user => {
    const name = user.displayName || user.email || "Gatherly member";
    const userId = user.uid || user.id;
    const isCurrentUser = userId === currentUser.uid;
    const role = ["user", "organizer", "admin"].includes(user.role) ? user.role : "user";
    return `<tr><td><span class="table-primary">${escapeHTML(name)}</span><span class="table-secondary">${escapeHTML(user.email || "")}</span></td><td><select class="admin-user-role" data-user-role="${escapeHTML(userId)}" aria-label="Portal role for ${escapeHTML(name)}" ${isCurrentUser ? "disabled" : ""}><option value="user" ${role === "user" ? "selected" : ""}>Event attendee</option><option value="organizer" ${role === "organizer" ? "selected" : ""}>Event organizer</option><option value="admin" ${role === "admin" ? "selected" : ""}>Admin</option></select></td><td>${isCurrentUser ? '<span class="table-secondary">Your own role is protected</span>' : `<button class="table-button" type="button" data-save-user-role="${escapeHTML(userId)}">Save access</button>`}</td></tr>`;
  }).join("");
}
let adminCommissionMode = "event";
function getCommissionRate() {
  const raw = localStorage.getItem("gatherly_commission_rate");
  if (raw === null || raw.trim() === "") return 10;
  const saved = Number(raw);
  if (!Number.isNaN(saved) && saved >= 0 && saved <= 50) return saved;
  return 10;
}
function renderAdminCommission(activeRegistrations) {
  const kpisEl = document.getElementById("admin-commission-kpis");
  const chartEl = document.getElementById("admin-commission-chart");
  const rateInput = document.getElementById("admin-commission-rate");
  if (!kpisEl || !chartEl || currentProfile?.role !== "admin") return;

  const rate = getCommissionRate();
  if (rateInput && Number(rateInput.value) !== rate) rateInput.value = String(rate);

  const paidEntries = activeRegistrations
    .map(reg => {
      const ev = getEvent(reg.eventId);
      const price = Number(ev?.price ?? reg.price ?? 0);
      return {
        eventId: reg.eventId,
        title: ev?.title || reg.eventTitle || "Event",
        date: ev?.date || reg.date || "",
        price
      };
    })
    .filter(item => item.price > 0);

  // Build grouped series by Event or by Month
  const bucketMap = new Map();
  if (adminCommissionMode === "month") {
    paidEntries.forEach(item => {
      const monthKey = item.date ? item.date.slice(0, 7) : "Upcoming";
      const current = bucketMap.get(monthKey) || { key: monthKey, label: monthKey, gross: 0, bookings: 0 };
      current.gross += item.price;
      current.bookings += 1;
      bucketMap.set(monthKey, current);
    });
  } else {
    paidEntries.forEach(item => {
      const current = bucketMap.get(item.eventId) || { key: item.date || item.title, label: item.title, gross: 0, bookings: 0 };
      current.gross += item.price;
      current.bookings += 1;
      bucketMap.set(item.eventId, current);
    });
  }

  const series = Array.from(bucketMap.values())
    .sort((a, b) => String(a.key).localeCompare(String(b.key)))
    .map(bucket => ({
      ...bucket,
      commission: (bucket.gross * rate) / 100
    }));

  const isSample = series.length === 0;
  const sampleSeriesByMonth = [
    { label: "Jul", gross: 1800, bookings: 6 },
    { label: "Aug", gross: 2600, bookings: 9 },
    { label: "Sep", gross: 2100, bookings: 7 },
    { label: "Oct", gross: 3200, bookings: 11 },
    { label: "Nov", gross: 3900, bookings: 13 },
    { label: "Dec", gross: 4600, bookings: 15 }
  ];
  const sampleSeriesByEvent = [
    { label: "Golden Hour", gross: 2400, bookings: 6 },
    { label: "Supper Club", gross: 3150, bookings: 7 },
    { label: "Prints & People", gross: 1800, bookings: 6 },
    { label: "Slow Sunday", gross: 2800, bookings: 8 },
    { label: "Indie Night", gross: 4490, bookings: 9 },
    { label: "Street Food", gross: 3590, bookings: 9 }
  ];
  const chartSeries = isSample
    ? (adminCommissionMode === "month" ? sampleSeriesByMonth : sampleSeriesByEvent).map(item => ({
        ...item,
        commission: (item.gross * rate) / 100
      }))
    : series;

  const grossTotal = isSample
    ? chartSeries.reduce((sum, item) => sum + item.gross, 0)
    : paidEntries.reduce((sum, item) => sum + item.price, 0);
  const commissionTotal = (grossTotal * rate) / 100;
  const netPayout = grossTotal - commissionTotal;
  const totalPaidCount = isSample
    ? chartSeries.reduce((sum, item) => sum + item.bookings, 0)
    : paidEntries.length;

  let trendText = "0%";
  let trendClass = "is-flat";
  let trendArrow = "→";
  let trendNote = "Need 2+ periods to compare";
  if (chartSeries.length >= 2) {
    const prev = chartSeries[chartSeries.length - 2].commission;
    const latest = chartSeries[chartSeries.length - 1].commission;
    const diff = latest - prev;
    const pct = prev > 0 ? Math.round((diff / prev) * 100) : (latest > 0 ? 100 : 0);
    if (diff > 0) {
      trendClass = "is-up";
      trendArrow = "▲";
      trendText = `+${pct}%`;
      trendNote = `Up vs ${chartSeries[chartSeries.length - 2].label.slice(0, 16)}`;
    } else if (diff < 0) {
      trendClass = "is-down";
      trendArrow = "▼";
      trendText = `${pct}%`;
      trendNote = `Down vs ${chartSeries[chartSeries.length - 2].label.slice(0, 16)}`;
    } else {
      trendNote = "Unchanged from previous";
    }
  }

  kpisEl.innerHTML = [
    `<div class="commission-kpi"><span>Platform commission (${rate}%)</span><strong>${escapeHTML(currencyAmount(commissionTotal))}</strong><small>${totalPaidCount} paid bookings${isSample ? " (sample)" : ""}</small></div>`,
    `<div class="commission-kpi"><span>Gross ticket volume</span><strong>${escapeHTML(currencyAmount(grossTotal))}</strong><small>Total paid ticket sales</small></div>`,
    `<div class="commission-kpi"><span>Net organizer payout</span><strong>${escapeHTML(currencyAmount(netPayout))}</strong><small>${100 - rate}% distributed to hosts</small></div>`,
    `<div class="commission-kpi"><span>Commission trend</span><strong><span class="commission-trend-badge ${trendClass}">${trendArrow} ${escapeHTML(trendText)}</span></strong><small>${escapeHTML(trendNote)}</small></div>`
  ].join("");

  const width = 680;
  const height = 235;
  const padL = 58;
  const padR = 26;
  const padT = 26;
  const padB = 40;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(...chartSeries.map(s => s.commission), 10);

  const coords = chartSeries.map((item, idx) => {
    const x = chartSeries.length === 1 ? padL + plotW / 2 : padL + (idx / (chartSeries.length - 1)) * plotW;
    const y = padT + plotH - (item.commission / maxVal) * plotH;
    const prevVal = idx > 0 ? chartSeries[idx - 1].commission : item.commission;
    const dotColor = idx === 0 ? "#2563eb" : item.commission >= prevVal ? "#10b981" : "#f43f5e";
    return { ...item, x, y, dotColor };
  });

  const linePoints = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPoints = `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${linePoints} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
    const y = padT + plotH - ratio * plotH;
    const val = Math.round(maxVal * ratio);
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="3 3" />
      <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#334155" font-size="11" font-weight="600">₹${val}</text>
    `;
  }).join("");

  const dotsMarkup = coords.map(c => {
    const shortLabel = c.label.length > 11 ? `${c.label.slice(0, 10)}…` : c.label;
    return `
      <g>
        <text x="${c.x.toFixed(1)}" y="${(c.y - 11).toFixed(1)}" text-anchor="middle" fill="#0f294a" font-size="10" font-weight="700">₹${Math.round(c.commission)}</text>
        <circle class="commission-point" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5.5" fill="${c.dotColor}" stroke="#ffffff" stroke-width="2.2"
          data-tip-title="${escapeHTML(c.label)}"
          data-tip-line1="Commission: ${escapeHTML(currencyAmount(c.commission))}"
          data-tip-line2="Gross: ${escapeHTML(currencyAmount(c.gross))} · ${c.bookings} bookings">
        </circle>
        <text x="${c.x.toFixed(1)}" y="${height - 12}" text-anchor="middle" fill="#1e293b" font-size="10.5" font-weight="700">${escapeHTML(shortLabel)}</text>
      </g>
    `;
  }).join("");

  chartEl.innerHTML = `
    <div class="commission-chart-head">
      <strong>Commission Rise &amp; Decrease (${adminCommissionMode === "month" ? "Monthly" : "Per Event"})</strong>
      <span class="chart-legend"><i class="legend-up">● Rise</i> <i class="legend-down">● Decrease</i></span>
    </div>
    <svg class="commission-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Commission trend chart">
      <defs>
        <linearGradient id="commissionLineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#2563eb"/>
          <stop offset="50%" stop-color="#6366f1"/>
          <stop offset="100%" stop-color="#06b6d4"/>
        </linearGradient>
        <linearGradient id="commissionAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.32"/>
          <stop offset="60%" stop-color="#06b6d4" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${gridLines}
      <polygon points="${areaPoints}" fill="url(#commissionAreaGrad)" />
      <polyline points="${linePoints}" fill="none" stroke="url(#commissionLineGrad)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      ${dotsMarkup}
    </svg>
    <div class="chart-tooltip hidden"></div>
  `;
  bindChartTooltips(chartEl);

  const pieEl = document.getElementById("admin-commission-pie");
  if (pieEl) {
    const PIE_COLORS = ["#2563eb", "#6366f1", "#06b6d4", "#10b981", "#f59e0b", "#f43f5e"];
    const catMap = new Map();
    if (!isSample) {
      paidEntries.forEach(item => {
        const ev = getEvent(item.eventId);
        const cat = ev?.category || "Other";
        catMap.set(cat, (catMap.get(cat) || 0) + (item.price * rate) / 100);
      });
    } else {
      [
        ["Music", 34],
        ["Food & Drink", 24],
        ["Arts & Culture", 16],
        ["Wellness", 14],
        ["Outdoors", 12]
      ].forEach(([cat, pct]) => catMap.set(cat, Math.round((commissionTotal * pct) / 100)));
    }
    const slicesRaw = Array.from(catMap.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
    const totalPie = slicesRaw.reduce((sum, s) => sum + s.value, 0) || 1;
    const cx = 90, cy = 90, rOuter = 74, rInner = 46;
    let startAngle = -Math.PI / 2;

    const slicesMarkup = slicesRaw.map((slice, idx) => {
      const fraction = slice.value / totalPie;
      const angle = fraction * Math.PI * 2;
      const endAngle = startAngle + angle;
      const color = PIE_COLORS[idx % PIE_COLORS.length];
      const pct = Math.round(fraction * 100);

      let pathD = "";
      if (fraction >= 0.999) {
        pathD = `M ${cx} ${cy - rOuter} A ${rOuter} ${rOuter} 0 1 1 ${cx - 0.01} ${cy - rOuter} Z M ${cx} ${cy - rInner} A ${rInner} ${rInner} 0 1 0 ${cx - 0.01} ${cy - rInner} Z`;
      } else {
        const x1 = cx + rOuter * Math.cos(startAngle);
        const y1 = cy + rOuter * Math.sin(startAngle);
        const x2 = cx + rOuter * Math.cos(endAngle);
        const y2 = cy + rOuter * Math.sin(endAngle);
        const x3 = cx + rInner * Math.cos(endAngle);
        const y3 = cy + rInner * Math.sin(endAngle);
        const x4 = cx + rInner * Math.cos(startAngle);
        const y4 = cy + rInner * Math.sin(startAngle);
        const largeArc = angle > Math.PI ? 1 : 0;
        pathD = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
      }
      startAngle = endAngle;
      return `<path class="pie-slice" d="${pathD}" fill="${color}" stroke="#ffffff" stroke-width="2" data-pie-label="${escapeHTML(slice.label)}" data-pie-pct="${pct}%" data-pie-val="${escapeHTML(currencyAmount(slice.value))}"></path>`;
    }).join("");

    const legendMarkup = slicesRaw.map((slice, idx) => {
      const color = PIE_COLORS[idx % PIE_COLORS.length];
      const pct = Math.round((slice.value / totalPie) * 100);
      return `<div class="pie-legend-item"><span class="pie-legend-dot" style="background:${color}"></span><span class="pie-legend-label">${escapeHTML(slice.label)}</span><span class="pie-legend-val">${pct}%</span></div>`;
    }).join("");

    pieEl.innerHTML = `
      <div class="commission-chart-head">
        <strong>Category Share</strong>
        <span>${isSample ? "Sample split" : "Live split"}</span>
      </div>
      <div class="pie-layout">
        <svg class="pie-svg" viewBox="0 0 180 180" role="img" aria-label="Commission share by category">
          ${slicesMarkup}
          <text class="pie-center-pct" x="${cx}" y="${cy - 2}" text-anchor="middle" fill="#0f294a" font-size="16" font-weight="800">${escapeHTML(currencyAmount(commissionTotal))}</text>
          <text class="pie-center-lbl" x="${cx}" y="${cy + 15}" text-anchor="middle" fill="#64748b" font-size="10" font-weight="700">Total Commission</text>
        </svg>
        <div class="pie-legend">${legendMarkup}</div>
      </div>
    `;

    const centerPct = pieEl.querySelector(".pie-center-pct");
    const centerLbl = pieEl.querySelector(".pie-center-lbl");
    pieEl.querySelectorAll(".pie-slice").forEach(el => {
      const showSlice = () => {
        if (centerPct) centerPct.textContent = `${el.dataset.piePct} (${el.dataset.pieVal})`;
        if (centerLbl) centerLbl.textContent = el.dataset.pieLabel || "";
      };
      el.addEventListener("mouseenter", showSlice);
      el.addEventListener("click", showSlice);
      el.addEventListener("mouseleave", () => {
        if (centerPct) centerPct.textContent = currencyAmount(commissionTotal);
        if (centerLbl) centerLbl.textContent = "Total Commission";
      });
    });
  }
}

function renderAdmin() {
  const activeRegistrations = state.registrations.filter(registration =>
    registration.status !== "cancelled" && !getEvent(registration.eventId)?.cancelled);
  const tickets = activeRegistrations.length;
  const revenue = activeRegistrations.reduce((total, registration) => total + (getEvent(registration.eventId)?.price || 0), 0);
  const people = new Set(activeRegistrations.map(registration => String(registration.email || "").toLowerCase())).size;
  const activeEvents = state.events.filter(event => !event.cancelled).length;
  document.getElementById("admin-stats").innerHTML = [
    statMarkup("Active events", activeEvents, "Cancelled listings are hidden unless refunds need action"),
    statMarkup("Registrations", tickets, "All attendee sign-ups"),
    statMarkup("Ticket value", money(revenue), "Active registrations at current prices"),
    statMarkup("Attendees", people, "Unique registered emails")
  ].join("");
  renderAdminCommission(activeRegistrations);
  const search = adminRegistrationSearch.trim().toLowerCase();
  const filteredRegistrations = state.registrations.filter(registration => {
    const event = getEvent(registration.eventId);
    const isCancelled = registration.status === "cancelled" || Boolean(event?.cancelled);
    const statusMatches = adminRegistrationStatus === "all" ||
      (adminRegistrationStatus === "active" && !isCancelled) ||
      (adminRegistrationStatus === "cancelled" && isCancelled);
    const searchMatches = !search || [
      registration.name,
      registration.email,
      event?.title,
      registration.eventTitle
    ].some(value => String(value || "").toLowerCase().includes(search));
    return statusMatches && searchMatches;
  });
  const registrationRows = document.getElementById("admin-registrations");
  registrationRows.innerHTML = state.registrationsError
    ? `<tr><td colspan="6">${escapeHTML(state.registrationsError)}</td></tr>`
    : filteredRegistrations.length
      ? filteredRegistrations.map(adminRegistrationMarkup).join("")
      : `<tr><td colspan="6">${state.registrations.length ? "No registrations match these filters." : "No registrations yet. Confirmed free and paid bookings will appear here."}</td></tr>`;
  renderAdminUsers();
  document.getElementById("admin-events").innerHTML = state.events
    .filter(event => !event.cancelled)
    .map(event => {
    const date = eventDate(event.date);
    const action = eventManagementActionsMarkup(event);
    const image = getEventImage(event);
    return `<tr><td><div class="portal-event-title">${image ? `<img src="${escapeHTML(image)}" alt="">` : ""}<div><span class="table-primary">${escapeHTML(event.title)}</span><span class="table-secondary">${escapeHTML(event.host)}</span></div></div></td><td>${escapeHTML(event.category)}</td><td>${escapeHTML(date.full)}</td><td>${Number(event.attendees || 0)} / ${Number(event.capacity || 0)}</td><td class="ticket-value-cell">${eventTicketValueMarkup(event)}</td><td><input class="price-edit" type="number" min="0" max="499.99" step="0.01" value="${escapeHTML(event.price)}" aria-label="Ticket price in rupees for ${escapeHTML(event.title)}" ${event.cancelled ? "disabled" : ""}><button class="save-price" type="button" data-price="${escapeHTML(event.id)}" ${event.cancelled ? "disabled" : ""}>Save</button></td><td>${action}</td></tr>`;
  }).join("");
}
function renderOrganizer() {
  const events = state.events.filter(event => state.organizerIds.includes(event.id));
  const activeEvents = events.filter(event => !event.cancelled);
  const visibleEvents = events.filter(event => !event.cancelled);
  const attendeeCount = activeEvents.reduce((total, event) => total + Number(event.attendees), 0);
  const registrations = state.registrations.filter(registration =>
    state.organizerIds.includes(registration.eventId) && registration.status !== "cancelled" && !getEvent(registration.eventId)?.cancelled).length;
  const revenue = state.registrations.reduce((total, registration) => {
    const event = getEvent(registration.eventId);
    return total + (event && !event.cancelled && registration.status !== "cancelled" && state.organizerIds.includes(event.id) ? Number(event.price) : 0);
  }, 0);
  document.getElementById("organizer-stats").innerHTML = [
    statMarkup("Your active events", activeEvents.length, `${events.length - activeEvents.length} cancelled`),
    statMarkup("Event attendees", attendeeCount, "Total across your events"),
    statMarkup("New registrations", registrations, "Saved in Firestore"),
    statMarkup("Ticket value", money(revenue), "Based on current ticket prices")
  ].join("");
  const orgChartEl = document.getElementById("organizer-analytics-chart");
  if (orgChartEl) {
    const sortedOrgEvents = [...activeEvents].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    const orgPointsSource = sortedOrgEvents.length
      ? sortedOrgEvents.map(ev => ({ title: ev.title, val: Number(ev.attendees || 0) }))
      : [
          { title: "Week 1", val: 18 },
          { title: "Week 2", val: 32 },
          { title: "Week 3", val: 27 },
          { title: "Week 4", val: 48 },
          { title: "Week 5", val: 64 }
        ];
    const w = 680, h = 210, pL = 48, pR = 24, pT = 24, pB = 38;
    const pw = w - pL - pR, ph = h - pT - pB;
    const maxAtt = Math.max(...orgPointsSource.map(e => e.val), 5);
    const pts = orgPointsSource.map((ev, i) => {
      const x = orgPointsSource.length === 1 ? pL + pw / 2 : pL + (i / (orgPointsSource.length - 1)) * pw;
      const y = pT + ph - (ev.val / maxAtt) * ph;
      const prev = i > 0 ? orgPointsSource[i - 1].val : ev.val;
      const dotColor = i === 0 ? "#2563eb" : ev.val >= prev ? "#10b981" : "#f43f5e";
      return { title: ev.title, val: ev.val, x, y, dotColor };
    });
    const linePts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const areaPts = `${pts[0].x.toFixed(1)},${(pT + ph).toFixed(1)} ${linePts} ${pts[pts.length - 1].x.toFixed(1)},${(pT + ph).toFixed(1)}`;
    const grid = [0, 0.5, 1].map(r => {
      const y = pT + ph - r * ph;
      return `<line x1="${pL}" y1="${y.toFixed(1)}" x2="${w - pR}" y2="${y.toFixed(1)}" stroke="#cbd5e1" stroke-dasharray="3 3"/><text x="${pL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#334155" font-size="11" font-weight="600">${Math.round(maxAtt * r)}</text>`;
    }).join("");
    const dots = pts.map(p => `<g><text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" fill="#0f294a" font-size="10" font-weight="700">${p.val}</text><circle class="commission-point" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" fill="${p.dotColor}" stroke="#ffffff" stroke-width="2.2" data-tip-title="${escapeHTML(p.title)}" data-tip-line1="Attendees: ${p.val}" data-tip-line2="Live organizer analytics"></circle><text x="${p.x.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="#1e293b" font-size="10.5" font-weight="700">${escapeHTML(p.title.length > 11 ? `${p.title.slice(0, 10)}…` : p.title)}</text></g>`).join("");
    orgChartEl.innerHTML = `<svg class="commission-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Organizer event attendance chart"><defs><linearGradient id="orgLineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#2563eb"/><stop offset="50%" stop-color="#6366f1"/><stop offset="100%" stop-color="#06b6d4"/></linearGradient><linearGradient id="orgAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.30"/><stop offset="100%" stop-color="#06b6d4" stop-opacity="0.02"/></linearGradient></defs>${grid}<polygon points="${areaPts}" fill="url(#orgAreaGrad)"/><polyline points="${linePts}" fill="none" stroke="url(#orgLineGrad)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>${dots}</svg><div class="chart-tooltip hidden"></div>`;
    bindChartTooltips(orgChartEl);
  }
  document.getElementById("organizer-events").innerHTML = visibleEvents.length ? visibleEvents.map(event => {
    const date = eventDate(event.date);
    const remaining = Math.max(0, event.capacity - event.attendees);
    const actions = eventManagementActionsMarkup(event);
    const image = getEventImage(event);
    return `<tr><td><div class="portal-event-title">${image ? `<img src="${escapeHTML(image)}" alt="">` : ""}<div><span class="table-primary">${escapeHTML(event.title)}</span><span class="table-secondary">${escapeHTML(event.category)} · ${escapeHTML(event.venue)}</span></div></div></td><td>${escapeHTML(date.full)}</td><td>${event.attendees} / ${event.capacity}<span class="table-secondary">${remaining} spots left</span></td><td class="ticket-value-cell">${eventTicketValueMarkup(event)}</td><td>${escapeHTML(money(event.price))}</td><td>${actions}</td></tr>`;
  }).join("") : '<tr><td colspan="6">No active events yet.</td></tr>';
  renderOrganizerCheckIns();
}
let organizerCheckInSearch = "";
function renderOrganizerCheckIns() {
  const tbody = document.getElementById("organizer-checkins");
  const summaryEl = document.getElementById("organizer-checkin-summary");
  const statsEl = document.getElementById("organizer-attendance-stats");
  const selectEl = document.getElementById("scanner-event-select");
  if (!tbody) return;

  const orgEvents = state.events.filter(ev => !ev.cancelled && (state.organizerIds.includes(ev.id) || currentProfile?.role === "admin"));
  if (selectEl) {
    const prev = selectEl.value || "all";
    selectEl.innerHTML = `<option value="all">All my events</option>${orgEvents.map(ev => `<option value="${escapeHTML(ev.id)}">${escapeHTML(ev.title)}</option>`).join("")}`;
    if (["all", ...orgEvents.map(e => e.id)].includes(prev)) selectEl.value = prev;
  }

  const orgRegs = state.registrations.filter(reg =>
    reg.status !== "cancelled" &&
    !getEvent(reg.eventId)?.cancelled &&
    (state.organizerIds.includes(reg.eventId) || reg.organizerUid === currentUser?.uid || currentProfile?.role === "admin")
  );
  const totalReg = orgRegs.length;
  const checkedInCount = orgRegs.filter(isRegistrationCheckedIn).length;
  const pendingCount = Math.max(0, totalReg - checkedInCount);
  const pct = totalReg > 0 ? Math.round((checkedInCount / totalReg) * 100) : 0;

  if (summaryEl) summaryEl.textContent = `${checkedInCount} / ${totalReg} CHECKED IN`;
  if (statsEl) {
    statsEl.innerHTML = [
      statMarkup("Registered attendees", totalReg, "Confirmed bookings"),
      statMarkup("Checked-in attendees", checkedInCount, "Verified at entrance"),
      statMarkup("Pending check-ins", pendingCount, "Awaiting arrival"),
      statMarkup("Attendance rate", `${pct}%`, "Live check-in percentage")
    ].join("");
  }

  const q = organizerCheckInSearch.trim().toLowerCase();
  const filtered = orgRegs.filter(reg => {
    if (!q) return true;
    const ev = getEvent(reg.eventId);
    const passCode = getPassCode(reg).toLowerCase();
    return [reg.name, reg.email, ev?.title, reg.eventTitle, passCode].some(v => String(v || "").toLowerCase().includes(q));
  });

  tbody.innerHTML = filtered.length
    ? filtered.map(reg => {
        const ev = getEvent(reg.eventId);
        const passCode = getPassCode(reg);
        const checkedIn = isRegistrationCheckedIn(reg);
        const timeText = checkedIn ? formatCheckInTimestamp(reg.checkedInAt) : "—";
        return `<tr>
          <td><span class="table-primary">${escapeHTML(reg.name || "Gatherly attendee")}</span><span class="table-secondary">${escapeHTML(reg.email || "")}</span></td>
          <td><span class="pass-code-pill">${escapeHTML(passCode)}</span></td>
          <td><span class="table-primary">${escapeHTML(ev?.title || reg.eventTitle || "Event")}</span></td>
          <td><span class="status-tag">${checkedIn ? "Checked in" : "Pending"}</span></td>
          <td><span class="table-secondary">${escapeHTML(timeText)}</span></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="5">${orgRegs.length ? "No attendees match your filter." : "No active attendee registrations for your events yet."}</td></tr>`;
}
function paymentServiceError(error) {
  const code = error?.code || "";
  const messages = {
    "functions/unauthenticated": "Sign in to continue with checkout.",
    "functions/not-found": "This event or checkout order could not be found.",
    "functions/already-exists": "You are already registered for this event.",
    "functions/failed-precondition": error?.message || "Checkout could not be completed. Please try again.",
    "functions/permission-denied": error?.message || "Payment verification failed. Please contact support.",
    "functions/invalid-argument": error?.message || "Invalid payment details. Please try again.",
    "functions/internal": error?.message || "A payment error occurred. Please try again or contact support.",
    "functions/unavailable": "Checkout is temporarily unavailable. Please try again shortly.",
    "functions/resource-exhausted": "Too many requests. Please wait a moment and try again."
  };
  return messages[code] || error?.message || "Payment could not be completed. Please try again.";
}
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
const REMINDER_STORAGE_KEY = "gatherly_reminders_v1";
function loadEventReminders() {
  try {
    return JSON.parse(localStorage.getItem(REMINDER_STORAGE_KEY) || "{}");
  } catch (_) {
    return {};
  }
}
function saveEventReminders(map) {
  try {
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(map));
  } catch (_) {}
}
function hasEventReminder(eventId) {
  const reminders = loadEventReminders();
  return Boolean(reminders[`${currentUser?.uid || "guest"}:${eventId}`]);
}
let remindTargetEventId = "";
function toggleEventReminder(eventId) {
  const event = getEvent(eventId);
  const dialog = document.getElementById("remind-dialog");
  const sub = document.getElementById("remind-dialog-sub");
  const removeBtn = document.getElementById("remind-remove-btn");
  if (!event || !dialog) return;
  remindTargetEventId = eventId;
  if (sub) sub.textContent = `${event.title} · ${event.date} at ${eventTime(event.time)}`;
  if (removeBtn) removeBtn.classList.toggle("hidden", !hasEventReminder(eventId));
  dialog.showModal();
}
function applyEventReminder(mins) {
  const event = getEvent(remindTargetEventId);
  if (!event) return;
  const key = `${currentUser?.uid || "guest"}:${event.id}`;
  const reminders = loadEventReminders();
  const startsAt = new Date(`${event.date}T${event.time || "00:00"}:00`).getTime();
  const triggerAt = mins === 0 ? Date.now() + 3000 : Math.max(Date.now() + 3000, startsAt - mins * 60 * 1000);
  reminders[key] = {
    eventId: event.id,
    title: event.title,
    timeLabel: eventTime(event.time),
    date: event.date,
    triggerAt,
    mins
  };
  saveEventReminders(reminders);
  renderMyEvents();
  const delay = Math.min(triggerAt - Date.now(), 2147483647);
  setTimeout(() => {
    renderNotifications();
    showToast(`Reminder: "${event.title}" (${eventTime(event.time)})`);
  }, Math.max(100, delay));
  document.getElementById("remind-dialog")?.close();
  showToast(mins === 0 ? `Reminder set! Notification will arrive in 3 seconds.` : `Reminder set ${mins} min before "${event.title}".`);
}
function bindChartTooltips(wrap) {
  const tooltip = wrap?.querySelector(".chart-tooltip");
  if (!wrap || !tooltip) return;
  wrap.querySelectorAll(".commission-point").forEach(dot => {
    const show = () => {
      const wrapRect = wrap.getBoundingClientRect();
      const dotRect = dot.getBoundingClientRect();
      const left = dotRect.left - wrapRect.left + dotRect.width / 2;
      const top = dotRect.top - wrapRect.top;
      tooltip.innerHTML = `<strong>${escapeHTML(dot.dataset.tipTitle || "")}</strong><div>${escapeHTML(dot.dataset.tipLine1 || "")}</div><div>${escapeHTML(dot.dataset.tipLine2 || "")}</div>`;
      tooltip.style.left = `${Math.max(82, Math.min(wrapRect.width - 82, left))}px`;
      tooltip.style.top = `${Math.max(46, top)}px`;
      tooltip.classList.remove("hidden");
    };
    dot.addEventListener("mouseenter", show);
    dot.addEventListener("click", show);
    dot.addEventListener("mouseleave", () => tooltip.classList.add("hidden"));
  });
}

function getNotificationItems() {
  const now = Date.now();
  const items = [];
  const reminders = loadEventReminders();
  Object.entries(reminders).forEach(([key, rem]) => {
    if (!key.startsWith(`${currentUser?.uid || "guest"}:`)) return;
    if (rem.triggerAt <= now) {
      items.push({
        id: `reminder-${rem.eventId}-${rem.triggerAt}`,
        title: "Event reminder",
        message: `${rem.title} is scheduled for ${rem.date} at ${rem.timeLabel}.`,
        kind: "upcoming",
        eventId: rem.eventId,
        sortAt: rem.triggerAt,
        time: notificationTime(rem.triggerAt)
      });
    }
  });
  state.registrations.forEach(registration => {
    if (pendingRegistrationCancellations.has(`${registration.attendeeUid}:${registration.eventId}`)) return;
    const event = getEvent(registration.eventId);
    const eventTitle = event?.title || registration.eventTitle || "an event";
    const createdAt = registration.createdAt?.toMillis?.() || 0;
    const attendee = registration.attendeeUid === currentUser.uid;
    const organizer = registration.organizerUid === currentUser.uid || state.organizerIds.includes(registration.eventId);
    let title = "";
    let message = "";
    let kind = "activity";
    let sortAt = createdAt || now;
    let idSuffix = registration.status;

    if (activePortal === "user" && attendee) {
      if (registration.status === "cancelled") {
        title = "Registration cancelled";
        message = `Your registration for ${eventTitle} was cancelled.`;
        kind = "cancelled";
      } else if (event?.cancelled) {
        title = "Event cancelled";
        message = `${eventTitle} has been cancelled.`;
        kind = "cancelled";
      } else if (event) {
        const startsAt = new Date(`${event.date}T${event.time || "00:00"}:00`).getTime();
        if (startsAt > now && startsAt <= now + 24 * 60 * 60 * 1000) {
          title = "Your event is coming up";
          message = `${eventTitle} starts ${eventTime(event.time)}.`;
          kind = "upcoming";
          sortAt = startsAt;
          idSuffix = `upcoming-${event.date}`;
        } else {
          title = "Registration confirmed";
          message = `You're on the list for ${eventTitle}.`;
        }
      }
    } else if (activePortal === "organizer" && organizer) {
      title = registration.status === "cancelled" ? "Registration cancelled" : "New attendee";
      message = registration.status === "cancelled"
        ? `${registration.name || "An attendee"} cancelled ${eventTitle}.`
        : `${registration.name || "An attendee"} registered for ${eventTitle}.`;
      kind = registration.status === "cancelled" ? "cancelled" : "activity";
    } else if (activePortal === "admin") {
      title = registration.status === "cancelled" ? "Registration cancelled" : "New registration";
      message = registration.status === "cancelled"
        ? `${registration.name || "An attendee"} cancelled ${eventTitle}.`
        : `${registration.name || "An attendee"} registered for ${eventTitle}.`;
      kind = registration.status === "cancelled" ? "cancelled" : "activity";
    }

    if (!title) return;
    items.push({
      id: `${registration.id}-${idSuffix}-${createdAt}`,
      title,
      message,
      kind,
      eventId: registration.eventId,
      sortAt,
      time: notificationTime(sortAt)
    });
  });
  return items.sort((left, right) => right.sortAt - left.sortAt).slice(0, 40);
}
function notificationTime(timestamp) {
  const difference = timestamp - Date.now();
  if (difference > 0) {
    const hours = Math.max(1, Math.ceil(difference / (60 * 60 * 1000)));
    return `In ${hours}h`;
  }
  const elapsed = -difference;
  if (elapsed < 60 * 60 * 1000) return `${Math.max(1, Math.floor(elapsed / 60000))}m ago`;
  if (elapsed < 24 * 60 * 60 * 1000) return `${Math.floor(elapsed / (60 * 60 * 1000))}h ago`;
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(timestamp));
}
function notificationStorageKey() {
  return `gatherly-notifications:${currentUser.uid}:${activePortal}`;
}
function loadReadNotifications() {
  readNotificationStorageKey = notificationStorageKey();
  notificationBaselineReady = false;
  knownNotificationIds = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(readNotificationStorageKey) || "[]");
    if (!Array.isArray(stored)) throw new Error("Saved notification read state is invalid.");
    readNotificationIds = new Set(stored.filter(id => typeof id === "string"));
  } catch (error) {
    console.error("Could not load notification read state.", error);
    readNotificationIds = new Set();
    showToast("Could not load notification read status.");
  }
}
function saveReadNotifications() {
  try {
    localStorage.setItem(readNotificationStorageKey, JSON.stringify([...readNotificationIds].slice(-200)));
  } catch (error) {
    console.error("Could not save notification read state.", error);
    showToast("Could not save notification read status.");
  }
}
function renderNotifications() {
  const items = getNotificationItems();
  if (state.registrationsLoaded) {
    const currentIds = new Set(items.map(item => item.id));
    if (!notificationBaselineReady) {
      knownNotificationIds = currentIds;
      notificationBaselineReady = true;
    } else {
      const newItems = items.filter(item =>
        !knownNotificationIds.has(item.id) && !readNotificationIds.has(item.id)
      );
      if (newItems.length === 1) {
        showToast(`${newItems[0].title}: ${newItems[0].message}`);
      } else if (newItems.length > 1) {
        showToast(`${newItems.length} new Gatherly notifications.`);
      }
      knownNotificationIds = currentIds;
    }
  }
  const unreadCount = items.filter(item => !readNotificationIds.has(item.id)).length;
  notificationCount.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
  notificationCount.classList.toggle("hidden", unreadCount === 0);
  notificationButton.setAttribute("aria-label", unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications");
  markNotificationsReadButton.disabled = unreadCount === 0;
  notificationList.innerHTML = items.length
    ? items.map(item => `<button class="notification-item ${readNotificationIds.has(item.id) ? "read" : "unread"} ${item.kind}" type="button" data-notification-id="${escapeHTML(item.id)}" data-event-id="${escapeHTML(item.eventId || "")}">
        <span class="notification-indicator" aria-hidden="true"></span>
        <span class="notification-copy"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.message)}</span><small>${escapeHTML(item.time)}</small></span>
      </button>`).join("")
    : '<div class="notification-empty"><strong>No notifications yet.</strong><p>Booking updates and event reminders will appear here when they happen.</p></div>';
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && currentUser) renderNotifications();
});
function setNotificationPanelOpen(open) {
  notificationPanel.classList.toggle("hidden", !open);
  notificationButton.setAttribute("aria-expanded", String(open));
  if (open) positionNotificationPanel();
}
function positionNotificationPanel() {
  if (window.matchMedia("(max-width: 650px)").matches) {
    notificationPanel.style.removeProperty("top");
    notificationPanel.style.removeProperty("left");
    return;
  }
  const buttonRect = notificationButton.getBoundingClientRect();
  const maxTop = Math.max(12, window.innerHeight - notificationPanel.offsetHeight - 12);
  notificationPanel.style.top = `${Math.min(Math.max(12, buttonRect.top), maxTop)}px`;
  notificationPanel.style.left = `${buttonRect.right + 13}px`;
}
function setSidebarOpen(open) {
  appSidebar.classList.toggle("open", open);
  sidebarBackdrop.classList.toggle("hidden", !open);
  sidebarToggle.setAttribute("aria-expanded", String(open));
}
function markAllNotificationsRead() {
  getNotificationItems().forEach(item => readNotificationIds.add(item.id));
  saveReadNotifications();
  renderNotifications();
}
async function cancelEvent(eventId) {
  const event = getEvent(eventId);
  if (!event || event.cancelled) return;
  if (!window.confirm(`Cancel "${event.title}"? It will be immediately removed from active listings.`)) return;
  state.events = state.events.map(item => item.id === eventId ? { ...item, cancelled: true, refundPending: false } : item);
  renderEvents();
  renderAdmin();
  renderOrganizer();
  renderDashboard();
  renderSavedEvents();
  renderMyEvents();
  renderNotifications();
  try {
    await cancelEventInDatabase(eventId);
    showToast(`"${event.title}" has been cancelled and removed.`);
  } catch (error) {
    console.error("Could not cancel event.", error);
    showToast(error.message || "Could not cancel the event. Please try again.");
  }
}
async function deleteEvent(eventId) {
  const event = getEvent(eventId);
  if (!event) return;
  if (!window.confirm(`Permanently delete "${event.title}"?`)) return;
  state.events = state.events.filter(item => item.id !== eventId);
  state.organizerIds = state.organizerIds.filter(id => id !== eventId);
  renderEvents();
  renderAdmin();
  renderOrganizer();
  renderDashboard();
  renderSavedEvents();
  renderMyEvents();
  renderNotifications();
  try {
    await deleteEventInDatabase(eventId);
    showToast(`"${event.title}" has been deleted.`);
  } catch (error) {
    console.error("Could not delete event.", error);
    showToast(error.message || "Could not delete the event. Please try again.");
  }
}
async function cancelRegistration(eventId) {
  const registration = getRegistration(eventId);
  const event = getEvent(eventId);
  if (!registration || !event) return;
  const prompt = registration.paymentId
    ? `Cancel your registration for "${event.title}" and request a full refund?`
    : `Cancel your registration for "${event.title}"?`;
  if (!window.confirm(prompt)) return;
  const cancellationKey = `${currentUser.uid}:${eventId}`;
  pendingRegistrationCancellations.add(cancellationKey);
  locallyCancelledRegistrationKeys.add(cancellationKey);
  state.registrations = state.registrations.map(item =>
    item.eventId === eventId && item.attendeeUid === currentUser.uid
      ? { ...item, status: "cancelled" }
      : item
  );
  renderMyEvents();
  renderDashboard();
  updateNavigation();
  try {
    if (registration.paymentId) await cancelRegistrationInDatabase(eventId);
    else await cancelFreeRegistration(eventId);
    pendingRegistrationCancellations.delete(cancellationKey);
    state.registrations = state.registrations.map(item =>
      item.eventId === eventId && item.attendeeUid === currentUser.uid
        ? { ...item, status: "cancelled" }
        : item
    );
    renderMyEvents();
    renderDashboard();
    updateNavigation();
    renderNotifications();
    showToast(registration.paymentId
      ? "Your registration is cancelled. A full refund has been requested."
      : "Your registration has been cancelled.");
  } catch (error) {
    pendingRegistrationCancellations.delete(cancellationKey);
    locallyCancelledRegistrationKeys.delete(cancellationKey);
    state.registrations = state.registrations.map(item =>
      item.eventId === eventId && item.attendeeUid === currentUser.uid
        ? { ...item, status: registration.status }
        : item
    );
    renderMyEvents();
    renderDashboard();
    updateNavigation();
    renderNotifications();
    console.error("Could not cancel registration.", error);
    showToast(error.message || "Could not cancel your registration. Please try again.");
  }
}
function markRegistrationActive(eventId) {
  const uid = currentUser.uid;
  locallyCancelledRegistrationKeys.delete(`${uid}:${eventId}`);
  state.registrations = state.registrations.map(registration =>
    registration.attendeeUid === uid && registration.eventId === eventId
      ? { ...registration, status: "registered" }
      : registration
  );
  renderMyEvents();
  renderDashboard();
  renderAiRecommendations();
  updateNavigation();
}
function setEventImagePreview(image, altText = "", isObjectUrl = false) {
  if (eventImagePreviewObjectUrl) {
    URL.revokeObjectURL(eventImagePreviewObjectUrl);
    eventImagePreviewObjectUrl = "";
  }
  const preview = document.getElementById("event-image-preview");
  const imageElement = document.getElementById("event-image-preview-img");
  if (!image) {
    imageElement.removeAttribute("src");
    imageElement.alt = "";
    preview.classList.add("hidden");
    return;
  }
  if (isObjectUrl) eventImagePreviewObjectUrl = image;
  imageElement.src = image;
  imageElement.alt = altText;
  preview.classList.remove("hidden");
}
function openEventForm(event = null) {
  const form = document.getElementById("event-form");
  form.reset();
  setEventImagePreview("");
  document.getElementById("form-error").classList.add("hidden");
  document.getElementById("editing-id").value = event?.id || "";
  document.getElementById("dialog-title").textContent = event ? "Update your event." : "Create an event.";
  form.elements.title.value = event?.title || "";
  const eventCategory = event?.category || "Music";
  const isCustomCategory = !categories.slice(1).includes(eventCategory);
  form.elements.category.value = isCustomCategory ? "Music" : eventCategory;
  form.elements.customCategory.value = isCustomCategory ? eventCategory : "";
  form.elements.price.value = event?.price ?? 0;
  form.elements.date.value = event?.date || "";
  form.elements.time.value = event?.time || "18:00";
  form.elements.venue.value = event?.venue || "";
  form.elements.description.value = event?.description || "";
  if (form.elements.expectations) form.elements.expectations.value = event?.expectations || "";
  if (event?.image) setEventImagePreview(getEventImage(event), `Cover image for ${event.title}`);
  eventDialog.showModal();
}
function openEventDetails(event) {
  detailsEventId = event.id;
  const date = eventDate(event.date);
  const image = getEventImage(event);
  const cover = document.getElementById("details-cover");
  const coverBackdrop = document.getElementById("details-cover-backdrop");
  const coverImage = document.getElementById("details-cover-image");
  const detailsDialog = document.getElementById("event-details-dialog");
  cover.classList.toggle("has-poster", Boolean(image));
  detailsDialog.classList.toggle("has-poster", Boolean(image));
  coverImage.hidden = !image;
  if (image) {
    coverBackdrop.src = image;
    coverImage.src = image;
    coverImage.alt = `${event.title} event photo`;
    cover.style.backgroundImage = "none";
  } else {
    coverBackdrop.removeAttribute("src");
    coverImage.removeAttribute("src");
    coverImage.alt = "";
    cover.style.backgroundImage = `linear-gradient(135deg,${coverColors[event.category] || "#c8b9fc"},#7757ef)`;
  }
  document.getElementById("details-price").textContent = money(event.price);
  document.getElementById("details-category").textContent = event.category;
  document.getElementById("details-title").textContent = event.title;
  document.getElementById("details-host").textContent = `Hosted by ${event.host}`;
  document.getElementById("details-description").textContent = event.description;
  document.getElementById("details-facts").innerHTML = `
    <div><span>WHEN</span><strong>${escapeHTML(date.full)} · ${escapeHTML(eventTime(event.time))}</strong></div>
    <div><span>WHERE</span><strong>${escapeHTML(event.venue)}</strong></div>
    <div><span>TICKET</span><strong>${escapeHTML(money(event.price))}</strong></div>
    <div><span>SPOTS LEFT</span><strong>${Math.max(0, Number(event.capacity) - Number(event.attendees))}</strong></div>`;
  const expectations = String(event.expectations || "").split(/\r?\n/).map(item => item.trim()).filter(Boolean);
  document.getElementById("expectations-section").classList.toggle("hidden", expectations.length === 0);
  document.getElementById("details-expectations").innerHTML = expectations.map(item => `<li>${escapeHTML(item)}</li>`).join("");
  const registered = Boolean(getRegistration(event.id));
  const full = Number(event.attendees) >= Number(event.capacity);
  const registerButton = document.getElementById("details-register");
  registerButton.disabled = Boolean(event.cancelled || registered || full);
  registerButton.textContent = event.cancelled ? "Event cancelled" : registered ? "You're registered ✓" : full ? "No spots left" : Number(event.price) > 0 ? `Pay ${money(event.price)} for this event ↗` : "Register for this event ↗";
  document.getElementById("details-demo-note").textContent = event.price > 0
    ? "Secure Razorpay test checkout. No real payment will be collected."
    : "This event is free to register. Your booking is saved to your account.";
  detailsDialog.showModal();
}
function openBooking(event) {
  bookingEventId = event.id;
  const image = getEventImage(event);
  const art = document.getElementById("booking-art");
  art.style.setProperty("--booking-cover", coverColors[event.category] || "#c8b9fc");
  art.style.backgroundImage = image ? `linear-gradient(#17162e20,#17162e20),url("${image}")` : "";
  art.textContent = image ? "" : coverIcons[event.category] || "✳";
  document.getElementById("booking-title").textContent = `Join ${event.title}.`;
  document.getElementById("booking-description").textContent = event.description;
  document.getElementById("booking-details").innerHTML = `<strong>${escapeHTML(eventDate(event.date).full)} · ${escapeHTML(eventTime(event.time))}</strong><br>${escapeHTML(event.venue)}<br>Ticket: <strong>${escapeHTML(money(event.price))}</strong>`;
  const form = document.getElementById("booking-form");
  form.reset();
  form.elements.name.value = currentUser.name;
  form.elements.email.value = currentUser.email;
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.innerHTML = Number(event.price) > 0
    ? `Pay ${money(event.price)} for this event <span>↗</span>`
    : 'Confirm free registration <span>↗</span>';
  form.querySelector(".form-demo-note").textContent = Number(event.price) > 0
    ? "Razorpay test checkout: no real payment will be collected."
    : "Your free registration is saved to your Gatherly account.";
  bookingDialog.showModal();
}
async function toggleSavedEvent(eventId, rerender) {
  const saved = !state.savedIds.includes(eventId);
  try {
    await setSavedEvent(eventId, saved);
    state.savedIds = saved
      ? [...state.savedIds, eventId]
      : state.savedIds.filter(id => id !== eventId);
    updateNavigation();
    renderSavedEvents();
    renderDashboard();
    renderAiRecommendations();
    rerender();
    showToast(saved ? "Saved for later ♥" : "Removed from saved events");
  } catch (error) {
    console.error("Could not update saved events.", error);
    showToast("Could not update saved events. Please try again.");
  }
}
function handleCardGridClick(event, rerender) {
  const saveButton = event.target.closest("[data-save]");
  if (saveButton) {
    toggleSavedEvent(saveButton.dataset.save, rerender);
    return;
  }
  const detailsButton = event.target.closest("[data-details]");
  if (detailsButton && !detailsButton.disabled) {
    const selectedEvent = getEvent(detailsButton.dataset.details);
    if (selectedEvent) openEventDetails(selectedEvent);
  }
}

categoryList.addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  selectedCategory = button.dataset.category;
  renderEvents();
});
eventSearch.addEventListener("input", renderEvents);
document.getElementById("clear-filters").addEventListener("click", event => {
  event.preventDefault();
  selectedCategory = "All events";
  eventSearch.value = "";
  sortNewestFirst = false;
  document.getElementById("sort-button").innerHTML = 'Soonest <span>⌄</span>';
  renderEvents();
});
document.getElementById("sort-button").addEventListener("click", event => {
  sortNewestFirst = !sortNewestFirst;
  event.currentTarget.innerHTML = `${sortNewestFirst ? "Latest" : "Soonest"} <span>⌄</span>`;
  renderEvents();
});
eventGrid.addEventListener("click", event => handleCardGridClick(event, renderEvents));
document.getElementById("saved-events-grid").addEventListener("click", event => handleCardGridClick(event, renderSavedEvents));
aiFinderGrid.addEventListener("click", event => handleCardGridClick(event, renderEvents));
aiFinderForm.addEventListener("submit", event => {
  event.preventDefault();
  runAiEventFinder(aiFinderInput.value);
});
document.querySelectorAll("[data-ai-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    const prompt = button.dataset.aiPrompt || "";
    aiFinderInput.value = prompt;
    runAiEventFinder(prompt);
  });
});
aiFinderClear.addEventListener("click", () => {
  aiRecommendationsState = null;
  aiFinderInput.value = "";
  setAiFinderStatus("");
  renderAiRecommendations();
});
document.getElementById("dashboard-view").addEventListener("click", event => {
  const detailsButton = event.target.closest(".dashboard-upcoming-list [data-details]");
  if (detailsButton && !detailsButton.disabled) {
    const selectedEvent = getEvent(detailsButton.dataset.details);
    if (selectedEvent) openEventDetails(selectedEvent);
  }
});
document.getElementById("my-events-grid").addEventListener("click", event => {
  const detailsButton = event.target.closest("[data-details]");
  if (detailsButton && !detailsButton.disabled) {
    const selectedEvent = getEvent(detailsButton.dataset.details);
    if (selectedEvent) openEventDetails(selectedEvent);
    return;
  }
  const saveButton = event.target.closest("[data-save]");
  if (saveButton) {
    toggleSavedEvent(saveButton.dataset.save, renderMyEvents);
  }
});
document.getElementById("my-events-view").addEventListener("click", event => {
  const monthButton = event.target.closest("[data-calendar-shift]");
  if (monthButton) {
    shiftMyCalendarMonth(Number(monthButton.dataset.calendarShift));
    return;
  }
  if (event.target.closest("[data-calendar-today]")) {
    const now = new Date();
    myCalendarMonth = new Date(now.getFullYear(), now.getMonth(), 1, 12);
    myCalendarSelectedDate = localDate(now);
    renderMyEventsCalendar(myCalendarEvents);
    return;
  }
  const dateButton = event.target.closest("[data-calendar-date]");
  if (dateButton) {
    myCalendarSelectedDate = dateButton.dataset.calendarDate;
    const selectedDate = new Date(`${myCalendarSelectedDate}T12:00:00`);
    myCalendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1, 12);
    renderMyEventsCalendar(myCalendarEvents);
    return;
  }
  const ticketButton = event.target.closest("[data-ticket]");
  if (ticketButton) {
    openTicket(ticketButton.dataset.ticket);
    return;
  }
});
document.getElementById("details-register").addEventListener("click", () => {
  const event = getEvent(detailsEventId);
  if (!event || event.cancelled || getRegistration(event.id) || event.attendees >= event.capacity) return;
  document.getElementById("event-details-dialog").close();
  openBooking(event);
});
document.getElementById("event-details-dialog").querySelector(".dialog-close").addEventListener("click", () => {
  document.getElementById("event-details-dialog").close();
});
document.getElementById("ticket-dialog").querySelector(".dialog-close").addEventListener("click", () => {
  document.getElementById("ticket-dialog").close();
});
document.querySelectorAll("[data-view]").forEach(link => link.addEventListener("click", event => {
  const el = event.currentTarget;
  const view = el.dataset.view;
  if (!view) return;
  event.preventDefault();
  const scrollTargetId = el.dataset.scrollTarget;
  showView(view);
  if (el.closest(".sidebar-nav")) {
    document.querySelectorAll(`.sidebar-portal-group[data-portal-nav="${activePortal}"] .sidebar-link`).forEach(item => {
      item.classList.toggle("active", item === el);
    });
  }
  if (scrollTargetId) {
    requestAnimationFrame(() => {
      document.getElementById(scrollTargetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}));
document.getElementById("sidebar-portal-card")?.addEventListener("click", () => {
  if (activePortal === "organizer") {
    showView("help");
  } else if (activePortal === "user") {
    setSidebarOpen(false);
    document.getElementById("chatbot-toggle")?.click();
  }
});
document.querySelectorAll('[data-sidebar-action="organizer-create"]').forEach(btn => {
  btn.addEventListener("click", () => {
    setSidebarOpen(false);
    openEventForm();
  });
});
document.getElementById("admin-commission-rate")?.addEventListener("input", event => {
  const val = Math.max(0, Math.min(50, Number(event.currentTarget.value) || 0));
  localStorage.setItem("gatherly_commission_rate", String(val));
  renderAdmin();
});
document.querySelectorAll("[data-commission-mode]").forEach(btn => {
  btn.addEventListener("click", () => {
    adminCommissionMode = btn.dataset.commissionMode || "event";
    document.querySelectorAll("[data-commission-mode]").forEach(b => b.classList.toggle("active", b === btn));
    renderAdmin();
  });
});
document.getElementById("profile-button").addEventListener("click", event => {
  event.stopPropagation();
  portalMenu.classList.toggle("hidden");
  setNotificationPanelOpen(false);
});
sidebarToggle.addEventListener("click", event => {
  event.stopPropagation();
  setSidebarOpen(!appSidebar.classList.contains("open"));
});
sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));
notificationButton.addEventListener("click", event => {
  event.stopPropagation();
  const shouldOpen = notificationPanel.classList.contains("hidden");
  setNotificationPanelOpen(shouldOpen);
  portalMenu.classList.add("hidden");
});
appSidebar.addEventListener("scroll", () => {
  if (!notificationPanel.classList.contains("hidden")) positionNotificationPanel();
});
window.addEventListener("resize", () => {
  if (!notificationPanel.classList.contains("hidden")) positionNotificationPanel();
});
markNotificationsReadButton.addEventListener("click", markAllNotificationsRead);
notificationList.addEventListener("click", event => {
  const itemButton = event.target.closest("[data-notification-id]");
  if (!itemButton) return;
  const id = itemButton.dataset.notificationId;
  const eventId = itemButton.dataset.eventId;
  readNotificationIds.add(id);
  saveReadNotifications();
  renderNotifications();
  setNotificationPanelOpen(false);
  if (activePortal === "user") {
    showView("my-events");
    const selectedEvent = getEvent(eventId);
    if (selectedEvent) openEventDetails(selectedEvent);
    return;
  }
  showView(activePortal);
});
portalMenu.addEventListener("click", event => {
  const option = event.target.closest("[data-portal]");
  if (option) {
    const role = option.dataset.portal;
    const canOpenPortal = role === "user" || role === currentProfile.role ||
      (role === "organizer" && currentProfile.role === "admin");
    if (!canOpenPortal) {
      showToast(portalAccessMessage(role));
      return;
    }
    activePortal = role;
    loadReadNotifications();
    renderNotifications();
    showView(role === "user" ? "discover" : role);
    portalMenu.classList.add("hidden");
    return;
  }
});
document.getElementById("account-sign-out").addEventListener("click", async () => {
  try {
    sessionStorage.removeItem("gatherly_session_auth");
    await signOut(auth);
  } catch (error) {
    console.error("Could not sign out.", error);
    showToast("Could not sign out. Please try again.");
  }
});
document.addEventListener("click", event => {
  if (!portalMenu.contains(event.target) && !event.target.closest("#profile-button")) portalMenu.classList.add("hidden");
  if (!notificationPanel.contains(event.target) && !event.target.closest("#notification-button")) setNotificationPanelOpen(false);
});
document.querySelectorAll("[data-open-organizer]").forEach(button => button.addEventListener("click", () => {
  if (currentProfile.role === "admin") {
    activePortal = "organizer";
    showView("organizer");
    openEventForm();
    return;
  }
  if (currentProfile.role !== "organizer") {
    showToast("An administrator must grant organizer access to your account.");
    return;
  }
  activePortal = "organizer";
  showView("organizer");
  openEventForm();
}));
document.getElementById("admin-add-event").addEventListener("click", () => openEventForm());
document.getElementById("organizer-add-event").addEventListener("click", () => openEventForm());
document.getElementById("admin-registration-search").addEventListener("input", event => {
  adminRegistrationSearch = event.currentTarget.value;
  renderAdmin();
});
document.getElementById("admin-registration-status").addEventListener("change", event => {
  adminRegistrationStatus = event.currentTarget.value;
  renderAdmin();
});
document.getElementById("admin-events").addEventListener("click", async event => {
  const editButton = event.target.closest("[data-edit]");
  if (editButton) {
    const target = getEvent(editButton.dataset.edit);
    if (target) openEventForm(target);
    return;
  }
  const button = event.target.closest("[data-price]");
  if (!button) return;
  const row = button.closest("tr");
  const priceInput = row.querySelector(".price-edit");
  const value = Number(priceInput.value);
  const roundedValue = Math.round(value * 100) / 100;
  if (!Number.isFinite(value) || value < 0 || roundedValue >= 500 || (roundedValue > 0 && roundedValue < 1)) {
    showToast("Ticket prices must be free or at least ₹1 and below ₹500.");
    priceInput.focus();
    return;
  }
  const target = getEvent(button.dataset.price);
  if (!target) return;
  try {
    await setEventPrice(target.id, roundedValue);
    showToast("Ticket price updated.");
  } catch (error) {
    console.error("Could not update ticket price.", error);
    showToast("Could not update the ticket price. Check your access and try again.");
  }
});
document.getElementById("organizer-events").addEventListener("click", event => {
  const button = event.target.closest("[data-edit]");
  if (button) openEventForm(getEvent(button.dataset.edit));
});
document.getElementById("admin-users").addEventListener("click", async event => {
  const button = event.target.closest("[data-save-user-role]");
  if (!button) return;
  const userId = button.dataset.saveUserRole;
  const select = button.closest("tr").querySelector("[data-user-role]");
  if (!userId || !select || userId === currentUser.uid) return;
  const target = state.users.find(user => (user.uid || user.id) === userId);
  if (!target || target.role === select.value) {
    showToast("That account already has the selected portal access.");
    return;
  }
  if (select.value === "admin" &&
      !window.confirm(`Grant Admin access to ${target.displayName || target.email || "this account"}? Admins can manage events and account roles.`)) {
    return;
  }
  button.disabled = true;
  try {
    await updateUserRole(userId, select.value);
    showToast("Portal access updated. The account should sign out and back in to refresh.");
  } catch (error) {
    console.error("Could not update account portal access.", error);
    showToast(error.message || "Could not update portal access. Check your admin permissions.");
  } finally {
    button.disabled = false;
  }
});
document.getElementById("admin-events").addEventListener("click", event => {
  const delBtn = event.target.closest("[data-delete-event]");
  if (delBtn) { deleteEvent(delBtn.dataset.deleteEvent); return; }
  const button = event.target.closest("[data-cancel-event]");
  if (button) cancelEvent(button.dataset.cancelEvent);
});
document.getElementById("organizer-events").addEventListener("click", event => {
  const delBtn = event.target.closest("[data-delete-event]");
  if (delBtn) { deleteEvent(delBtn.dataset.deleteEvent); return; }
  const button = event.target.closest("[data-cancel-event]");
  if (button) cancelEvent(button.dataset.cancelEvent);
});
document.getElementById("my-events-grid").addEventListener("click", event => {
  const remindBtn = event.target.closest("[data-remind-event]");
  if (remindBtn) { toggleEventReminder(remindBtn.dataset.remindEvent); return; }
  const button = event.target.closest("[data-cancel-registration]");
  if (button) cancelRegistration(button.dataset.cancelRegistration);
});
document.getElementById("admin-events").addEventListener("dblclick", event => {
  const row = event.target.closest("tr");
  const button = row?.querySelector("[data-price]");
  if (button) openEventForm(getEvent(button.dataset.price));
});
document.getElementById("event-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const price = Number(data.get("price"));
  const roundedPrice = Math.round(price * 100) / 100;
  const imageFile = form.elements.image.files[0] || null;
  const id = document.getElementById("editing-id").value;
  const existing = id ? getEvent(id) : null;
  if (!imageFile && !existing?.image) {
    const error = document.getElementById("form-error");
    error.textContent = "Choose a cover image before saving this event.";
    error.classList.remove("hidden");
    return;
  }
  if (!Number.isFinite(price) || price < 0 || roundedPrice >= 500) {
    const error = document.getElementById("form-error");
    error.textContent = "Ticket prices must be below ₹500.";
    error.classList.remove("hidden");
    return;
  }
  if (imageFile && !imageFile.type.startsWith("image/")) {
    const error = document.getElementById("form-error");
    error.textContent = "Please choose a valid image file.";
    error.classList.remove("hidden");
    return;
  }
  if (imageFile && imageFile.size > 5 * 1024 * 1024) {
    const error = document.getElementById("form-error");
    error.textContent = "Please choose an image smaller than 5 MB.";
    error.classList.remove("hidden");
    return;
  }
  const formError = document.getElementById("form-error");
  formError.classList.add("hidden");
  const customCategory = String(data.get("customCategory") || "").trim();
  const eventDetails = {
    title: String(data.get("title")).trim(),
    category: customCategory || String(data.get("category")).trim(),
    date: String(data.get("date")),
    time: String(data.get("time")),
    venue: String(data.get("venue")).trim(),
    price: roundedPrice,
    description: String(data.get("description")).trim(),
    expectations: String(data.get("expectations") || "").trim(),
    image: existing?.image || "",
    host: existing?.host || currentProfile.displayName,
    ownerUid: existing?.ownerUid || currentProfile.uid,
    attendees: existing?.attendees || 0,
    capacity: existing?.capacity || 60
  };
  const submitButton = form.querySelector('button[type="submit"]');
  const submitButtonMarkup = submitButton.innerHTML;
  let imageUploaded = false;
  eventImageAbortController = null;
  submitButton.disabled = true;
  submitButton.textContent = imageFile ? "Uploading image..." : "Saving event...";
  try {
    if (imageFile) {
      eventImageAbortController = new AbortController();
      eventDetails.image = await uploadEventImage(imageFile, progress => {
        submitButton.textContent = `Uploading image ${progress}%...`;
      }, eventImageAbortController.signal);
      imageUploaded = true;
      eventImageAbortController = null;
      submitButton.textContent = "Saving event...";
    }
    await saveEvent(eventDetails, id, currentProfile);
    eventDialog.close();
    showToast(existing ? "Event details updated." : "Your event is live in the listings!");
  } catch (error) {
    console.error("Could not save event.", error);
    if (imageFile && !imageUploaded) {
      formError.textContent = error.message || "Could not upload the image to Cloudinary. Check the Cloudinary configuration and try again.";
    } else if (error.code === "permission-denied") {
      formError.textContent = "Firebase denied saving the event. Confirm the current Firestore rules are deployed and your account has Event organizer or Admin access.";
    } else {
      formError.textContent = "Could not save the event. Check your access and try again.";
    }
    formError.classList.remove("hidden");
  } finally {
    eventImageAbortController = null;
    submitButton.disabled = false;
    submitButton.innerHTML = submitButtonMarkup;
  }
});
document.getElementById("event-dialog").querySelector(".dialog-close").addEventListener("click", () => eventDialog.close());
document.getElementById("event-dialog").addEventListener("close", () => {
  if (eventImageAbortController) eventImageAbortController.abort();
  setEventImagePreview("");
});
document.getElementById("booking-dialog").querySelector(".dialog-close").addEventListener("click", () => bookingDialog.close());
document.getElementById("event-form").elements.image.addEventListener("change", event => {
  const file = event.currentTarget.files[0];
  if (!file || !file.type.startsWith("image/")) {
    setEventImagePreview("");
    return;
  }
  setEventImagePreview(URL.createObjectURL(file), `Preview of ${file.name}`, true);
});
document.getElementById("booking-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const selectedEvent = getEvent(bookingEventId);
  if (!selectedEvent) {
    bookingDialog.close();
    showToast("This event is no longer available.");
    return;
  }
  if (selectedEvent.cancelled) {
    bookingDialog.close();
    showToast("This event has been cancelled.");
    return;
  }
  if (getRegistration(selectedEvent.id)) {
    bookingDialog.close();
    showToast("You are already registered for this event.");
    return;
  }
  if (selectedEvent.attendees >= selectedEvent.capacity) {
    bookingDialog.close();
    renderEvents();
    showToast("Sorry, this event has just filled up.");
    return;
  }
  if (Number(selectedEvent.price) > 0) {
    const checkoutButton = form.querySelector('button[type="submit"]');
    const originalButtonMarkup = checkoutButton.innerHTML;
    if (typeof window.Razorpay !== "function") {
      showToast("Secure checkout could not load. Please refresh and try again.");
      return;
    }
    checkoutButton.disabled = true;
    checkoutButton.textContent = "Starting secure checkout...";
    try {
      const order = await createRazorpayOrder(selectedEvent.id);
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Gatherly",
        description: selectedEvent.title,
        order_id: order.orderId,
        prefill: { name: String(data.get("name")).trim(), email: currentUser.email },
        theme: { color: "#7757ef" },
        config: {
          display: {
            blocks: {
              gatherly: {
                name: "UPI / Google Pay and credit or debit cards",
                instruments: [{ method: "upi" }, { method: "card" }]
              }
            },
            sequence: ["block.gatherly"],
            preferences: { show_default_blocks: true }
          }
        },
        handler: async response => {
          try {
            await verifyRazorpayPayment({
              eventId: selectedEvent.id,
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
              name: String(data.get("name")).trim()
            });
            markRegistrationActive(selectedEvent.id);
            bookingDialog.close();
            showToast("Payment verified. Your registration is confirmed!");
          } catch (error) {
            console.error("Could not verify the Razorpay payment.", error);
            showToast(paymentServiceError(error));
          }
        },
        modal: { ondismiss: () => { checkoutButton.disabled = false; checkoutButton.innerHTML = originalButtonMarkup; } }
      });
      checkout.on("payment.failed", response => {
        showToast(response.error?.description || "Payment was not completed.");
      });
      checkout.open();
      checkoutButton.disabled = false;
      checkoutButton.innerHTML = originalButtonMarkup;
    } catch (error) {
      console.error("Could not start the Razorpay checkout.", error);
      showToast(paymentServiceError(error));
      checkoutButton.disabled = false;
      checkoutButton.innerHTML = originalButtonMarkup;
    }
    return;
  }
  const freeRegistrationButton = form.querySelector('button[type="submit"]');
  const freeRegistrationMarkup = freeRegistrationButton.innerHTML;
  freeRegistrationButton.disabled = true;
  freeRegistrationButton.textContent = "Confirming your free spot…";
  try {
    await registerForEvent(selectedEvent, currentProfile, String(data.get("name")).trim());
    markRegistrationActive(selectedEvent.id);
    bookingDialog.close();
    showToast("Free registration confirmed. You can find it in Events.");
  } catch (error) {
    console.error("Could not register for event.", error);
    showToast(error.message || "Could not register. Please try again.");
  } finally {
    freeRegistrationButton.disabled = false;
    freeRegistrationButton.innerHTML = freeRegistrationMarkup;
  }
});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    showView("discover");
    eventSearch.focus();
  }
  if (event.key === "Escape") {
    portalMenu.classList.add("hidden");
    setNotificationPanelOpen(false);
    setSidebarOpen(false);
  }
});

let stopEvents = null;
let stopRegistrations = null;
let stopUsers = null;

function startRegistrationListener() {
  if (stopRegistrations) stopRegistrations();
  state.registrationsError = "";
  stopRegistrations = listenToRegistrations(currentProfile, registrations => {
    state.registrations = registrations.map(registration => {
      const cancellationKey = `${registration.attendeeUid}:${registration.eventId}`;
      if (registration.status === "cancelled") {
        locallyCancelledRegistrationKeys.delete(cancellationKey);
        return registration;
      }
      return pendingRegistrationCancellations.has(cancellationKey) ||
        locallyCancelledRegistrationKeys.has(cancellationKey)
        ? { ...registration, status: "cancelled" }
        : registration;
    });
    state.registrationsLoaded = true;
    state.registrationsError = "";
    renderNotifications();
    updateNavigation();
    if (activeView === "admin") renderAdmin();
    if (activeView === "organizer") renderOrganizer();
    if (activeView === "my-events") renderMyEvents();
    renderDashboard();
    if (detailsEventId) {
      const event = getEvent(detailsEventId);
      if (event) openEventDetails(event);
    }
  }, error => {
    console.error("Could not load registrations.", error);
    state.registrationsError = currentProfile.role === "admin" && error.code === "permission-denied"
      ? "Access denied. Confirm this account has the admin role and deploy the current firestore.rules."
      : "Could not load registrations from Firebase. Check your connection and Firestore rules.";
    if (activeView === "admin") renderAdmin();
    showToast("Could not load registrations from Firestore.");
  });
}

function startUserListener() {
  if (stopUsers) stopUsers();
  state.users = [];
  state.usersError = "";
  state.usersLoaded = false;
  if (currentProfile.role !== "admin") {
    state.usersLoaded = true;
    return;
  }
  stopUsers = listenToUsers(users => {
    state.users = users;
    state.usersLoaded = true;
    state.usersError = "";
    if (activeView === "admin") renderAdminUsers();
  }, error => {
    console.error("Could not load Gatherly accounts for admin access management.", error);
    state.usersLoaded = true;
    state.usersError = error.code === "permission-denied"
      ? "Access denied. Confirm this account has the admin role and deploy the current firestore.rules."
      : "Could not load accounts from Firebase. Check your connection and Firestore rules.";
    if (activeView === "admin") renderAdminUsers();
  });
}

onAuthStateChanged(auth, async user => {
  if (sessionStorage.getItem("gatherly_session_auth") !== "1") {
    if (user) {
      try { await signOut(auth); } catch (_) {}
    }
    window.location.replace("login.html");
    return;
  }
  if (!user) {
    if (stopEvents) stopEvents();
    if (stopRegistrations) stopRegistrations();
    if (stopUsers) stopUsers();
    if (notificationRefreshTimer) clearInterval(notificationRefreshTimer);
    window.location.replace("login.html");
    return;
  }

  try {
    currentProfile = { uid: user.uid, ...(await getUserProfile(user.uid)) };
    if (!["user", "organizer", "admin"].includes(currentProfile.role)) {
      throw new Error("Your account has an invalid portal role.");
    }
    currentUser = {
      uid: user.uid,
      name: currentProfile.displayName || user.displayName || user.email || "Gatherly member",
      email: user.email
    };
    loadReadNotifications();
    currentProfile.displayName = currentUser.name;
    state.savedIds = Array.isArray(currentProfile.savedIds) ? currentProfile.savedIds : [];
    state.registrations = [];
    state.registrationsLoaded = false;
    state.registrationsError = "";
    state.users = [];
    state.usersLoaded = false;
    state.usersError = "";
    const preferredPortal = sessionStorage.getItem("gatherly_preferred_portal");
    if (preferredPortal === "admin" && currentProfile.role === "admin") {
      activePortal = "admin";
    } else if (preferredPortal === "organizer" && ["admin", "organizer"].includes(currentProfile.role)) {
      activePortal = "organizer";
    } else if (preferredPortal === "user") {
      activePortal = "user";
    } else {
      activePortal = currentProfile.role;
    }
    activeView = activePortal === "admin" || activePortal === "organizer" ? activePortal : "discover";

    document.querySelectorAll(".portal-option").forEach(option =>
      option.classList.toggle("selected", option.dataset.portal === activePortal));
    document.querySelector('[data-portal="admin"] small').textContent = currentProfile.role === "admin"
      ? "Manage the platform"
      : "Requires Admin access";
    document.querySelector('[data-portal="organizer"] small').textContent =
      ["admin", "organizer"].includes(currentProfile.role)
        ? "Manage your events"
        : "Requires Admin assignment";
    document.getElementById("profile-button").textContent = currentUser.name.charAt(0).toUpperCase();
    if (currentProfile.photoURL) {
      const profileButton = document.getElementById("profile-button");
      profileButton.style.backgroundImage = `url("${currentProfile.photoURL}")`;
      profileButton.style.backgroundSize = "cover";
      profileButton.textContent = "";
    }

    if (currentProfile.role === "admin") {
      try {
        await seedStarterEvents(initialEvents, user.uid);
      } catch (error) {
        console.error("Could not seed starter events.", error);
        showToast("Could not initialize starter events. Check Firestore access.");
      }
    }

    if (stopEvents) stopEvents();
    if (stopRegistrations) stopRegistrations();
    if (stopUsers) stopUsers();
    stopEvents = listenToEvents(events => {
      state.events = events;
      state.organizerIds = events.filter(item => item.ownerUid === currentUser.uid &&
        !(currentProfile.role === "admin" && starterEventIds.has(item.id))).map(item => item.id);
      renderEvents();
      renderSavedEvents();
      renderDashboard();
      renderAiRecommendations();
      renderNotifications();
      updateNavigation();
      if (activeView === "admin") renderAdmin();
      if (activeView === "organizer") renderOrganizer();
      if (activeView === "my-events") renderMyEvents();
    }, error => {
      console.error("Could not load events.", error);
      showToast("Could not load events from Firestore.");
    });
    startRegistrationListener();
    startUserListener();
    if (notificationRefreshTimer) clearInterval(notificationRefreshTimer);
    notificationRefreshTimer = window.setInterval(() => {
      renderNotifications();
      if (activeView === "dashboard") renderDashboard();
    }, 60_000);

    renderEvents();
    renderSavedEvents();
    renderDashboard();
    updateNavigation();
    showView(activeView);
    document.body.classList.remove("app-loading");
  } catch (error) {
    console.error("Could not initialize the signed-in account.", error);
    showToast(error.message || "Could not load your account profile.");
    sessionStorage.removeItem("gatherly_session_auth");
    await signOut(auth);
  }
});


/* ==========================================================================
   PROFESSIONAL UI — ANIMATION & INTERACTION HELPERS
   Added by Antigravity. These are purely additive and do not modify
   any existing business logic, Firebase, or Razorpay flows.
   ========================================================================== */

(function initUIEnhancements() {
  /* ── Topbar scroll shadow ──────────────────────────────────────────────── */
  const topbar = document.querySelector(".topbar");
  if (topbar) {
    const onScroll = () => {
      topbar.classList.toggle("scrolled", window.scrollY > 8);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ── Page loading bar ──────────────────────────────────────────────────── */
  const loadingBar = document.getElementById("page-loading-bar");
  if (loadingBar) {
    // Show bar on route changes (hash changes) and async operations
    window.addEventListener("hashchange", () => {
      loadingBar.classList.add("loading");
      loadingBar.classList.remove("done");
      setTimeout(() => {
        loadingBar.classList.remove("loading");
        loadingBar.classList.add("done");
        setTimeout(() => loadingBar.classList.remove("done"), 450);
      }, 350);
    });
  }

  /* ── Intersection Observer — scroll-reveal for section headings ─────────── */
  const headingObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          headingObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2 }
  );

  // Observe existing headings and re-observe after view changes
  function observeHeadings() {
    document.querySelectorAll(".section-heading:not(.is-visible)").forEach(el => {
      headingObserver.observe(el);
    });
  }

  // Observe headings shortly after DOM is ready
  setTimeout(observeHeadings, 300);

  // Re-observe headings whenever a view is shown
  const originalShowView = window.__showView;
  if (typeof originalShowView === "function") {
    window.__showView = function (...args) {
      originalShowView(...args);
      setTimeout(observeHeadings, 200);
    };
  }

  /* ── Stat cards animate-in on visibility ───────────────────────────────── */
  const statObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("animate-in");
          statObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.3 }
  );

  function observeStatCards() {
    document.querySelectorAll(".stat-card:not(.animate-in)").forEach(el => {
      statObserver.observe(el);
    });
  }

  // Observe stat cards, also after re-renders
  setTimeout(observeStatCards, 500);
  document.addEventListener("renderDashboard", observeStatCards);

  /* ── Keyboard shortcut: "/" focuses search ─────────────────────────────── */
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && e.target.tagName !== "INPUT" && e.target.tagName !== "TEXTAREA") {
      e.preventDefault();
      const searchInput = document.querySelector(".search-box input");
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    }
  });

  /* ── Re-observe after any DOM mutation in the event grid ──────────────── */
  const eventGrid = document.querySelector(".event-grid");
  if (eventGrid) {
    new MutationObserver(() => {
      observeHeadings();
      observeStatCards();
    }).observe(eventGrid, { childList: true });
  }

  /* ── Observe main content area for section changes ─────────────────────── */
  const mainContent = document.getElementById("main-content") ||
                      document.querySelector(".app-content") ||
                      document.querySelector("main");
  if (mainContent) {
    new MutationObserver(() => {
      setTimeout(observeHeadings, 150);
      setTimeout(observeStatCards, 250);
    }).observe(mainContent, { childList: true, subtree: false });
  }
})();

/* ── Gatherly Assistant Chatbot ─────────────────────────────────────────── */
(() => {
  const widget = document.getElementById("chatbot-widget");
  const panel = document.getElementById("chatbot-panel");
  const toggleBtn = document.getElementById("chatbot-toggle");
  const closeBtn = document.getElementById("chatbot-close");
  const messagesEl = document.getElementById("chatbot-messages");
  const form = document.getElementById("chatbot-form");
  const input = document.getElementById("chatbot-input");
  const quickChips = document.getElementById("chatbot-quick-chips");
  const historyToggleBtn = document.getElementById("chatbot-history-toggle");
  const historyEl = document.getElementById("chatbot-history");
  const newChatBtn = document.getElementById("chatbot-new-chat");
  if (!widget || !panel || !toggleBtn || !closeBtn || !messagesEl || !form || !input) return;

  const CHAT_STORAGE_KEY = "gatherly_chats_v1";
  let initialized = false;
  let isTyping = false;
  let activeStreamTimer = null;
  let chatState = { activeId: "", chats: [] };
  const submitBtn = form.querySelector('button[type="submit"]');

  function makeGreetingMessage() {
    const greeting = answerEventManagementQuestion("hi", {
      events: state.events,
      registrations: state.registrations,
      savedIds: state.savedIds,
      profile: currentProfile,
      activePortal,
      users: state.users
    });
    return { role: "bot", text: greeting.text, meta: greeting };
  }

  function createChatSession() {
    const id = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return {
      id,
      title: "New chat",
      messages: [makeGreetingMessage()]
    };
  }

  function saveChatState() {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatState));
    } catch (_) {}
  }

  function loadChatState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "null");
      if (parsed && Array.isArray(parsed.chats) && parsed.chats.length > 0) {
        chatState = parsed;
        if (!chatState.chats.some(c => c.id === chatState.activeId)) {
          chatState.activeId = chatState.chats[0].id;
        }
        return;
      }
    } catch (_) {}
    const fresh = createChatSession();
    chatState = { activeId: fresh.id, chats: [fresh] };
    saveChatState();
  }

  function getActiveChat() {
    let chat = chatState.chats.find(c => c.id === chatState.activeId);
    if (!chat) {
      chat = createChatSession();
      chatState.chats.unshift(chat);
      chatState.activeId = chat.id;
      saveChatState();
    }
    return chat;
  }

  function renderChatSelector() {
    if (historyToggleBtn) {
      const count = chatState.chats.length;
      historyToggleBtn.title = `Chat history (${count})`;
      historyToggleBtn.setAttribute("aria-label", `Chat history (${count})`);
    }
    if (!historyEl) return;
    historyEl.innerHTML = chatState.chats
      .map(c => `
        <div class="chatbot-history-item${c.id === chatState.activeId ? " is-active" : ""}">
          <button type="button" class="chatbot-history-select" data-chat-id="${escapeHTML(c.id)}">${escapeHTML(c.title || "New chat")}</button>
          <button type="button" class="chatbot-history-del" data-chat-del="${escapeHTML(c.id)}" aria-label="Delete chat" title="Delete chat">×</button>
        </div>
      `)
      .join("");
  }

  function renderActiveChat() {
    const chat = getActiveChat();
    messagesEl.innerHTML = "";
    (chat.messages || []).forEach(msg => {
      appendMessage(msg.role, msg.text, msg.meta || {});
    });
    renderChatSelector();
  }

  function formatBotText(rawText) {
    return escapeHTML(rawText)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .split("\n")
      .map(line => (line.trim() ? `<p>${line}</p>` : ""))
      .join("");
  }

  function appendActions(bubble, meta = {}) {
    const hasActions = (Array.isArray(meta.actions) && meta.actions.length > 0)
      || (Array.isArray(meta.eventIds) && meta.eventIds.length > 0)
      || (Array.isArray(meta.suggestions) && meta.suggestions.length > 0);
    if (!hasActions) return;

    const actionsWrap = document.createElement("div");
    actionsWrap.className = "chatbot-msg-actions";

    (meta.eventIds || []).forEach(eventId => {
      const ev = getEvent(eventId);
      if (!ev) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chatbot-action-btn";
      btn.dataset.chatEvent = ev.id;
      btn.textContent = `View: ${ev.title}`;
      actionsWrap.appendChild(btn);
    });

    (meta.actions || []).forEach(action => {
      if (action.type !== "view") return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chatbot-action-btn";
      btn.dataset.chatView = action.value;
      btn.textContent = `${action.label} ↗`;
      actionsWrap.appendChild(btn);
    });

    (meta.suggestions || []).forEach(suggestion => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chatbot-action-btn";
      btn.dataset.chatSuggest = suggestion;
      btn.textContent = suggestion;
      actionsWrap.appendChild(btn);
    });

    bubble.appendChild(actionsWrap);
  }

  function appendMessage(role, content, meta = {}) {
    const bubble = document.createElement("div");
    bubble.className = `chatbot-msg ${role === "user" ? "is-user" : "is-bot"}`;
    bubble.innerHTML = role === "user" ? `<p>${escapeHTML(content)}</p>` : formatBotText(content);
    if (role !== "user") appendActions(bubble, meta);
    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function setInputLocked(locked) {
    isTyping = locked;
    input.disabled = locked;
    if (submitBtn) submitBtn.disabled = locked;
  }

  function streamBotReply(reply, targetChatId) {
    setInputLocked(true);
    const typingBubble = document.createElement("div");
    typingBubble.className = "chatbot-msg is-bot is-typing";
    typingBubble.setAttribute("aria-label", "Gatherly Assistant is typing");
    typingBubble.innerHTML = `<span class="typing-dots"><i></i><i></i><i></i></span><span class="typing-label">Typing...</span>`;
    messagesEl.appendChild(typingBubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    const fullText = String(reply?.text || "");
    const tokens = fullText.split(/(\s+)/);

    setTimeout(() => {
      if (chatState.activeId !== targetChatId) {
        setInputLocked(false);
        return;
      }
      typingBubble.classList.remove("is-typing");
      typingBubble.removeAttribute("aria-label");
      typingBubble.innerHTML = "";

      let index = 0;
      let built = "";
      const stepSize = tokens.length > 140 ? 4 : tokens.length > 60 ? 3 : 2;

      if (activeStreamTimer) clearInterval(activeStreamTimer);
      activeStreamTimer = setInterval(() => {
        if (chatState.activeId !== targetChatId) {
          clearInterval(activeStreamTimer);
          activeStreamTimer = null;
          setInputLocked(false);
          return;
        }
        built += tokens.slice(index, index + stepSize).join("");
        index += stepSize;
        typingBubble.innerHTML = formatBotText(built);
        messagesEl.scrollTop = messagesEl.scrollHeight;

        if (index >= tokens.length) {
          clearInterval(activeStreamTimer);
          activeStreamTimer = null;
          typingBubble.innerHTML = formatBotText(fullText);
          appendActions(typingBubble, reply);
          messagesEl.scrollTop = messagesEl.scrollHeight;
          const chat = chatState.chats.find(c => c.id === targetChatId);
          if (chat) {
            chat.messages.push({ role: "bot", text: fullText, meta: reply });
            saveChatState();
          }
          setInputLocked(false);
          input.focus();
        }
      }, 22);
    }, 380);
  }

  function handleUserQuery(rawQuery) {
    const query = String(rawQuery || "").trim();
    if (!query || isTyping) return;
    const chat = getActiveChat();
    if (chat.title === "New chat") {
      chat.title = query.length > 30 ? `${query.slice(0, 30)}...` : query;
      renderChatSelector();
    }
    chat.messages.push({ role: "user", text: query });
    saveChatState();
    appendMessage("user", query);

    const reply = answerEventManagementQuestion(query, {
      events: state.events,
      registrations: state.registrations,
      savedIds: state.savedIds,
      profile: currentProfile,
      activePortal,
      users: state.users
    });
    streamBotReply(reply, chat.id);
  }

  function startNewChat() {
    if (activeStreamTimer) {
      clearInterval(activeStreamTimer);
      activeStreamTimer = null;
    }
    setInputLocked(false);
    const fresh = createChatSession();
    chatState.chats.unshift(fresh);
    chatState.activeId = fresh.id;
    saveChatState();
    renderActiveChat();
    input.focus();
  }

  function deleteChatById(chatId) {
    if (activeStreamTimer) {
      clearInterval(activeStreamTimer);
      activeStreamTimer = null;
    }
    setInputLocked(false);
    chatState.chats = chatState.chats.filter(c => c.id !== chatId);
    if (chatState.chats.length === 0) {
      const fresh = createChatSession();
      chatState.chats.push(fresh);
    }
    if (!chatState.chats.some(c => c.id === chatState.activeId)) {
      chatState.activeId = chatState.chats[0].id;
    }
    saveChatState();
    renderActiveChat();
    input.focus();
  }

  function setChatbotOpen(open) {
    panel.classList.toggle("hidden", !open);
    toggleBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      if (!initialized) {
        initialized = true;
        loadChatState();
        renderActiveChat();
      }
      input.focus();
    }
  }

  newChatBtn?.addEventListener("click", () => {
    startNewChat();
    if (historyEl && !historyEl.classList.contains("hidden")) {
      historyEl.classList.add("hidden");
      historyToggleBtn?.setAttribute("aria-expanded", "false");
    }
  });
  historyToggleBtn?.addEventListener("click", () => {
    if (!historyEl) return;
    const willOpen = historyEl.classList.contains("hidden");
    historyEl.classList.toggle("hidden", !willOpen);
    historyToggleBtn.setAttribute("aria-expanded", String(willOpen));
  });
  historyEl?.addEventListener("click", event => {
    const delBtn = event.target.closest("[data-chat-del]");
    if (delBtn) {
      deleteChatById(delBtn.dataset.chatDel);
      return;
    }
    const selectBtn = event.target.closest("[data-chat-id]");
    if (selectBtn) {
      if (activeStreamTimer) {
        clearInterval(activeStreamTimer);
        activeStreamTimer = null;
      }
      setInputLocked(false);
      chatState.activeId = selectBtn.dataset.chatId;
      saveChatState();
      renderActiveChat();
      historyEl.classList.add("hidden");
      historyToggleBtn?.setAttribute("aria-expanded", "false");
    }
  });

  toggleBtn.addEventListener("click", () => {
    setChatbotOpen(panel.classList.contains("hidden"));
  });
  closeBtn.addEventListener("click", () => setChatbotOpen(false));

  form.addEventListener("submit", event => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query) return;
    input.value = "";
    handleUserQuery(query);
  });

  quickChips?.addEventListener("click", event => {
    const chip = event.target.closest("[data-chat-suggest]");
    if (!chip) return;
    handleUserQuery(chip.dataset.chatSuggest);
  });

  messagesEl.addEventListener("click", event => {
    const eventBtn = event.target.closest("[data-chat-event]");
    if (eventBtn) {
      const selected = getEvent(eventBtn.dataset.chatEvent);
      if (selected) openEventDetails(selected);
      return;
    }
    const viewBtn = event.target.closest("[data-chat-view]");
    if (viewBtn) {
      const targetView = viewBtn.dataset.chatView;
      if (targetView) {
        if ((targetView === "admin" || targetView === "organizer") && activePortal !== targetView) {
          activePortal = targetView;
          document.body.dataset.portal = activePortal;
        }
        showView(targetView);
        setChatbotOpen(false);
      }
      return;
    }
    const suggestBtn = event.target.closest("[data-chat-suggest]");
    if (suggestBtn) {
      handleUserQuery(suggestBtn.dataset.chatSuggest);
    }
  });
})();

/* ── Interactive Front Page Hero Spotlight & 3D Parallax ─────────────────── */
(() => {
  const heroArt = document.getElementById("hero-art");
  const heroSection = document.querySelector(".hero");
  const spotlightEl = document.getElementById("hero-spotlight");
  const spotlightTitle = document.getElementById("spotlight-title");
  const spotlightMeta = document.getElementById("spotlight-meta");
  let spotlightIdx = 0;
  let currentSpotlightId = "";

  function updateSpotlight() {
    if (!spotlightEl || !spotlightTitle || !spotlightMeta) return;
    const openEvents = (state.events || []).filter(e => e && !e.cancelled && Number(e.capacity || 0) > Number(e.attendees || 0));
    if (!openEvents.length) {
      spotlightEl.classList.add("hidden");
      return;
    }
    const ev = openEvents[spotlightIdx % openEvents.length];
    currentSpotlightId = ev.id;
    spotlightTitle.textContent = ev.title;
    spotlightMeta.textContent = `${ev.date} · ${ev.venue} · ${money(ev.price)}`;
    spotlightEl.classList.remove("hidden");
    spotlightIdx += 1;
  }

  spotlightEl?.addEventListener("click", () => {
    const ev = getEvent(currentSpotlightId);
    if (ev) openEventDetails(ev);
  });
  spotlightEl?.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const ev = getEvent(currentSpotlightId);
      if (ev) openEventDetails(ev);
    }
  });

  setTimeout(updateSpotlight, 900);
  setInterval(updateSpotlight, 4500);

  if (heroSection && heroArt && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    heroSection.addEventListener("mousemove", event => {
      const rect = heroSection.getBoundingClientRect();
      const rx = ((event.clientY - rect.top) / rect.height - 0.5) * -7;
      const ry = ((event.clientX - rect.left) / rect.width - 0.5) * 9;
      heroArt.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    });
    heroSection.addEventListener("mouseleave", () => {
      heroArt.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
    });
  }
})();

/* ── Remind Modal, Share Event/Pass, Scroll Reveal & Stat Counters ────────── */
(() => {
  const remindDialog = document.getElementById("remind-dialog");
  remindDialog?.querySelector(".dialog-close")?.addEventListener("click", () => remindDialog.close());
  document.getElementById("remind-presets")?.addEventListener("click", event => {
    const btn = event.target.closest("[data-remind-mins]");
    if (!btn) return;
    applyEventReminder(Number(btn.dataset.remindMins) || 0);
  });
  document.getElementById("remind-remove-btn")?.addEventListener("click", () => {
    const event = getEvent(remindTargetEventId);
    const key = `${currentUser?.uid || "guest"}:${remindTargetEventId}`;
    const reminders = loadEventReminders();
    delete reminders[key];
    saveEventReminders(reminders);
    renderMyEvents();
    renderNotifications();
    remindDialog?.close();
    showToast(event ? `Reminder removed for "${event.title}".` : "Reminder removed.");
  });

  async function copyOrShare(title, text) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: window.location.href });
        return;
      } catch (_) {}
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${window.location.href}`);
      showToast("Copied to clipboard!");
    } catch (_) {
      showToast("Ready to share.");
    }
  }

  document.getElementById("details-share")?.addEventListener("click", () => {
    const ev = getEvent(detailsEventId);
    if (!ev) return;
    copyOrShare(ev.title, `${ev.title} — ${ev.date} at ${eventTime(ev.time)}, ${ev.venue} (${money(ev.price)})`);
  });

  document.getElementById("ticket-share")?.addEventListener("click", () => {
    const title = document.getElementById("ticket-title")?.textContent || "Gatherly Event Pass";
    const holder = document.getElementById("ticket-holder")?.textContent || "";
    const date = document.getElementById("ticket-date")?.textContent || "";
    const venue = document.getElementById("ticket-venue")?.textContent || "";
    copyOrShare(title, `Gatherly Event Pass: ${title}\nAttendee: ${holder}\nWhen: ${date}\nWhere: ${venue}`);
  });

  // Scroll-reveal for Discover event cards
  const grid = document.getElementById("event-grid");
  if (grid && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.remove("reveal-pending");
          entry.target.classList.add("reveal-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });

    const observeCards = () => {
      grid.querySelectorAll(".event-card:not(.reveal-visible)").forEach(card => {
        const rect = card.getBoundingClientRect();
        if (rect.top > window.innerHeight * 0.95) {
          card.classList.add("reveal-pending");
        } else {
          card.classList.add("reveal-visible");
        }
        revealObserver.observe(card);
      });
    };

    new MutationObserver(observeCards).observe(grid, { childList: true });
    observeCards();
  }
})();

/* ── Live QR Code Scanner, Ticket Verification & Atomic Check-In ────────── */
(() => {
  const videoEl = document.getElementById("scanner-video");
  const canvasEl = document.getElementById("scanner-canvas");
  const viewportEl = document.getElementById("scanner-viewport");
  const placeholderEl = document.getElementById("scanner-placeholder");
  const statusEl = document.getElementById("scanner-status-text");
  const startBtn = document.getElementById("scanner-start-btn");
  const stopBtn = document.getElementById("scanner-stop-btn");
  const manualInput = document.getElementById("scanner-manual-input");
  const manualBtn = document.getElementById("scanner-manual-btn");
  const eventSelect = document.getElementById("scanner-event-select");
  const resultEmptyEl = document.getElementById("scanner-result-empty");
  const resultBodyEl = document.getElementById("scanner-result-body");
  const verdictEl = document.getElementById("scanner-verdict");
  const fieldsEl = document.getElementById("scanner-fields");
  const confirmBtn = document.getElementById("scanner-confirm-btn");
  const nextBtn = document.getElementById("scanner-next-btn");

  let mediaStream = null;
  let scanRafId = null;
  let scanningPaused = false;
  let pendingVerificationReg = null;

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function stopCameraScanner() {
    if (scanRafId) {
      cancelAnimationFrame(scanRafId);
      scanRafId = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      mediaStream = null;
    }
    if (videoEl) videoEl.srcObject = null;
    viewportEl?.classList.remove("is-scanning");
    placeholderEl?.classList.remove("hidden");
    startBtn?.classList.remove("hidden");
    stopBtn?.classList.add("hidden");
  }

  function parseScannedInput(rawInput) {
    const trimmed = String(rawInput || "").trim();
    if (!trimmed) return null;
    try {
      const url = new URL(trimmed, window.location.origin);
      const ticket = url.searchParams.get("ticket");
      const eventId = url.searchParams.get("eventId");
      const ref = url.searchParams.get("ref");
      if (ticket || ref || eventId) {
        return { eventId: eventId || "", ticketId: (ticket || "").toUpperCase(), qrToken: ref || "" };
      }
    } catch (_) {}
    return { eventId: "", ticketId: trimmed.toUpperCase(), qrToken: trimmed };
  }

  function renderVerificationResult(kind, title, reg = null, ev = null) {
    if (!resultEmptyEl || !resultBodyEl || !verdictEl || !fieldsEl || !confirmBtn) return;
    resultEmptyEl.classList.add("hidden");
    resultBodyEl.classList.remove("hidden");
    verdictEl.className = `scanner-verdict ${kind === "valid" ? "is-valid" : kind === "warning" ? "is-warning" : "is-error"}`;
    verdictEl.textContent = title;

    if (!reg) {
      fieldsEl.innerHTML = `<div class="scanner-field"><span>RESULT</span><strong>No matching ticket found in Firestore</strong></div>`;
      confirmBtn.classList.add("hidden");
      pendingVerificationReg = null;
      return;
    }

    const isPaidEvent = Number(ev?.price || 0) > 0;
    const isPaidVerified = !isPaidEvent || Boolean(reg.paymentId) || reg.paymentStatus === "paid" || Number(reg.paidAmount) > 0;
    const paymentLabel = !isPaidEvent
      ? "Free Event"
      : isPaidVerified
        ? "Paid & Verified"
        : "Unpaid / Pending";
    const checkedIn = isRegistrationCheckedIn(reg);
    const checkInLabel = checkedIn
      ? `Checked In (${formatCheckInTimestamp(reg.checkedInAt)})`
      : "Not Checked In";

    fieldsEl.innerHTML = [
      `<div class="scanner-field"><span>EVENT NAME</span><strong>${escapeHTML(ev?.title || reg.eventTitle || "Unknown Event")}</strong></div>`,
      `<div class="scanner-field"><span>ATTENDEE NAME</span><strong>${escapeHTML(reg.name || reg.email || "Attendee")}</strong></div>`,
      `<div class="scanner-field"><span>TICKET ID</span><strong>${escapeHTML(getPassCode(reg))}</strong></div>`,
      `<div class="scanner-field"><span>BOOKING DATE</span><strong>${escapeHTML(formatCheckInTimestamp(reg.createdAt))}</strong></div>`,
      `<div class="scanner-field"><span>EVENT DATE</span><strong>${escapeHTML(ev?.date ? `${eventDate(ev.date).full} · ${eventTime(ev.time || "00:00")}` : "—")}</strong></div>`,
      `<div class="scanner-field"><span>PAYMENT STATUS</span><strong>${escapeHTML(paymentLabel)}</strong></div>`,
      `<div class="scanner-field"><span>CHECK-IN STATUS</span><strong>${escapeHTML(checkInLabel)}</strong></div>`
    ].join("");

    if (kind === "valid") {
      pendingVerificationReg = reg;
      confirmBtn.classList.remove("hidden");
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Confirm Check-In ✓";
    } else {
      pendingVerificationReg = null;
      confirmBtn.classList.add("hidden");
    }
  }

  async function verifyScannedPayload(rawValue) {
    const parsed = parseScannedInput(rawValue);
    if (!parsed) {
      renderVerificationResult("error", "Invalid Ticket — Empty or unreadable QR code.");
      return;
    }
    setStatus("Verifying ticket against Firestore...");

    // Fetch live from Firestore first, then cross-check local registrations if needed
    let reg = null;
    try {
      reg = await fetchRegistrationForVerification(parsed.eventId, parsed.ticketId, parsed.qrToken);
    } catch (_) {}
    if (!reg) {
      reg = state.registrations.find(r => {
        const pass = getPassCode(r);
        return (parsed.qrToken && r.qrToken === parsed.qrToken)
          || (parsed.ticketId && pass === parsed.ticketId)
          || (parsed.qrToken && getRegistrationId(r) === parsed.qrToken);
      }) || null;
    }

    if (!reg || reg.status !== "registered") {
      setStatus("Verification failed: invalid or cancelled ticket.");
      renderVerificationResult("error", "Invalid Ticket — Ticket does not exist or booking was cancelled.", reg, reg ? getEvent(reg.eventId) : null);
      return;
    }

    const ev = getEvent(reg.eventId);
    if (!ev || ev.cancelled) {
      setStatus("Verification failed: event unavailable or cancelled.");
      renderVerificationResult("error", "Invalid Ticket — Event is cancelled or unavailable.", reg, ev);
      return;
    }

    // Verify organizer owns this event (or Admin)
    const ownsEvent = currentProfile?.role === "admin"
      || ev.ownerUid === currentUser?.uid
      || reg.organizerUid === currentUser?.uid
      || state.organizerIds.includes(ev.id);
    if (!ownsEvent) {
      setStatus("Wrong Event: ticket belongs to another organizer's event.");
      renderVerificationResult("error", "Wrong Event — You do not manage this event.", reg, ev);
      return;
    }

    // Verify against selected event filter if organizer chose a specific event
    const selectedEventId = eventSelect?.value || "all";
    if (selectedEventId !== "all" && ev.id !== selectedEventId) {
      setStatus("Wrong Event: ticket is for a different event.");
      renderVerificationResult("error", `Wrong Event — Ticket belongs to "${ev.title}", not the selected event.`, reg, ev);
      return;
    }

    // Verify payment status for paid events
    const isPaidEvent = Number(ev.price || 0) > 0;
    const isPaidVerified = !isPaidEvent || Boolean(reg.paymentId) || reg.paymentStatus === "paid" || Number(reg.paidAmount) > 0;
    if (!isPaidVerified) {
      setStatus("Unpaid Booking: check-in blocked.");
      renderVerificationResult("error", "Unpaid Booking — Payment has not been completed for this paid event.", reg, ev);
      return;
    }

    // Check if already checked in
    if (isRegistrationCheckedIn(reg)) {
      setStatus("Warning: ticket already checked in.");
      renderVerificationResult("warning", "Already Checked In — This ticket has already been used at the entrance.", reg, ev);
      return;
    }

    setStatus("Ticket verified! Click Confirm Check-In to complete.");
    renderVerificationResult("valid", "Valid Ticket — Ready for entrance check-in.", reg, ev);
  }

  function scanVideoFrame() {
    if (!mediaStream || !videoEl || !canvasEl || scanningPaused) return;
    if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
      const w = videoEl.videoWidth;
      const h = videoEl.videoHeight;
      if (w > 0 && h > 0) {
        canvasEl.width = w;
        canvasEl.height = h;
        const ctx = canvasEl.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(videoEl, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: "dontInvert" });
        if (code?.data) {
          scanningPaused = true;
          setStatus("QR Code detected! Verifying...");
          verifyScannedPayload(code.data);
          return;
        }
      }
    }
    scanRafId = requestAnimationFrame(scanVideoFrame);
  }

  async function startCameraScanner() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Camera API is not supported in this browser. Use manual Ticket ID verification below.");
      showToast("Camera not supported here. Use manual Ticket ID.");
      return;
    }
    try {
      stopCameraScanner();
      scanningPaused = false;
      setStatus("Requesting camera access...");
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      if (videoEl) {
        videoEl.srcObject = mediaStream;
        await videoEl.play();
      }
      placeholderEl?.classList.add("hidden");
      viewportEl?.classList.add("is-scanning");
      startBtn?.classList.add("hidden");
      stopBtn?.classList.remove("hidden");
      setStatus("Scanning... Point camera at the attendee's QR code.");
      scanRafId = requestAnimationFrame(scanVideoFrame);
    } catch (error) {
      console.error("Camera error:", error);
      stopCameraScanner();
      const denied = error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError";
      setStatus(denied
        ? "Camera permission denied. Allow camera access or use manual Ticket ID verification below."
        : "Could not access camera. Check device permissions or use manual Ticket ID verification below.");
      showToast(denied ? "Camera permission denied." : "Camera unavailable.");
    }
  }

  startBtn?.addEventListener("click", startCameraScanner);
  stopBtn?.addEventListener("click", () => {
    stopCameraScanner();
    setStatus("Camera stopped.");
  });

  manualBtn?.addEventListener("click", () => {
    const val = manualInput?.value?.trim();
    if (!val) {
      showToast("Enter a Ticket ID or verification link.");
      manualInput?.focus();
      return;
    }
    verifyScannedPayload(val);
  });

  confirmBtn?.addEventListener("click", async () => {
    if (!pendingVerificationReg) return;
    const reg = pendingVerificationReg;
    const regId = getRegistrationId(reg);
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Confirming...";
    try {
      const updated = await confirmRegistrationCheckIn(regId, currentUser.uid);
      const localReg = state.registrations.find(r => getRegistrationId(r) === regId);
      if (localReg) {
        localReg.checkedIn = true;
        localReg.checkedInAt = new Date();
        localReg.checkedInBy = currentUser.uid;
      }
      saveLocalCheckIn(regId, true);
      renderOrganizer();
      renderAdmin();
      renderVerificationResult("warning", "Check-In Confirmed ✓ — Attendee is now marked as checked in.", { ...reg, ...updated, checkedIn: true, checkedInAt: new Date() }, getEvent(reg.eventId));
      verdictEl.className = "scanner-verdict is-valid";
      setStatus("Check-in saved to Firestore! Click Scan Next Ticket to continue.");
      showToast(`${reg.name || "Attendee"} checked in successfully!`);
    } catch (error) {
      renderVerificationResult("error", error?.message || "Could not confirm check-in.", reg, getEvent(reg.eventId));
      setStatus(error?.message || "Check-in failed.");
      showToast(error?.message || "Could not confirm check-in.");
    }
  });

  nextBtn?.addEventListener("click", () => {
    pendingVerificationReg = null;
    if (manualInput) manualInput.value = "";
    resultBodyEl?.classList.add("hidden");
    resultEmptyEl?.classList.remove("hidden");
    if (mediaStream) {
      scanningPaused = false;
      setStatus("Scanning... Point camera at the next QR code.");
      scanRafId = requestAnimationFrame(scanVideoFrame);
    } else {
      setStatus("Ready to scan next ticket.");
    }
  });

  document.getElementById("organizer-checkin-search")?.addEventListener("input", event => {
    organizerCheckInSearch = event.currentTarget.value;
    renderOrganizerCheckIns();
  });

  document.getElementById("admin-registrations")?.addEventListener("click", event => {
    const btn = event.target.closest("[data-checkin-reg]");
    if (btn) toggleCheckIn(btn.dataset.checkinReg);
  });
})();
